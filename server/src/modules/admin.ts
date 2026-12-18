// Aba Admin: contas (perfil, bloqueio, sessões) e métricas da plataforma.
import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { AdminOnly, CurrentUser } from "../common/auth.js";
import type { AuthUser } from "../common/user-state.service.js";
import { AuthService } from "./auth.js";
import { MetricsService } from "./metrics.js";
import { UpdateUserDto } from "./dto/auth.dto.js";

@AdminOnly()
@Controller("api/admin")
export class AdminController {
  constructor(
    private readonly auth: AuthService,
    private readonly metrics: MetricsService,
  ) {}

  @Get("users")
  async users() {
    return { users: await this.auth.listUsers(), database: true };
  }

  @Patch("users/:key")
  async update(@Param("key") key: string, @Body() body: UpdateUserDto, @CurrentUser() me: AuthUser) {
    return { user: await this.auth.updateUser(key, { role: body?.role, disabled: body?.disabled }, me) };
  }

  @Post("users/:key/logout")
  async logout(@Param("key") key: string) {
    return { revoked: await this.auth.revokeSessions(key) };
  }

  /** Gera um link de redefinição de senha (uso único) para o admin passar para a pessoa. */
  @Post("users/:key/reset-link")
  resetLink(@Param("key") key: string, @CurrentUser() u: AuthUser) {
    return this.auth.createResetLink(key, u);
  }

  @Get("metrics")
  metricsReport(@Query("days") days?: string) {
    const d = Math.max(0, Math.min(3650, Number(days ?? 30) || 0));
    return this.metrics.report(d);
  }
}
