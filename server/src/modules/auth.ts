// Contas e sessões (TypeORM). Perfis "user" e "admin": a primeira conta criada vira admin; ADMIN_USERS
// também dá admin. Admin pode bloquear contas, trocar perfis e encerrar sessões (aba Admin).
import { BadRequestException, Body, Controller, Get, Injectable, Logger, NotFoundException, OnApplicationBootstrap, Post, Req, Res } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import type { Response } from "express";
import { DataSource, In, IsNull, LessThan, MoreThan, Not } from "typeorm";
import { checkInput, checkPassword, envAdmins, hashPassword, newSalt, newToken, ROLES, SESSION_DAYS, userKey } from "../domain/accounts.js";
import {
  ArenaDefense, GearFile, GvgAttack, GvgDefense, HistorySnapshot, PasswordReset, RtaDraft, Session, User, UserHero,
} from "../database/entities.js";
import { type AppRequest, clearSessionCookie, CurrentUser, Public, roleOf, setSessionCookie } from "../common/auth.js";
import { hashResetToken, issueResetToken, RESET_HOURS } from "../common/password-reset.js";
import { type AuthUser, UserStateService } from "../common/user-state.service.js";

@Injectable()
export class AuthService implements OnApplicationBootstrap {
  private readonly log = new Logger("Auth");
  constructor(@InjectDataSource() private readonly db: DataSource, private readonly states: UserStateService) {}

  private get users() {
    return this.db.getRepository(User);
  }
  private get sessions() {
    return this.db.getRepository(Session);
  }
  private get resets() {
    return this.db.getRepository(PasswordReset);
  }

  async onApplicationBootstrap() {
    await this.ensureAdmin();
    await this.sessions.delete({ expiresAt: LessThan(new Date()) });
    await this.resets.delete({ expiresAt: LessThan(new Date(Date.now() - 7 * 864e5)) });
  }

  /** Sem nenhum admin (contas antigas, de antes dos perfis), a conta mais antiga vira admin. */
  async ensureAdmin() {
    const all = await this.users.find({ order: { createdAt: "ASC" } });
    if (!all.length || all.some((u) => !u.disabled && roleOf(u.key, u.role) === "admin")) return;
    const first = all.find((u) => !u.disabled);
    if (!first) return;
    await this.users.update(first.id, { role: "admin" });
    this.log.log(`Nenhum admin encontrado: a conta "${first.name}" virou admin.`);
  }

