// Gear da conta: gear.txt atual, alvo das builds, bônus (artefato/imprint/EE), gear manual, ajuste de peças
// e o otimizador. Tudo por conta: cada usuário vê só o próprio gear.
import { Body, Controller, Delete, Get, Injectable, Param, Post, Put, Query, Req } from "@nestjs/common";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { defaultTarget } from "../domain/data.js";
import { extrasBonus, extrasPayload, heroBase, heroExtrasInfo, loadExtras, saveExtras } from "../domain/extras.js";
import { parseGear } from "../domain/gear.js";
import { recordUpload } from "../domain/history.js";
import { deleteFix, loadFixes, saveFix } from "../domain/itemFixes.js";
import {
  MANUAL_PREFIX,
  deleteManualHero,
  exportCode,
  importCode,
  loadManual,
  manualPayload,
  manualRules,
  pruneManual,
  saveManualHero,
} from "../domain/manualGear.js";
import { describeEquipped, optimizeMany } from "../domain/optimizer.js";
import { reforgeCandidates } from "../domain/reforge.js";
import { compareHero } from "../domain/compare.js";
import { type AppRequest, State } from "../common/auth.js";
import { rule } from "../common/errors.js";
import { BUILT_MIN_PIECES, heroName, type UserState, UserStateService } from "../common/user-state.service.js";
import { MetricsService } from "./metrics.js";
import { ExtrasDto, ImportCodeDto, ItemFixDto, ManualGearDto, OptimizeDto } from "./dto/game.dto.js";

const okCode = (c: string) => /^[a-z0-9_]{2,20}$/i.test(c);

@Injectable()
export class GearService {
  constructor(readonly states: UserStateService) {}

  builtCodes(s: UserState): string[] {
    return Object.entries(s.gear.state.geared || {})
      .filter(([, n]) => Number(n) >= BUILT_MIN_PIECES)
      .map(([c]) => c)
      .sort();
  }

  summary(s: UserState) {
    const st = s.gear.state;
    const count = (key: string) => st.items.reduce((acc: any, it: any) => ((acc[it[key]] = (acc[it[key]] || 0) + 1), acc), {});
    return {
      file: s.gear.file,
      uploadedAt: s.gear.uploadedAt,
      total: st.items.length,
      plus15: st.items.filter((i: any) => i.enhance >= 15).length,
      equipped: st.items.filter((i: any) => i.equippedBy).length,
      manual: st.manualCodes.map((code: string) => ({ code, name: heroName(code) })),
      skipped: st.skipped,
      bySlot: count("slot"),
      bySet: count("set"),
      owned: st.owned,
      built: this.builtCodes(s),
    };
  }

  /** Itens que estão em cada herói agora, por código (com cópias repetidas, a que tem mais itens). */
  equippedByCode(s: UserState) {
    const st = s.gear.state;
    const byId = new Map<string, any[]>();
    for (const it of st.items) {
      if (!it.equippedId) continue;
      if (!byId.has(it.equippedId)) byId.set(it.equippedId, []);
      byId.get(it.equippedId)!.push(it);
    }
    const out: Record<string, any[]> = {};
    for (const [id, items] of byId) {
      const code = st.heroCodeById?.[id];
      if (code && (id.startsWith(MANUAL_PREFIX) || !(out[code] && out[code].length >= items.length))) out[code] = items;
    }
    return out;
  }

  /** Gear mudou (arquivo, ajuste ou gear manual): refaz o gear em uso e a tabela de heróis da conta. */
  refresh(s: UserState) {
    this.states.applyGear(s);
    this.states.syncHeroes(s);
  }

  /** Ajuste manual (de peça ou do gear manual) também entra no histórico, com a data de agora. */
  recordManualChange(s: UserState, note: string) {
    if (!s.gear.fileContent?.length) return null;
    try {
      return recordUpload(s.user.key, this.currentFile(s), { file: s.gear.file || "gear.txt", kind: "manual", manual: loadManual(), note });
    } catch (e) {
      console.error("Não consegui guardar o ajuste no histórico:", (e as Error).message);
      return null;
    }
  }

  /** gear.txt atual em bytes (guardado ao enviar). */
  currentFile(s: UserState): Buffer {
    return s.gear.fileContent || Buffer.alloc(0);
  }
}

