// Compartilhar build (Fase 3, item 8 do roadmap): gera um link público, só de leitura, com uma cópia congelada
// da build. Quem abre o link não precisa de conta e não vê nada além daquela build.
import { Body, Controller, Delete, Get, NotFoundException, Param, Post } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import crypto from "node:crypto";
import { DataSource } from "typeorm";
import { SharedBuild } from "../database/entities.js";
import { CurrentUser, Public } from "../common/auth.js";
import type { AuthUser } from "../common/user-state.service.js";
import { sanitizeBuild } from "../domain/share.js";
import { ShareBuildDto } from "./dto/game.dto.js";

/** Links por conta (os mais antigos saem quando passa disso). */
const MAX_PER_USER = 100;
@Controller("api/share")
export class ShareController {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private get repo() {
    return this.db.getRepository(SharedBuild);
  }

  /** Cria o link de uma build. Devolve o id (o link é /?build=<id>). */
  @Post()
  async create(@Body() body: ShareBuildDto, @CurrentUser() u: AuthUser) {
    const payload = { ...sanitizeBuild(body), by: u.name, sharedAt: new Date().toISOString() };
    const id = crypto.randomBytes(12).toString("base64url"); // 16 caracteres, impossível de adivinhar
    await this.repo.insert({ id, userId: u.id, payload: payload as any }); // jsonb: o TypeORM não tipa o conteúdo
    // Limite por conta: apaga os mais antigos.
    const old = await this.repo.find({ where: { userId: u.id }, order: { createdAt: "DESC" }, skip: MAX_PER_USER, select: { id: true } });
    if (old.length) await this.repo.delete(old.map((o) => o.id));
    return { id, path: `/?build=${id}` };
  }

  /** Abre uma build compartilhada (público). */
  @Public()
  @Get(":id")
  async get(@Param("id") id: string) {
    const row = /^[A-Za-z0-9_-]{16}$/.test(id) ? await this.repo.findOne({ where: { id } }) : null;
    if (!row) throw new NotFoundException("Esse link de build não existe mais.");
    await this.repo.increment({ id }, "views", 1);
    return { ...row.payload, views: row.views + 1 };
  }

  /** Apaga um link que a própria conta criou. */
  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() u: AuthUser) {
    const r = await this.repo.delete({ id, userId: u.id });
    if (!r.affected) throw new NotFoundException("Link não encontrado.");
    return { ok: true };
  }
}
