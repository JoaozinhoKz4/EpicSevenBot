// Estado de cada conta em memória: bônus, gear manual, ajustes de peças, ataques de GvG, Arena, histórico
// e o gear atual já lido. Carregado do PostgreSQL na primeira requisição da conta e mantido em cache.
// As regras do bot (src/domain) leem esse estado de forma síncrona (domain/context.js); cada gravação
// delas vira escritas no banco (TypeORM) que o FlushInterceptor espera antes de responder.
// Observação: o cache é do processo; rode um único backend (ou troque por invalidação distribuída).
import { Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, In, type EntityTarget, type ObjectLiteral } from "typeorm";
import { createUserData } from "../domain/context.js";
import { loadHeroes, heroList } from "../domain/data.js";
import { parseGear } from "../domain/gear.js";
import { applyFixes } from "../domain/itemFixes.js";
import { applyManual } from "../domain/manualGear.js";
import {
  ArenaDefense,
  ArenaRecord,
  GearFile,
  GvgAttack,
  HeroExtras,
  HistorySnapshot,
  ItemFix,
  ManualHero,
  UserHero,
} from "../database/entities.js";

export const BUILT_MIN_PIECES = 4;

export interface AuthUser {
  id: string;
  key: string;
  name: string;
  role: "user" | "admin";
  token?: string;
}

export interface GearState {
  file: string | null;
  uploadedAt: Date | null;
  /** O gear.txt como foi enviado (bytes). */
  fileContent: Buffer | null;
  /** gear.txt como foi lido, antes dos ajustes de peças (para desfazer um ajuste). */
  parsedGear: any;
  /** gear.txt + ajustes de peças. */
  rawGear: any;
  /** gear.txt + ajustes + gear manual: o que as abas usam. */
  state: any;
  lastPrune?: { removed: string[]; trimmed: string[] } | null;
}

export class UserState {
  data: any;
  gear: GearState;
  pending: Promise<unknown>[] = [];
  private errors: unknown[] = [];
  /** Cópia do que está no banco, para gravar só o que mudou. */
  persisted: Record<string, any> = {};
  constructor(public user: AuthUser) {}
  /** Gravação em andamento; o erro fica guardado até o flush (nunca vira rejeição solta). */
  defer(p: Promise<unknown>) {
    this.pending.push(p.catch((e) => void this.errors.push(e)));
  }
  async flush() {
    while (this.pending.length) await Promise.all(this.pending.splice(0));
    if (this.errors.length) {
      const [e] = this.errors.splice(0);
      throw e;
    }
  }
}

const EMPTY_GEAR = { items: [], owned: [], geared: {}, heroCodeById: {}, skipped: 0 };
const json = (v: unknown) => JSON.stringify(v ?? null);

export function heroName(code: string): string {
  return loadHeroes()[code]?.name || heroList().find((h: any) => h.code === code)?.name || code;
}

@Injectable()
export class UserStateService {
  private readonly log = new Logger("UserState");
  private readonly cache = new Map<string, Promise<UserState>>();

  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** Estado da conta (do cache ou do banco). */
  get(user: AuthUser): Promise<UserState> {
    let p = this.cache.get(user.id);
    if (!p) {
      p = this.load(user).catch((e) => {
        this.cache.delete(user.id);
        throw e;
      });
      this.cache.set(user.id, p);
    }
    return p.then((s) => Object.assign(s.user, { name: user.name, role: user.role, token: user.token }) && s);
  }

  /** Esquece a conta (ex.: gravação falhou, conta apagada): a próxima requisição recarrega do banco. */
  forget(userId: string) {
    this.cache.delete(userId);
  }

