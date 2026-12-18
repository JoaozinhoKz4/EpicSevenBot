// Draft de RTA: dados da temporada (globais), sugestões e o histórico de drafts da conta.
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { buildModel, heroCatalog, recommend } from "../domain/rta/model.js";
import { draftStats, draftSummary, manualDraft } from "../domain/rta/drafts.js";
import { loadSeason, startUpdate, status as rtaStatus } from "../domain/rta/store.js";
import { RtaDraft } from "../database/entities.js";
import { Public, State } from "../common/auth.js";
import { ApiError, rule } from "../common/errors.js";
import { heroName, type UserState } from "../common/user-state.service.js";
import { GearService } from "./gear.js";
import { MetricsService } from "./metrics.js";
import { DraftUpdateDto, ManualDraftDto, RecommendDto, SeasonDto } from "./dto/game.dto.js";

@Injectable()
export class RtaService {
  private readonly models = new Map<string, { fetchedAt: string; model: any }>();

  /** Modelo da temporada (refeito só quando os dados mudam). */
  model(season?: string | null) {
    const data = loadSeason(season || null);
    if (!data) return null;
    const hit = this.models.get(data.season);
    if (hit?.fetchedAt === data.fetchedAt) return hit.model;
    const model = buildModel(data);
    this.models.set(data.season, { fetchedAt: data.fetchedAt, model });
    return model;
  }

  requireModel(season?: string | null) {
    const m = this.model(season);
    if (!m) throw new ApiError(409, "Ainda não há dados de RTA. Clique em Atualizar dados e aguarde o download.", { status: rtaStatus() });
    return m;
  }
}

const view = (d: RtaDraft) => ({
  id: d.id,
  season: d.season,
  first: d.first,
  prebans: d.prebans,
  picks: d.picks,
  postban: d.postban,
  myFinal: d.myFinal,
  oppFinal: d.oppFinal,
  winProb: d.winProb,
  result: d.result,
  note: d.note,
  createdAt: d.createdAt,
});

@Controller("api/rta")
export class RtaController {
  constructor(
    private readonly rta: RtaService,
    private readonly gear: GearService,
    private readonly metrics: MetricsService,
    @InjectDataSource() private readonly db: DataSource,
  ) {}

  private get drafts() {
    return this.db.getRepository(RtaDraft);
  }

  @Public()
  @Get("status")
  status() {
    return rtaStatus();
  }

  @Post("update")
  update(@Body() body: SeasonDto) {
    return { started: startUpdate(body?.season || null), status: rtaStatus() };
  }

  @Public()
  @Get("heroes")
  heroes(@Query("season") season?: string) {
    const m = this.rta.requireModel(season);
    return {
      season: m.data.season,
      seasonName: m.data.seasonName,
      fetchedAt: m.data.fetchedAt,
      gamesCount: m.data.gamesCount,
      heroes: heroCatalog(m),
    };
  }

  /** Sugestões do passo atual. Quando o draft chega no resultado, ele entra no histórico da conta. */
  @Post("recommend")
  async recommend(@Body() body: RecommendDto, @State() s: UserState) {
    const { season, state: draft, onlyOwned, onlyBuilt } = body || {};
    const m = this.rta.requireModel(season);
    // Montados filtram mais que "da conta": se os dois estiverem ligados, vale o de montados.
    const pool = onlyBuilt ? new Set(this.gear.builtCodes(s)) : new Set(s.gear.state.owned || []);
    const rec: any = recommend(m, draft, { owned: pool, onlyOwned: Boolean(onlyOwned || onlyBuilt) });
    const sum = draftSummary(rec, m.data.season);
    if (sum) {
      const existing = await this.drafts.findOne({ where: { userId: s.user.id, key: sum.key } });
      if (existing) rec.savedDraft = view(existing);
      else {
        const saved = await this.drafts.save(this.drafts.create({ ...sum, userId: s.user.id }));
        this.metrics.track(s.user.id, "pick", sum.picks.me);
        rec.savedDraft = view(saved);
      }
    }
    return rec;
  }

  // ---------- Histórico de drafts da conta ----------
  @Get("drafts")
  async list(@State() s: UserState, @Query("limit") limit?: string, @Query("season") season?: string) {
    const where: any = { userId: s.user.id };
    if (season) where.season = season;
    const all = await this.drafts.find({ where, order: { createdAt: "DESC" } });
    const stats = draftStats(all);
    const named = (list: any[]) => list.map((h: any) => ({ ...h, name: heroName(h.code) }));
    const seasons = await this.drafts
      .createQueryBuilder("d")
      .select("DISTINCT d.season", "season")
      .where("d.userId = :u", { u: s.user.id })
      .andWhere("d.season IS NOT NULL")
      .getRawMany();
    return {
      drafts: all.slice(0, Math.min(1000, Number(limit) || 300)).map(view),
      seasons: seasons
        .map((r: any) => r.season)
        .sort()
        .reverse(),
      stats: { ...stats, heroes: named(stats.heroes), against: named(stats.against) },
    };
  }

  /** Registra uma partida jogada sem passar pelo simulador. */
  @Post("drafts")
  async create(@Body() body: ManualDraftDto, @State() s: UserState) {
    const d: any = rule(() => manualDraft(body));
    if (!d.season) d.season = this.rta.model(null)?.data?.season || null;
    const saved = await this.drafts.save(this.drafts.create({ ...d, userId: s.user.id }));
    this.metrics.track(s.user.id, "pick", d.picks.me);
    return { draft: view(saved as any) };
  }

  /** Marca o resultado (win/loss) e/ou escreve uma nota no draft. */
  @Patch("drafts/:id")
  async update1(@Param("id") id: string, @Body() body: DraftUpdateDto, @State() s: UserState) {
    const d = await this.drafts.findOne({ where: { id, userId: s.user.id } });
    if (!d) throw new NotFoundException("Draft não encontrado.");
    if (body?.result !== undefined) {
      if (![null, "win", "loss"].includes(body.result)) throw new BadRequestException("Resultado inválido.");
      d.result = body.result;
    }
    if (body?.note !== undefined)
      d.note =
        String(body.note || "")
          .trim()
          .slice(0, 1000) || null;
    return { draft: view(await this.drafts.save(d)) };
  }

  @Delete("drafts/:id")
  async remove(@Param("id") id: string, @State() s: UserState) {
    const r = await this.drafts.delete({ id, userId: s.user.id });
    return { deleted: Boolean(r.affected) };
  }
}