  private async newSession(user: User) {
    const token = newToken();
    await this.sessions.insert({ token, userId: user.id, expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5) });
    return token;
  }

  private view(u: User) {
    return { id: u.id, key: u.key, name: u.name, role: roleOf(u.key, u.role) };
  }

  async register(name: string, password: string) {
    try {
      name = checkInput(name, password);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    const count = await this.users.count();
    if (process.env.ALLOW_REGISTRATION === "false" && count) throw new BadRequestException("Novas contas estão desativadas. Peça a um admin.");
    const key = userKey(name);
    if (await this.users.exist({ where: { key } })) throw new BadRequestException("Já existe uma conta com esse nome.");
    const salt = newSalt();
    const u = await this.users.save(this.users.create({ key, name, salt, hash: hashPassword(password, salt), role: count ? "user" : "admin", lastLoginAt: new Date() }));
    return { token: await this.newSession(u), user: this.view(u) };
  }

  async login(name: string, password: string) {
    const u = await this.users.findOne({ where: { key: userKey(name) } });
    if (!u || !checkPassword(password, u.salt, u.hash)) throw new BadRequestException("Nome ou senha incorretos.");
    if (u.disabled) throw new BadRequestException("Esta conta está bloqueada. Fale com um admin.");
    await this.users.update(u.id, { lastLoginAt: new Date() });
    return { token: await this.newSession(u), user: this.view(u) };
  }

  async logout(token?: string) {
    if (token) await this.sessions.delete({ token });
  }

  // ---------- Senha ----------
  private checkNewPassword(password: string) {
    if (String(password || "").length < 4) throw new BadRequestException("A senha precisa ter pelo menos 4 caracteres.");
  }

  private async setPassword(userId: string, password: string) {
    const salt = newSalt();
    await this.users.update(userId, { salt, hash: hashPassword(password, salt) });
  }

  /** Link de redefinição gerado por um admin. */
  async createResetLink(key: string, actor: AuthUser) {
    const u = await this.users.findOne({ where: { key } });
    if (!u) throw new NotFoundException("Conta não encontrada.");
    const r = await issueResetToken(this.db, u.id, actor.id);
    this.log.log(`${actor.name} gerou um link de redefinição de senha para "${u.name}".`);
    return { name: u.name, path: r.path, expiresAt: r.expiresAt.getTime(), hours: RESET_HOURS };
  }

  /** Link válido (não usado, dentro do prazo) e a conta dele. */
  private async validReset(token: string) {
    const r = token ? await this.resets.findOne({ where: { tokenHash: hashResetToken(token), usedAt: IsNull(), expiresAt: MoreThan(new Date()) } }) : null;
    const u = r ? await this.users.findOne({ where: { id: r.userId } }) : null;
    if (!r || !u) throw new BadRequestException("Este link de redefinição não vale mais (já foi usado, expirou ou foi trocado por outro). Peça um novo a um admin.");
    if (u.disabled) throw new BadRequestException("Esta conta está bloqueada. Fale com um admin.");
    return { r, u };
  }

  async checkReset(token: string) {
    const { r, u } = await this.validReset(token);
    return { name: u.name, expiresAt: r.expiresAt.getTime() };
  }

  /** Troca a senha pelo link: encerra todas as sessões da conta e já entra com uma nova. */
  async resetPassword(token: string, password: string) {
    this.checkNewPassword(password);
    const { r, u } = await this.validReset(token);
    const used = await this.resets.update({ id: r.id, usedAt: IsNull() }, { usedAt: new Date() });
    if (!used.affected) throw new BadRequestException("Este link de redefinição já foi usado.");
    await this.setPassword(u.id, password);
    await this.sessions.delete({ userId: u.id });
    await this.users.update(u.id, { lastLoginAt: new Date() });
    this.log.log(`Senha de "${u.name}" redefinida pelo link.`);
    return { token: await this.newSession(u), user: this.view(u) };
  }

  /** Trocar a própria senha (logado): pede a senha atual e encerra as outras sessões. */
  async changePassword(actor: AuthUser, current: string, password: string) {
    this.checkNewPassword(password);
    const u = await this.users.findOne({ where: { id: actor.id } });
    if (!u || !checkPassword(current, u.salt, u.hash)) throw new BadRequestException("A senha atual não confere.");
    await this.setPassword(u.id, password);
    const others = await this.sessions.delete({ userId: u.id, token: Not(actor.token) });
    await this.resets.delete({ userId: u.id, usedAt: IsNull() });
    return { ok: true, otherSessionsClosed: others.affected || 0 };
  }

  hasUsers() {
    return this.users.exist();
  }

  // ---------- Administração ----------
  async listUsers() {
    const users = await this.users.find({ order: { lastLoginAt: { direction: "DESC", nulls: "LAST" } } });
    const ids = users.map((u) => u.id);
    const counts = async (entity: any, alias = "x") => {
      if (!ids.length) return new Map<string, number>();
      const rows = await this.db.getRepository(entity).createQueryBuilder(alias)
        .select(`${alias}."userId"`, "userId").addSelect("count(*)::int", "n")
        .where(`${alias}."userId" IN (:...ids)`, { ids }).groupBy(`${alias}."userId"`).getRawMany();
      return new Map(rows.map((r: any) => [r.userId, r.n]));
    };
    const now = new Date();
    const [sessions, heroes, snaps, drafts, attacks, defenses, arena] = await Promise.all([
      ids.length ? this.sessions.createQueryBuilder("s").select('s."userId"', "userId").addSelect("count(*)::int", "n")
        .where('s."userId" IN (:...ids) AND s."expiresAt" > :now', { ids, now }).groupBy('s."userId"').getRawMany()
        .then((r) => new Map(r.map((x: any) => [x.userId, x.n]))) : new Map(),
      counts(UserHero), counts(HistorySnapshot), counts(RtaDraft), counts(GvgAttack), counts(GvgDefense), counts(ArenaDefense),
    ]);
    const files = ids.length ? await this.db.getRepository(GearFile).find({ where: { userId: In(ids) }, select: { userId: true, fileName: true, uploadedAt: true } }) : [];
    const fileOf = new Map(files.map((f) => [f.userId, f]));
    return users.map((u) => ({
      key: u.key, name: u.name, role: roleOf(u.key, u.role), roleFromEnv: envAdmins().has(u.key), disabled: u.disabled,
      createdAt: u.createdAt?.getTime() || null, lastLoginAt: u.lastLoginAt?.getTime() || null,
      sessions: sessions.get(u.id) || 0,
      heroes: heroes.get(u.id) || 0, snapshots: snaps.get(u.id) || 0, drafts: drafts.get(u.id) || 0,
      gvgAttacks: attacks.get(u.id) || 0, gvgDefenses: defenses.get(u.id) || 0, arenaDefenses: arena.get(u.id) || 0,
      gearFile: fileOf.get(u.id)?.fileName || null, gearAt: fileOf.get(u.id)?.uploadedAt?.getTime() || null,
    }));
  }

  private async activeAdmins(except?: string) {
    const all = await this.users.find({ where: { disabled: false } });
    return all.filter((u) => u.id !== except && roleOf(u.key, u.role) === "admin").length;
  }

  async updateUser(key: string, { role, disabled }: { role?: string; disabled?: boolean }, actor: AuthUser) {
    const u = await this.users.findOne({ where: { key } });
    if (!u) throw new NotFoundException("Conta não encontrada.");
    if (u.id === actor.id && (role === "user" || disabled === true)) throw new BadRequestException("Você não pode tirar o seu próprio acesso de admin.");
    if (role != null) {
      if (!ROLES.includes(role)) throw new BadRequestException("Perfil inválido.");
      if (role === "user" && envAdmins().has(u.key)) throw new BadRequestException("Essa conta é admin pelo ADMIN_USERS do servidor.");
    }
    const nextRole = (role ?? u.role) as User["role"];
    const nextDisabled = disabled ?? u.disabled;
    const stillAdmin = !nextDisabled && roleOf(u.key, nextRole) === "admin";
    if (!stillAdmin && roleOf(u.key, u.role) === "admin" && !(await this.activeAdmins(u.id))) {
      throw new BadRequestException("Precisa sobrar pelo menos um admin ativo.");
    }
    await this.users.update(u.id, { role: nextRole, disabled: !!nextDisabled });
    if (nextDisabled) {
      await this.sessions.delete({ userId: u.id });
      this.states.forget(u.id);
    }
    return (await this.listUsers()).find((x) => x.key === key);
  }

  async revokeSessions(key: string) {
    const u = await this.users.findOne({ where: { key } });
    if (!u) throw new NotFoundException("Conta não encontrada.");
    const r = await this.sessions.delete({ userId: u.id });
    return r.affected || 0;
  }
}