  private async load(user: AuthUser): Promise<UserState> {
    const uid = user.id;
    const repo = <T extends ObjectLiteral>(e: EntityTarget<T>) => this.db.getRepository(e);
    const [extras, manual, fixes, notes, defenses, records, snaps, gearFile] = await Promise.all([
      repo(HeroExtras).find({ where: { userId: uid } }),
      repo(ManualHero).find({ where: { userId: uid } }),
      repo(ItemFix).find({ where: { userId: uid } }),
      repo(GvgAttack).find({ where: { userId: uid }, order: { at: "ASC" } }),
      repo(ArenaDefense).find({ where: { userId: uid }, order: { at: "ASC" } }),
      repo(ArenaRecord).find({ where: { userId: uid }, order: { at: "ASC" } }),
      repo(HistorySnapshot).find({ where: { userId: uid }, order: { date: "ASC" } }),
      repo(GearFile).findOne({ where: { userId: uid } }),
    ]);
    const s = new UserState({ ...user });
    const docs = {
      extras: Object.fromEntries(extras.map((r) => [r.heroCode, r.data])),
      manual: { heroes: Object.fromEntries(manual.map((r) => [r.heroCode, r.data])) },
      fixes: Object.fromEntries(fixes.map((r) => [r.itemId, r.data])),
      notes: notes.map((n) => ({
        id: n.id,
        defId: n.defenseId,
        attack: n.attackKey,
        heroes: n.heroes,
        text: n.text,
        result: n.result,
        artifacts: n.artifacts,
        at: n.at.toISOString(),
      })),
      arena: {
        defenses: defenses.map((d) => ({ id: d.defId, heroes: d.heroes, label: d.label, at: d.at.toISOString() })),
        records: records.map((r) => ({ ...(r.data as object), id: r.id, defId: r.defId, at: r.at.toISOString() })),
      },
    };
    s.persisted = structuredClone(docs);
    s.data = createUserData({
      key: user.key,
      ...structuredClone(docs),
      history: this.historyRepo(s, snaps),
      onSave: (kind: string, value: unknown) => this.onSave(s, kind, value),
    });
    s.gear = {
      file: gearFile?.fileName || null,
      uploadedAt: gearFile?.uploadedAt || null,
      fileContent: gearFile?.content || null,
      parsedGear: EMPTY_GEAR,
      rawGear: EMPTY_GEAR,
      state: null,
    };
    if (gearFile) {
      try {
        s.gear.parsedGear = parseGear(gearFile.content);
      } catch (e) {
        this.log.error(`Gear salvo de ${user.key} ilegível: ${(e as Error).message}`);
      }
    }
    this.applyGear(s);
    return s;
  }

  // ---------- Gear ----------
  /** Refaz o gear em uso: gear.txt + ajustes de peças + gear manual. */
  applyGear(s: UserState) {
    s.gear.rawGear = applyFixes(s.gear.parsedGear, s.data.fixes || {});
    const { items, owned, geared, heroCodeById, manualCodes, skipped } = applyManual(
      s.gear.rawGear,
      s.data.manual || { heroes: {} },
      heroName,
    );
    s.gear.state = { items, owned, geared, heroCodeById, manualCodes, skipped };
  }

  /** Grava o gear.txt novo da conta. */
  saveGearFile(s: UserState, content: Buffer, fileName: string) {
    s.gear.file = fileName;
    s.gear.uploadedAt = new Date();
    s.defer(this.db.getRepository(GearFile).upsert({ userId: s.user.id, fileName, content, uploadedAt: s.gear.uploadedAt }, ["userId"]));
  }

  /** Atualiza a tabela de heróis da conta a partir do gear em uso. */
  syncHeroes(s: UserState) {
    const st = s.gear.state;
    const codes = new Set<string>([...(st.owned || []), ...Object.keys(st.geared || {})]);
    const rows = [...codes]
      .filter((c) => /^[a-z0-9_]{2,20}$/i.test(c))
      .map((code) => {
        const pieces = Number(st.geared?.[code] || 0);
        return {
          userId: s.user.id,
          code,
          name: heroName(code).slice(0, 80),
          pieces,
          built: pieces >= BUILT_MIN_PIECES,
          manual: (st.manualCodes || []).includes(code),
        };
      });
    const repo = this.db.getRepository(UserHero);
    s.defer(
      (async () => {
        await this.db.transaction(async (m) => {
          const r = m.getRepository(UserHero);
          const keep = rows.map((x) => x.code);
          const qb = r.createQueryBuilder().delete().where("userId = :uid", { uid: s.user.id });
          if (keep.length) qb.andWhere("code NOT IN (:...keep)", { keep });
          await qb.execute();
          for (let i = 0; i < rows.length; i += 500) await r.upsert(rows.slice(i, i + 500), ["userId", "code"]);
        });
      })(),
    );
    return repo;
  }