@Controller("api")
export class GearController {
  constructor(
    private readonly gear: GearService,
    private readonly metrics: MetricsService,
  ) {}

  @Get("gear")
  get(@State() s: UserState) {
    return this.gear.summary(s);
  }

  /**
   * Peças lv85 +15 que dá para reforjar agora, da que mais ganha para a que menos ganha, com o antes e o
   * depois de cada status. `?stats=atk,chc,chd` limita a nota aos status que importam para quem vai usar.
   */
  /** Build atual do herói contra a referência do Samuh e contra a build anterior do histórico. */
  @Get("compare/:code")
  compare(@State() s: UserState, @Param("code") code: string) {
    const r = compareHero(code, this.gear.equippedByCode(s)[code] || [], s.user.key);
    if (!r) throw new NotFoundException("Herói sem status base para comparar.");
    return r;
  }

  @Get("reforge")
  reforge(@State() s: UserState, @Query("stats") stats?: string, @Query("limit") limit?: string) {
    const useful = stats
      ? new Set(
          String(stats)
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
        )
      : undefined;
    const list = reforgeCandidates(s.gear.state.items || [], useful);
    return {
      total: list.length,
      items: list.slice(0, Math.min(200, Number(limit) || 50)).map(({ item, score }) => ({
        ...pieceView(item),
        equippedBy: item.equippedBy || null,
        score,
        reforged: item.reforged,
      })),
    };
  }

  @Post("gear")
  upload(@Req() req: AppRequest, @State() s: UserState) {
    const body = req.body;
    if (!Buffer.isBuffer(body) || !body.length) throw new BadRequestException("Envie o arquivo gear.txt.");
    const parsed = rule(() => parseGear(body), "Não consegui ler o arquivo: ");
    // O que o arquivo novo já traz sai do gear manual (herói reconhecido ou peça que agora existe nele).
    const pruned = pruneManual(parsed);
    const file = decodeURIComponent(String(req.get("X-File-Name") || "gear.txt")).slice(0, 200);
    s.gear.parsedGear = parsed;
    s.gear.fileContent = body;
    s.gear.lastPrune = { removed: pruned.removed.map(heroName), trimmed: Object.keys(pruned.trimmed).map(heroName) };
    this.gear.states.saveGearFile(s, body, file);
    this.gear.refresh(s);
    let history = null;
    try {
      history = recordUpload(s.user.key, body, { file, manual: loadManual() });
    } catch (e) {
      console.error("Não consegui guardar no histórico:", (e as Error).message);
    }
    return { ...this.gear.summary(s), history, manualPruned: s.gear.lastPrune };
  }

  // Alvo inicial; se a conta já salvou artefato/imprint/EE do herói, o bônus vem deles.
  @Get("target/:code")
  target(@Param("code") code: string) {
    const t = defaultTarget(code);
    const sel = loadExtras()[t.code];
    if (sel)
      Object.assign(t, {
        bonus: extrasBonus(t.code, sel),
        extras: sel,
        ...(sel.stars === 5 && heroBase(t.code, 5) ? { base: heroBase(t.code, 5) } : {}),
      });
    return t;
  }

  // ---------- Artefato, imprint e EE ----------
  @Get("extras/:code")
  extras(@Param("code") code: string) {
    return extrasPayload(String(code));
  }

  @Put("extras/:code")
  saveExtras(@Param("code") code: string, @Body() body: ExtrasDto) {
    if (!okCode(code)) throw new BadRequestException("Herói inválido.");
    saveExtras(code, body || {});
    return extrasPayload(code);
  }

  // ---------- Gear manual (heróis/peças que o gear.txt ainda não traz) ----------
  @Get("manual-gear")
  manualList(@State() s: UserState) {
    const m = loadManual();
    return {
      rules: manualRules(),
      hasFile: s.gear.rawGear.items.length > 0,
      heroes: Object.keys(m.heroes).map((code) => ({ code, name: heroName(code), ...manualPayload(code, s.gear.state) })),
    };
  }

  @Get("manual-gear/:code")
  manualOne(@Param("code") code: string, @State() s: UserState) {
    return { rules: manualRules(), name: heroName(code), ...manualPayload(code, s.gear.state) };
  }

