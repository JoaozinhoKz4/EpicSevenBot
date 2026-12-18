// Métricas de uso da plataforma (só admin): heróis mais usados, pickados, buildados e montados nas contas.
//   build    builds geradas no otimizador (aba Builds)
//   pick     heróis do seu lado em drafts de RTA concluídos
//   team     heróis em ataques registrados (Arena e GvG)
//   defense  heróis nas defesas de GvG registradas
// "Contas com build" vem da tabela user_heroes (4+ peças no gear atual de cada conta).
import { Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { UsageEvent, UserHero } from "../database/entities.js";
import { heroName } from "../common/user-state.service.js";

export const KINDS = ["build", "pick", "team", "defense"] as const;
const okCode = (c: unknown) => typeof c === "string" && /^[a-z0-9_]{2,20}$/i.test(c);

@Injectable()
export class MetricsService {
  private readonly log = new Logger("Métricas");
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** Registra uso de heróis. Não atrasa a resposta: erro só vai para o log. */
  track(userId: string | null, kind: (typeof KINDS)[number], heroes: unknown[]) {
    const list = [...new Set((heroes || []).filter(okCode))] as string[];
    if (!list.length) return;
    this.db
      .getRepository(UsageEvent)
      .insert(list.map((hero) => ({ userId, kind, hero })))
      .catch((e) => this.log.error(`Não consegui gravar a métrica: ${e.message}`));
  }

  async report(days: number) {
    const since = days > 0 ? new Date(Date.now() - days * 864e5) : null;
    const ev = this.db.getRepository(UsageEvent).createQueryBuilder("e");
    if (since) ev.where("e.createdAt >= :since", { since });
    const [rows, totals, accounts] = await Promise.all([
      ev
        .clone()
        .select("e.hero", "hero")
        .addSelect("e.kind", "kind")
        .addSelect("count(*)::int", "n")
        .addSelect('count(DISTINCT e."userId")::int', "users")
        .groupBy("e.hero")
        .addGroupBy("e.kind")
        .getRawMany(),
      ev.clone().select("count(*)::int", "events").addSelect('count(DISTINCT e."userId")::int', "users").getRawOne(),
      this.db
        .getRepository(UserHero)
        .createQueryBuilder("h")
        .select("h.code", "code")
        .addSelect("count(*)::int", "owned")
        .addSelect("count(*) FILTER (WHERE h.built)::int", "built")
        .groupBy("h.code")
        .getRawMany(),
    ]);
    const accountsTotal = await this.db
      .getRepository(UserHero)
      .createQueryBuilder("h")
      .select('count(DISTINCT h."userId")::int', "n")
      .getRawOne();

    const heroes = new Map<string, any>();
    const get = (code: string) => {
      if (!heroes.has(code))
        heroes.set(code, {
          code,
          name: heroName(code),
          build: 0,
          pick: 0,
          team: 0,
          defense: 0,
          accountsBuilt: 0,
          accountsOwned: 0,
          users: 0,
        });
      return heroes.get(code);
    };
    for (const r of rows) {
      const h = get(r.hero);
      h[r.kind] = (h[r.kind] || 0) + r.n;
      h.users = Math.max(h.users, r.users);
    }
    for (const a of accounts) Object.assign(get(a.code), { accountsOwned: a.owned, accountsBuilt: a.built });
    const list = [...heroes.values()].map((h) => ({ ...h, uses: h.build + h.pick + h.team + h.defense }));
    const top = (key: string) =>
      list
        .filter((h) => h[key] > 0)
        .sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name))
        .slice(0, 15);
    return {
      days,
      since: since?.toISOString() || null,
      totals: { events: totals?.events || 0, users: totals?.users || 0, accounts: accountsTotal?.n || 0, heroes: list.length },
      top: { uses: top("uses"), pick: top("pick"), build: top("build"), accountsBuilt: top("accountsBuilt") },
      heroes: list.sort((a, b) => b.uses - a.uses || b.accountsBuilt - a.accountsBuilt || a.name.localeCompare(b.name)),
    };
  }
}