  // ---------- Gravações vindas das regras (domain) ----------
  private onSave(s: UserState, kind: string, value: any) {
    const prev = s.persisted[kind];
    s.persisted[kind] = structuredClone(value);
    const uid = s.user.id;
    switch (kind) {
      case "extras":
        return s.defer(this.syncKeyed(HeroExtras, uid, "heroCode", prev || {}, value || {}, (code, data) => ({ heroCode: code, data })));
      case "manual":
        return s.defer(
          this.syncKeyed(ManualHero, uid, "heroCode", prev?.heroes || {}, value?.heroes || {}, (code, data) => ({ heroCode: code, data })),
        );
      case "fixes":
        return s.defer(this.syncKeyed(ItemFix, uid, "itemId", prev || {}, value || {}, (id, data) => ({ itemId: id, data })));
      case "notes":
        return s.defer(
          this.syncKeyed(GvgAttack, uid, "id", byId(prev || []), byId(value || []), (id, n: any) => ({
            id,
            defenseId: n.defId,
            attackKey: n.attack,
            heroes: n.heroes || null,
            artifacts: n.artifacts || null,
            result: n.result || null,
            text: n.text || "",
            at: new Date(n.at),
          })),
        );
      case "arena":
        s.defer(
          this.syncKeyed(ArenaDefense, uid, "defId", byId(prev?.defenses || []), byId(value?.defenses || []), (id, d: any) => ({
            defId: id,
            heroes: d.heroes,
            label: d.label || null,
            at: new Date(d.at || Date.now()),
          })),
        );
        return s.defer(
          this.syncKeyed(ArenaRecord, uid, "id", byId(prev?.records || []), byId(value?.records || []), (id, r: any) => {
            const { id: _i, defId, at, ...data } = r;
            return { id, defId, at: new Date(at || Date.now()), data };
          }),
        );
      default:
        this.log.warn(`Gravação de tipo desconhecido: ${kind}`);
    }
  }

  /** Grava a diferença entre dois mapas chave -> valor (apaga o que saiu, grava o que mudou). */
  private async syncKeyed<T extends ObjectLiteral>(
    entity: EntityTarget<T>,
    userId: string,
    keyCol: string,
    prev: Record<string, any>,
    next: Record<string, any>,
    toRow: (key: string, v: any) => Record<string, unknown>,
  ) {
    const repo = this.db.getRepository(entity);
    const removed = Object.keys(prev).filter((k) => !(k in next));
    const changed = Object.keys(next).filter((k) => json(prev[k]) !== json(next[k]));
    if (removed.length) await repo.delete({ userId, [keyCol]: In(removed) } as any);
    if (changed.length) {
      const rows = changed.map((k) => ({ ...toRow(k, next[k]), userId }));
      const conflict = keyCol === "id" ? ["id"] : ["userId", keyCol];
      await repo.upsert(rows as any, conflict);
    }
  }

  // ---------- Histórico ----------
  private historyRepo(s: UserState, rows: HistorySnapshot[]) {
    const entries: any[] = rows.map((r) => r.entry);
    const snaps = new Map<string, any>(rows.map((r) => [r.snapId, r.snapshot]));
    const raws = new Map<string, Buffer | null>(rows.map((r) => [r.snapId, r.raw]));
    const repo = () => this.db.getRepository(HistorySnapshot);
    const uid = s.user.id;
    return {
      list: () => entries,
      getSnap: (id: string) => snaps.get(id) ?? null,
      getRaw: (id: string) => raws.get(id) ?? null,
      saveSnap: (id: string, snap: any) => {
        snaps.set(id, snap);
        s.defer(repo().update({ userId: uid, snapId: id }, { snapshot: snap }));
      },
      add: (entry: any, snap: any, raw: Buffer) => {
        entries.push(entry);
        entries.sort((a, b) => a.date.localeCompare(b.date));
        snaps.set(entry.id, snap);
        raws.set(entry.id, raw);
        s.defer(repo().insert({ userId: uid, snapId: entry.id, date: new Date(entry.date), entry, snapshot: snap, raw }));
      },
      remove: (id: string) => {
        const i = entries.findIndex((e) => e.id === id);
        if (i >= 0) entries.splice(i, 1);
        snaps.delete(id);
        raws.delete(id);
        s.defer(repo().delete({ userId: uid, snapId: id }));
      },
    };
  }
}

const byId = (list: any[]) => Object.fromEntries((list || []).map((x) => [x.id, x]));