  // Inventário do gear.txt para escolher peças: por slot, com quem usa hoje.
  @Get("manual-gear-inventory/:slot")
  inventory(@Param("slot") slot: string, @Query("set") set = "", @Query("main") main = "", @State() s: UserState) {
    const list = s.gear.rawGear.items
      .filter((it: any) => it.slot === slot && (!set || it.set === set) && (!main || it.main.type === main))
      .map((it: any) => {
        const now = s.gear.state.items.find((x: any) => x.id === it.id);
        return {
          id: it.id,
          slot: it.slot,
          set: it.set,
          level: it.level,
          enhance: it.enhance,
          rank: it.rank,
          main: it.main,
          subs: it.subs,
          equippedBy: now?.equippedBy || null,
        };
      })
      .sort((a: any, b: any) => b.enhance - a.enhance || (b.subs.spd || 0) - (a.subs.spd || 0));
    return { total: list.length, items: list.slice(0, 300) };
  }

  @Put("manual-gear/:code")
  saveManual(@Param("code") code: string, @Body() body: ManualGearDto, @State() s: UserState) {
    rule(() => saveManualHero(code, body || {}, new Set(s.gear.rawGear.items.map((i: any) => i.id))));
    this.gear.refresh(s);
    this.gear.recordManualChange(s, `Gear manual: ${heroName(code)}`);
    return { ...manualPayload(code, s.gear.state), name: heroName(code), gear: this.gear.summary(s) };
  }

  // Código para levar a build para outro lugar (ou guardar): E7GEAR1:...
  @Get("manual-gear/:code/export")
  exportManual(@Param("code") code: string, @State() s: UserState) {
    const { equipped } = manualPayload(code, s.gear.state);
    if (!Object.keys(equipped).length) throw new BadRequestException("Esse herói não tem peças salvas no gear manual.");
    return { text: exportCode(code, heroName(code), equipped) };
  }

  // Lê um código: não salva, só devolve as peças para o editor (peça igual no gear.txt vira "do inventário").
  @Post("manual-gear-import")
  importManual(@Body() body: ImportCodeDto, @State() s: UserState) {
    const r = rule(() => importCode(body?.text, s.gear.rawGear.items));
    return { ...r, name: heroName(r.code) };
  }

  @Delete("manual-gear/:code")
  deleteManual(@Param("code") code: string, @State() s: UserState) {
    deleteManualHero(code);
    this.gear.refresh(s);
    this.gear.recordManualChange(s, `Gear manual removido: ${heroName(code)}`);
    return { gear: this.gear.summary(s) };
  }

  // ---------- Ajuste de peças que o gear.txt traz erradas (nível 0, principal zerado, set novo) ----------
  @Get("item-fix/:id")
  getFix(@Param("id") id: string, @State() s: UserState) {
    const orig = s.gear.parsedGear.items.find((it: any) => it.id === id);
    if (!orig) throw new NotFoundException("Essa peça não está no gear.txt atual.");
    const now = s.gear.state.items.find((it: any) => it.id === id);
    return { original: pieceView(orig), current: pieceView(now), fix: loadFixes()[id] || null, equippedBy: now?.equippedBy || null };
  }

  @Put("item-fix/:id")
  putFix(@Param("id") id: string, @Body() body: ItemFixDto, @State() s: UserState) {
    const fix = rule(() =>
      saveFix(
        s.gear.parsedGear.items.find((it: any) => it.id === id),
        body || {},
      ),
    );
    this.gear.refresh(s);
    const history = this.gear.recordManualChange(s, "Ajuste de peça");
    return { fix, current: pieceView(s.gear.state.items.find((it: any) => it.id === id)), gear: this.gear.summary(s), history };
  }

  @Delete("item-fix/:id")
  delFix(@Param("id") id: string, @State() s: UserState) {
    deleteFix(id);
    this.gear.refresh(s);
    const history = this.gear.recordManualChange(s, "Ajuste de peça desfeito");
    return { gear: this.gear.summary(s), history };
  }

