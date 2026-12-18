// GvG: defesas mais comuns (dados globais do E7GW/EpicSevenBuilds) e, por conta, os seus ataques
// (time usado contra uma defesa) e as suas defesas (o seu time na torre e se segurou).
import { BadGatewayException, BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { gvgPayload, loadGvg, resetGvg, teamKey } from "../domain/gvg/index.js";
import { addNote, deleteNote, loadNotes } from "../domain/gvg/notes.js";
import { lookupDefense, startSync, syncStatus } from "../domain/gvg/sync.js";
import { GvgDefense } from "../database/entities.js";
import { State } from "../common/auth.js";
import { rule } from "../common/errors.js";
import { heroName, type UserState } from "../common/user-state.service.js";
import { MetricsService } from "./metrics.js";
import { GvgDefenseDto, GvgNoteDto, LookupDto } from "./dto/game.dto.js";

const okCode = (c: unknown) => typeof c === "string" && /^[a-z0-9_]{2,20}$/i.test(c);
const team = (list: unknown, min: number, max: number) => {
  const codes = [...new Set((Array.isArray(list) ? list : []).filter(okCode))] as string[];
  return codes.length >= min && codes.length <= max ? codes : null;
};

const defView = (d: GvgDefense) => ({
  id: d.id,
  heroes: d.heroes,
  key: teamKey(d.heroes),
  attackers: d.attackers,
  artifacts: d.artifacts,
  result: d.result,
  text: d.text,
  at: d.at,
});

@Controller("api/gvg")
export class GvgController {
  constructor(
    private readonly metrics: MetricsService,
    @InjectDataSource() private readonly db: DataSource,
  ) {}

  private get defenses() {
    return this.db.getRepository(GvgDefense);
  }

  @Get()
  get() {
    return { ...gvgPayload(), sync: syncStatus() };
  }

  @Get("sync")
  sync() {
    return syncStatus();
  }

  @Post("sync")
  startSync() {
    return { started: startSync(resetGvg), status: syncStatus() };
  }

  // Busca no E7GW os ataques de uma defesa fora do top 50 (ou de um trio digitado).
  @Post("lookup")
  async lookup(@Body() body: LookupDto) {
    const names = Array.isArray(body?.names) ? body.names.map(String).filter(Boolean).slice(0, 3) : [];
    if (names.length !== 3) throw new BadRequestException("Informe os 3 heróis da defesa.");
    try {
      await lookupDefense(names);
    } catch (e) {
      console.error("Consulta ao E7GW falhou:", e);
      throw new BadGatewayException("Não consegui buscar essa defesa no E7GW agora. Tente de novo mais tarde.");
    }
    resetGvg();
    const want = names
      .map((n: string) => n.toLowerCase())
      .sort()
      .join("|");
    const id = loadGvg().defenses.find(
      (d: any) =>
        d.heroes
          .map((h: any) => h.name.toLowerCase())
          .sort()
          .join("|") === want,
    )?.id;
    return { ...gvgPayload(), sync: syncStatus(), id };
  }

  // ---------- Seus ataques (notas nos ataques de cada defesa) ----------
  @Post("notes")
  addNote(@Body() body: GvgNoteDto, @State() s: UserState) {
    const note = rule(() => addNote(body || {}));
    this.metrics.track(s.user.id, "team", note.heroes || []);
    return { note, notes: loadNotes() };
  }

  @Delete("notes/:id")
  deleteNote(@Param("id") id: string) {
    deleteNote(id);
    return { notes: loadNotes() };
  }

  // ---------- Suas defesas ----------
  @Get("defenses")
  async listDefenses(@State() s: UserState) {
    const rows = await this.defenses.find({ where: { userId: s.user.id }, order: { at: "DESC" }, take: 500 });
    // Resumo por time de defesa: quantas vezes segurou e caiu.
    const byTeam = new Map<string, any>();
    for (const d of rows) {
      const k = teamKey(d.heroes);
      const t = byTeam.get(k) || { key: k, heroes: d.heroes, names: d.heroes.map(heroName), held: 0, fell: 0, last: d.at };
      if (d.result === "held") t.held++;
      else t.fell++;
      byTeam.set(k, t);
    }
    return {
      defenses: rows.map(defView),
      teams: [...byTeam.values()]
        .map((t) => ({ ...t, rate: t.held / Math.max(1, t.held + t.fell) }))
        .sort((a, b) => b.held + b.fell - (a.held + a.fell)),
    };
  }

  @Post("defenses")
  async addDefense(@Body() body: GvgDefenseDto, @State() s: UserState) {
    const heroes = team(body?.heroes, 3, 3);
    if (!heroes) throw new BadRequestException("Escolha os 3 heróis da sua defesa.");
    const attackers = body?.attackers?.length ? team(body.attackers, 1, 3) : null;
    if (body?.attackers?.length && !attackers) throw new BadRequestException("O time atacante tem até 3 heróis.");
    if (body?.result !== "held" && body?.result !== "fell") throw new BadRequestException("Marque se a defesa segurou ou caiu.");
    const arts: Record<string, string> = {};
    for (const [code, name] of Object.entries(body?.artifacts || {}))
      if (okCode(code) && heroes.includes(code) && name) arts[code] = String(name).slice(0, 60);
    const saved = await this.defenses.save(
      this.defenses.create({
        userId: s.user.id,
        heroes,
        attackers,
        artifacts: Object.keys(arts).length ? arts : null,
        result: body.result,
        text: String(body?.text || "")
          .trim()
          .slice(0, 2000),
        at: body?.at && !Number.isNaN(Date.parse(body.at)) ? new Date(body.at) : new Date(),
      }),
    );
    this.metrics.track(s.user.id, "defense", heroes);
    return { defense: defView(saved), ...(await this.listDefenses(s)) };
  }

  @Delete("defenses/:id")
  async removeDefense(@Param("id") id: string, @State() s: UserState) {
    const r = await this.defenses.delete({ id, userId: s.user.id });
    if (!r.affected) throw new NotFoundException("Registro não encontrado.");
    return this.listDefenses(s);
  }
}