@Controller("api/auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Get("me")
  async me(@CurrentUser() u: AuthUser | null) {
    return { user: u ? { name: u.name, role: u.role } : null, hasUsers: await this.auth.hasUsers() };
  }

  @Public()
  @Post("register")
  async register(@Body() body: any, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.register(body?.name, body?.password);
    setSessionCookie(res, token);
    return { user: { name: user.name, role: user.role } };
  }

  @Public()
  @Post("login")
  async login(@Body() body: any, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.login(body?.name, body?.password);
    setSessionCookie(res, token);
    return { user: { name: user.name, role: user.role } };
  }

  /** Confere um link de redefinição antes de mostrar o formulário. */
  @Public()
  @Post("reset/check")
  checkReset(@Body() body: any) {
    return this.auth.checkReset(String(body?.token || ""));
  }

  @Public()
  @Post("reset")
  async reset(@Body() body: any, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.resetPassword(String(body?.token || ""), body?.password);
    setSessionCookie(res, token);
    return { user: { name: user.name, role: user.role } };
  }

  @Post("password")
  changePassword(@Body() body: any, @CurrentUser() u: AuthUser) {
    return this.auth.changePassword(u, body?.current, body?.password);
  }

  @Public()
  @Post("logout")
  async logout(@Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.user?.token);
    clearSessionCookie(res);
    return { ok: true };
  }
}