  // ---------- Otimizador ----------
  @Post("optimize")
  optimize(@Body() body: OptimizeDto, @State() s: UserState) {
    if (!s.gear.state.items.length) throw new BadRequestException("Envie um arquivo de gear primeiro.");
    const { targets = [], options = {} } = body || {};
    this.metrics.track(
      s.user.id,
      "build",
      targets.map((t: any) => t?.code),
    );
    // Artefato/imprint/EE salvos valem mais que o bônus digitado no alvo.
    const saved = loadExtras();
    const prepared = targets.map((t: any) => {
      if (!t?.code) return { on: t, off: null, imp: null };
      const sel = saved[t.code];
      const base5 = sel?.stars === 5 ? heroBase(t.code, 5) : null;
      const imp = imprintInfo(t, sel);
      const make = (noImprint: boolean) => {
        let bonus: any;
        if (sel) bonus = extrasBonus(t.code, noImprint ? { ...sel, imprint: null } : sel);
        else {
          // Bônus do Samuh sem o imprint, e o imprint (foco no herói) somado de novo se estiver ligado.
          bonus = { ...(t.bonus || {}) };
          if (imp?.samuh?.counted)
            for (const [k, v] of Object.entries(imp.samuh.bonus || {})) bonus[k] = (Number(bonus[k]) || 0) - Number(v);
          if (!noImprint && imp?.samuh?.self && imp.samuh.key) bonus[imp.samuh.key] = (Number(bonus[imp.samuh.key]) || 0) + imp.samuh.value;
        }
        // Sem imprint, a referência também perde o imprint que o Samuh tinha no herói.
        let ref = t.ref;
        if (noImprint && ref && imp?.samuh?.self && imp.samuh.key) {
          const [stat, pct] = imp.samuh.key.endsWith("_pct") ? [imp.samuh.key.slice(0, -4), true] : [imp.samuh.key, false];
          const delta = pct ? ((Number(t.base?.[stat]) || 0) * imp.samuh.value) / 100 : imp.samuh.value;
          if (ref[stat] != null) ref = { ...ref, [stat]: Math.round((Number(ref[stat]) - delta) * 10) / 10 };
        }
        return { ...t, bonus, ref, ...(base5 ? { base: base5 } : {}) };
      };
      // Só faz sentido a versão sem imprint se algum imprint entra nos status do herói.
      const applies = Boolean((imp?.samuh?.self && imp.samuh.key) || (imp?.usingMine && imp.mine?.key));
      return { on: make(false), off: applies ? make(true) : null, imp };
    });
    const byCode = Object.fromEntries(prepared.filter((p: any) => p.on?.code).map((p: any) => [p.on.code, p]));
    const results = optimizeMany(
      prepared.map((p: any) => p.on),
      s.gear.state.items,
      { ...options, equipped: this.gear.equippedByCode(s) },
    ).map((r: any) => {
      const p = byCode[r.code];
      if (!p?.imp) return { ...r, imprint: null };
      // Mesmas peças, recalculadas sem o imprint (para o botão na build, sem rodar o otimizador de novo).
      const off = p.off && {
        ref: p.off.ref,
        builds: (r.builds || []).map((b: any) => describeEquipped(p.off, b.items)),
        equipped: r.equipped ? describeEquipped(p.off, r.equipped.items) : null,
      };
      return { ...r, imprint: { ...p.imp, applies: Boolean(p.off) }, noImprint: off || null };
    });
    return { results };
  }
}

const pieceView = (it: any) =>
  it && {
    id: it.id,
    slot: it.slot,
    set: it.set,
    level: it.level,
    enhance: it.enhance,
    rank: it.rank,
    main: it.main,
    subs: it.subs,
    autoFix: it.autoFix || [],
    noLevel: Boolean(it.noLevel),
  };

/**
 * Imprint do herói: o da build do Samuh (grau e modo) e o que a conta salvou no editor, com o valor
 * em status. Modo "time" (equipe) não entra nos status do herói; sem modo informado, conta como foco no herói.
 */
function imprintInfo(t: any, sel: any) {
  const info = heroExtrasInfo(t.code);
  const grade = (g: string) => info.imprint?.grades.find((x: any) => x.grade === g) || null;
  const s = t.source === "samuh" ? t.imprint : null;
  let samuh = null;
  if (s?.grade) {
    const g = grade(s.grade);
    const self = s.mode !== "time";
    samuh = {
      grade: s.grade,
      mode: s.mode,
      counted: s.counted,
      bonus: s.bonus,
      self,
      key: self ? g?.key || null : null,
      value: self ? g?.value || 0 : 0,
    };
  }
  const mine = sel?.imprint ? { grade: sel.imprint, key: grade(sel.imprint)?.key || null, value: grade(sel.imprint)?.value || 0 } : null;
  if (!samuh && !mine) return null;
  return { samuh, mine, usingMine: Boolean(sel) };
}
