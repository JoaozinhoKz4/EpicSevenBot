// Contas e sessões (TypeORM). Perfis "user" e "admin": toda conta nasce "user" e só um admin logado promove outra
// conta (aba Admin, PATCH /api/admin/users/:key). Não há admin automático (primeira conta, conta mais antiga ou
// variável de ambiente). Admin pode bloquear contas, trocar perfis e encerrar sessões.
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import type { AccountInfo, AuthMe, AuthResult } from "../../../shared/api.js";
import { InjectDataSource } from "@nestjs/typeorm";
import type { Response } from "express";
import { DataSource, In, IsNull, LessThan, MoreThan, Not } from "typeorm";
import {
  checkInput,
  checkNewPassword,
  checkPassword,
  hashPassword,
  newSalt,
  newToken,
  normalizeEmail,
  PASSWORD_MIN,
  ROLES,
  SESSION_DAYS,
  userKey,
} from "../domain/accounts.js";
import {
  ArenaDefense,
  GearFile,
  GvgAttack,
  GvgDefense,
  HistorySnapshot,
  PasswordRecovery,
  PasswordReset,
  RtaDraft,
  Session,
  User,
  UserHero,
} from "../database/entities.js";
import { type AppRequest, clearSessionCookie, CurrentUser, Public, roleOf, setSessionCookie } from "../common/auth.js";
import { linkMail, mailEnabled, sendMail } from "../common/mailer.js";
import { hashResetToken, issueResetToken, publicUrl, RESET_HOURS } from "../common/password-reset.js";
import { hitRateLimit, pruneRateHits } from "../common/rate-limit.js";
import { type AuthUser, UserStateService } from "../common/user-state.service.js";
import { checkRecoveryAnswers, recoveryQuizFromGear } from "../domain/recovery.js";
import {
  ChangePasswordDto,
  CredentialsDto,
  PasswordDto,
  RecoverAnswerDto,
  RecoverEmailDto,
  RecoverStartDto,
  ResetPasswordDto,
  SetEmailDto,
  TokenDto,
} from "./dto/auth.dto.js";

// "Esqueci minha senha" pelo gear: limites de tentativas.
const RECOVERY_ENABLED = process.env.GEAR_RECOVERY !== "false";
/** Tentativas que não deram certo, por conta, dentro da janela. */
const RECOVERY_MAX_TRIES = Math.max(1, Number(process.env.RECOVERY_MAX_TRIES) || 3);
const RECOVERY_WINDOW_HOURS = Math.max(1, Number(process.env.RECOVERY_WINDOW_HOURS) || 24);
/** Tempo para responder as perguntas. */
const RECOVERY_MINUTES = 10;
/** Por endereço (IP), para ninguém sair testando várias contas (vale para o gear e para o e-mail). */
const RECOVERY_PER_IP_HOUR = 10;
/** E-mails de recuperação por conta e por hora (passou disso, não envia, mas a resposta é a mesma). */
const RECOVERY_MAILS_PER_HOUR = 3;
/** E-mails de confirmação por conta e por hora (ao cadastrar ou trocar o e-mail). */
const CONFIRM_MAILS_PER_HOUR = 5;
/** Resposta da recuperação por e-mail: igual exista a conta ou não, para não revelar quais contas existem. */
const EMAIL_SENT_MESSAGE =
  "Se essa conta existir e tiver um e-mail confirmado, enviamos um link para redefinir a senha. Confira também a caixa de spam.";
/** Resposta das perguntas do gear quando não dá para abrir (conta inexistente, bloqueada ou sem gear): uma só. */
const GEAR_UNAVAILABLE_MESSAGE =
  "Não foi possível abrir as perguntas. Confira o nome da conta; se estiver certo, ela pode estar sem gear importado suficiente ou bloqueada. Tente pelo e-mail ou peça a um admin um link de redefinição.";
const UNIQUE_VIOLATION = "23505";

@Injectable()
export class AuthService implements OnApplicationBootstrap {
  private readonly log = new Logger("Auth");
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly states: UserStateService,
  ) {}

  private get users() {
    return this.db.getRepository(User);
  }
  private get sessions() {
    return this.db.getRepository(Session);
  }
  private get resets() {
    return this.db.getRepository(PasswordReset);
  }
  private get recoveries() {
    return this.db.getRepository(PasswordRecovery);
  }

  async onApplicationBootstrap() {
    await this.sessions.delete({ expiresAt: LessThan(new Date()) });
    await this.resets.delete({ expiresAt: LessThan(new Date(Date.now() - 7 * 864e5)) });
    await this.recoveries.delete({ createdAt: LessThan(new Date(Date.now() - 7 * 864e5)) });
    await pruneRateHits(this.db);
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
    if (process.env.ALLOW_REGISTRATION === "false" && count)
      throw new BadRequestException("Novas contas estão desativadas. Peça a um admin.");
    const key = userKey(name);
    if (await this.users.exist({ where: { key } })) throw new BadRequestException("Já existe uma conta com esse nome.");
    const salt = newSalt();
    const u = await this.users.save(
      this.users.create({ key, name, salt, hash: hashPassword(password, salt), role: "user", lastLoginAt: new Date() }),
    );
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
    try {
      checkNewPassword(password);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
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
    const r = token
      ? await this.resets.findOne({ where: { tokenHash: hashResetToken(token), usedAt: IsNull(), expiresAt: MoreThan(new Date()) } })
      : null;
    const u = r ? await this.users.findOne({ where: { id: r.userId } }) : null;
    if (!r || !u)
      throw new BadRequestException(
        "Este link de redefinição não vale mais (já foi usado, expirou ou foi trocado por outro). Peça um novo.",
      );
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

  // ---------- Esqueci minha senha (perguntas sobre o gear) ----------
  /** Limite por IP, no banco (tabela rate_hits), somando as recuperações pelo gear e pelo e-mail. */
  private limitIp(ip: string) {
    return hitRateLimit(
      this.db,
      `recover-ip:${ip || "?"}`,
      RECOVERY_PER_IP_HOUR,
      3600e3,
      "Muitas tentativas de recuperação a partir deste endereço. Tente de novo daqui a uma hora.",
    );
  }

  /** Tentativas que não deram certo (erradas, ou abertas e não respondidas) dentro da janela. */
  private async failedTries(userId: string) {
    const since = new Date(Date.now() - RECOVERY_WINDOW_HOURS * 3600e3);
    return this.recoveries
      .createQueryBuilder("r")
      .where('r."userId" = :userId AND r."createdAt" > :since AND r."success" IS NOT TRUE', { userId, since })
      .orderBy('r."createdAt"', "ASC")
      .getMany();
  }

  private triesError(tries: PasswordRecovery[]) {
    const until = new Date(tries[0].createdAt.getTime() + RECOVERY_WINDOW_HOURS * 3600e3);
    const when = until.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    return new HttpException(
      `Esta conta chegou ao limite de ${RECOVERY_MAX_TRIES} tentativas de recuperação. Tente de novo depois de ${when} ou peça a um admin um link de redefinição.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  /** Abre uma tentativa: sorteia as perguntas a partir do gear.txt da conta. */
  async recoveryStart(name: string, ip: string) {
    if (!RECOVERY_ENABLED)
      throw new BadRequestException("A recuperação pelo gear está desativada neste servidor. Peça a um admin um link de redefinição.");
    await this.limitIp(ip);
    const u = name ? await this.users.findOne({ where: { key: userKey(String(name)) } }) : null;
    // Mesma mensagem para conta inexistente, bloqueada ou sem gear: a tela não confirma se a conta existe.
    if (!u || u.disabled) throw new BadRequestException(GEAR_UNAVAILABLE_MESSAGE);
    const tries = await this.failedTries(u.id);
    if (tries.length >= RECOVERY_MAX_TRIES) throw this.triesError(tries);
    const file = await this.db.getRepository(GearFile).findOne({ where: { userId: u.id } });
    const quiz = file ? recoveryQuizFromGear(file.content) : null;
    if (!quiz) throw new BadRequestException(GEAR_UNAVAILABLE_MESSAGE);
    const r = await this.recoveries.save(
      this.recoveries.create({
        userId: u.id,
        answers: quiz.answers,
        ip: ip ? String(ip).slice(0, 64) : null,
        expiresAt: new Date(Date.now() + RECOVERY_MINUTES * 60e3),
      }),
    );
    this.log.log(`Recuperação de senha pelo gear aberta para "${u.name}" (${ip || "?"}).`);
    return {
      id: r.id,
      name: u.name,
      gearAt: file!.uploadedAt?.getTime() || null,
      minutes: RECOVERY_MINUTES,
      triesLeft: RECOVERY_MAX_TRIES - tries.length - 1,
      questions: quiz.questions,
    };
  }

  /** Confere as respostas; se todas estiverem certas, devolve um token de redefinição (o mesmo do link do admin). */
  async recoveryAnswer(id: string, answers: unknown) {
    const r = /^[0-9a-f-]{36}$/i.test(String(id || "")) ? await this.recoveries.findOne({ where: { id: String(id) } }) : null;
    if (!r || r.answeredAt || r.expiresAt < new Date())
      throw new BadRequestException("Estas perguntas não valem mais (já foram respondidas ou o tempo acabou). Comece de novo.");
    const taken = await this.recoveries.update({ id: r.id, answeredAt: IsNull() }, { answeredAt: new Date() });
    if (!taken.affected) throw new BadRequestException("Estas perguntas já foram respondidas. Comece de novo.");
    const ok = checkRecoveryAnswers(r.answers, answers);
    await this.recoveries.update(r.id, { success: ok });
    const u = await this.users.findOne({ where: { id: r.userId } });
    if (!u || u.disabled) throw new BadRequestException("Esta conta está bloqueada. Fale com um admin.");
    if (!ok) {
      const left = RECOVERY_MAX_TRIES - (await this.failedTries(u.id)).length;
      this.log.warn(`Recuperação de senha pelo gear de "${u.name}" com resposta errada (${left} tentativa(s) restante(s)).`);
      throw new BadRequestException(
        left > 0
          ? `Alguma resposta não confere. Restam ${left} tentativa(s) nas próximas ${RECOVERY_WINDOW_HOURS} h, com perguntas novas.`
          : "Alguma resposta não confere e as tentativas acabaram por agora. Peça a um admin um link de redefinição.",
      );
    }
    const reset = await issueResetToken(this.db, u.id, null);
    this.log.log(`Recuperação de senha pelo gear de "${u.name}" confirmada.`);
    return { token: reset.token };
  }

  // ---------- E-mail da conta (opcional, com confirmação) ----------

  /** Dados da conta para a tela de configurações. */
  async account(actor: AuthUser) {
    const u = await this.users.findOneOrFail({ where: { id: actor.id } });
    const pendingValid = !!u.pendingEmail && !!u.emailTokenExpiresAt && u.emailTokenExpiresAt > new Date();
    return {
      name: u.name,
      email: u.email,
      pendingEmail: pendingValid ? u.pendingEmail : null,
      mailEnabled: mailEnabled(),
      passwordMin: PASSWORD_MIN,
    };
  }

  /**
   * Cadastra ou troca o e-mail: pede a senha atual e manda um link de confirmação para o e-mail novo.
   * O e-mail antigo (se houver) continua valendo até o novo ser confirmado.
   */
  async setEmail(actor: AuthUser, password: string, email: string) {
    if (!mailEnabled()) throw new BadRequestException("O envio de e-mail não está configurado neste servidor.");
    const u = await this.users.findOneOrFail({ where: { id: actor.id } });
    if (!checkPassword(password, u.salt, u.hash)) throw new BadRequestException("A senha atual não confere.");
    let clean: string;
    try {
      clean = normalizeEmail(email);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    if (clean === u.email) throw new BadRequestException("Esse já é o e-mail confirmado da conta.");
    if (await this.users.exist({ where: { email: clean, id: Not(u.id) } }))
      throw new BadRequestException("Esse e-mail já está em uso em outra conta.");
    await hitRateLimit(
      this.db,
      `confirm-mail:${u.id}`,
      CONFIRM_MAILS_PER_HOUR,
      3600e3,
      "Muitos e-mails de confirmação em pouco tempo. Tente de novo daqui a uma hora.",
    );

    const token = newToken();
    const expiresAt = new Date(Date.now() + RESET_HOURS * 3600e3);
    await this.users.update(u.id, { pendingEmail: clean, emailTokenHash: hashResetToken(token), emailTokenExpiresAt: expiresAt });
    const url = `${publicUrl()}/?confirm-email=${token}`;
    const sent = await sendMail(
      linkMail(clean, "Confirme seu e-mail no Planejador E7", {
        title: "Confirme seu e-mail",
        intro: [
          `Olá, ${u.name}!`,
          "Você cadastrou este e-mail na sua conta do Planejador E7. Confirme para poder usá-lo se um dia esquecer a senha.",
        ],
        label: "Confirmar e-mail",
        url,
        notes: [`O link vale ${RESET_HOURS} h.`, "Depois de confirmar, os links de redefinição de senha passam a chegar aqui."],
        outro: "Não foi você? Ignore esta mensagem: o e-mail não será ligado a nenhuma conta.",
      }),
    );
    if (!sent) throw new BadRequestException("Não foi possível enviar o e-mail de confirmação agora. Tente de novo mais tarde.");
    this.log.log(`"${u.name}" pediu para confirmar um e-mail novo.`);
    return { pendingEmail: clean, hours: RESET_HOURS };
  }

  /** Abre o link de confirmação: o e-mail pendente vira o e-mail da conta. */
  async confirmEmail(token: string) {
    const u = token
      ? await this.users.findOne({ where: { emailTokenHash: hashResetToken(token), emailTokenExpiresAt: MoreThan(new Date()) } })
      : null;
    if (!u || !u.pendingEmail) throw new BadRequestException("Este link de confirmação não vale mais (expirou ou foi trocado por outro).");
    try {
      await this.users.update(u.id, {
        email: u.pendingEmail,
        emailVerifiedAt: new Date(),
        pendingEmail: null,
        emailTokenHash: null,
        emailTokenExpiresAt: null,
      });
    } catch (e: any) {
      // Outra conta confirmou o mesmo e-mail entre o pedido e o clique (índice único).
      if (e?.code === UNIQUE_VIOLATION) throw new BadRequestException("Esse e-mail já foi confirmado em outra conta.");
      throw e;
    }
    this.log.log(`"${u.name}" confirmou o e-mail.`);
    return { name: u.name, email: u.pendingEmail };
  }

  /** Remove o e-mail da conta (e cancela uma confirmação pendente). Pede a senha atual. */
  async removeEmail(actor: AuthUser, password: string) {
    const u = await this.users.findOneOrFail({ where: { id: actor.id } });
    if (!checkPassword(password, u.salt, u.hash)) throw new BadRequestException("A senha atual não confere.");
    await this.users.update(u.id, {
      email: null,
      emailVerifiedAt: null,
      pendingEmail: null,
      emailTokenHash: null,
      emailTokenExpiresAt: null,
    });
    return { ok: true };
  }

  /**
   * Esqueci minha senha por e-mail: aceita o nome da conta ou o e-mail. Se houver conta ativa com e-mail
   * confirmado, manda o mesmo link de redefinição do admin. A resposta é sempre a mesma (EMAIL_SENT_MESSAGE).
   */
  async recoverByEmail(login: string, ip: string) {
    if (!mailEnabled())
      throw new BadRequestException(
        "A recuperação por e-mail não está disponível neste servidor. Use as perguntas sobre o gear ou peça um link a um admin.",
      );
    await this.limitIp(ip);
    const text = String(login || "").trim();
    let u: User | null = null;
    if (text.includes("@")) {
      try {
        u = await this.users.findOne({ where: { email: normalizeEmail(text) } });
      } catch {
        u = null; // formato inválido: segue como "não achou", sem revelar nada
      }
    } else if (text) {
      u = await this.users.findOne({ where: { key: userKey(text) } });
    }
    if (u && !u.disabled && u.email) {
      let allowed = true;
      try {
        await hitRateLimit(this.db, `recover-mail:${u.id}`, RECOVERY_MAILS_PER_HOUR, 3600e3, "");
      } catch {
        allowed = false; // limite da conta: não envia de novo, mas responde igual
      }
      if (allowed) {
        const reset = await issueResetToken(this.db, u.id, null);
        await sendMail(
          linkMail(u.email, "Redefinir a senha do Planejador E7", {
            title: "Redefinir sua senha",
            intro: [
              `Olá, ${u.name}!`,
              "Recebemos um pedido para trocar a senha da sua conta. Clique no botão abaixo, escolha a senha nova e você já entra no site.",
            ],
            label: "Escolher nova senha",
            url: `${publicUrl()}${reset.path}`,
            notes: [
              `O link vale ${RESET_HOURS} h e funciona uma vez só.`,
              "Ao trocar a senha, a conta sai dos outros aparelhos em que estava conectada.",
              `O seu login continua sendo o nome da conta: ${u.name}.`,
            ],
            outro: "Não pediu isso? Ignore esta mensagem: a sua senha atual continua valendo e ninguém consegue trocá-la sem este link.",
          }),
        );
        this.log.log(`Link de redefinição enviado por e-mail para "${u.name}".`);
      }
    }
    return { ok: true, message: EMAIL_SENT_MESSAGE };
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
      const rows = await this.db
        .getRepository(entity)
        .createQueryBuilder(alias)
        .select(`${alias}."userId"`, "userId")
        .addSelect("count(*)::int", "n")
        .where(`${alias}."userId" IN (:...ids)`, { ids })
        .groupBy(`${alias}."userId"`)
        .getRawMany();
      return new Map(rows.map((r: any) => [r.userId, r.n]));
    };
    const now = new Date();
    const [sessions, heroes, snaps, drafts, attacks, defenses, arena] = await Promise.all([
      ids.length
        ? this.sessions
            .createQueryBuilder("s")
            .select('s."userId"', "userId")
            .addSelect("count(*)::int", "n")
            .where('s."userId" IN (:...ids) AND s."expiresAt" > :now', { ids, now })
            .groupBy('s."userId"')
            .getRawMany()
            .then((r) => new Map(r.map((x: any) => [x.userId, x.n])))
        : new Map(),
      counts(UserHero),
      counts(HistorySnapshot),
      counts(RtaDraft),
      counts(GvgAttack),
      counts(GvgDefense),
      counts(ArenaDefense),
    ]);
    const files = ids.length
      ? await this.db
          .getRepository(GearFile)
          .find({ where: { userId: In(ids) }, select: { userId: true, fileName: true, uploadedAt: true } })
      : [];
    const fileOf = new Map(files.map((f) => [f.userId, f]));
    return users.map((u) => ({
      key: u.key,
      name: u.name,
      role: roleOf(u.key, u.role),
      disabled: u.disabled,
      createdAt: u.createdAt?.getTime() || null,
      lastLoginAt: u.lastLoginAt?.getTime() || null,
      sessions: sessions.get(u.id) || 0,
      heroes: heroes.get(u.id) || 0,
      snapshots: snaps.get(u.id) || 0,
      drafts: drafts.get(u.id) || 0,
      gvgAttacks: attacks.get(u.id) || 0,
      gvgDefenses: defenses.get(u.id) || 0,
      arenaDefenses: arena.get(u.id) || 0,
      gearFile: fileOf.get(u.id)?.fileName || null,
      gearAt: fileOf.get(u.id)?.uploadedAt?.getTime() || null,
    }));
  }

  private async activeAdmins(except?: string) {
    const all = await this.users.find({ where: { disabled: false } });
    return all.filter((u) => u.id !== except && roleOf(u.key, u.role) === "admin").length;
  }

  async updateUser(key: string, { role, disabled }: { role?: string; disabled?: boolean }, actor: AuthUser) {
    const u = await this.users.findOne({ where: { key } });
    if (!u) throw new NotFoundException("Conta não encontrada.");
    if (u.id === actor.id && (role === "user" || disabled === true))
      throw new BadRequestException("Você não pode tirar o seu próprio acesso de admin.");
    if (role != null && !ROLES.includes(role)) throw new BadRequestException("Perfil inválido.");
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
  async me(@CurrentUser() u: AuthUser | null): Promise<AuthMe> {
    return {
      user: u ? { name: u.name, role: u.role } : null,
      hasUsers: await this.auth.hasUsers(),
      mailEnabled: mailEnabled(),
      passwordMin: PASSWORD_MIN,
    };
  }

  @Public()
  @Post("register")
  async register(@Body() body: CredentialsDto, @Res({ passthrough: true }) res: Response): Promise<AuthResult> {
    const { token, user } = await this.auth.register(body?.name, body?.password);
    setSessionCookie(res, token);
    return { user: { name: user.name, role: user.role } };
  }

  @Public()
  @Post("login")
  async login(@Body() body: CredentialsDto, @Res({ passthrough: true }) res: Response): Promise<AuthResult> {
    const { token, user } = await this.auth.login(body?.name, body?.password);
    setSessionCookie(res, token);
    return { user: { name: user.name, role: user.role } };
  }

  /** Confere um link de redefinição antes de mostrar o formulário. */
  @Public()
  @Post("reset/check")
  checkReset(@Body() body: TokenDto) {
    return this.auth.checkReset(String(body?.token || ""));
  }

  @Public()
  @Post("reset")
  async reset(@Body() body: ResetPasswordDto, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.resetPassword(String(body?.token || ""), body?.password);
    setSessionCookie(res, token);
    return { user: { name: user.name, role: user.role } };
  }

  /** Esqueci minha senha: perguntas sobre o gear equipado nos heróis da conta. */
  @Public()
  @Post("recover/start")
  recoverStart(@Body() body: RecoverStartDto, @Req() req: AppRequest) {
    return this.auth.recoveryStart(String(body?.name || ""), req.ip || "");
  }

  @Public()
  @Post("recover/answer")
  recoverAnswer(@Body() body: RecoverAnswerDto) {
    return this.auth.recoveryAnswer(String(body?.id || ""), body?.answers);
  }

  /** Esqueci minha senha por e-mail (nome da conta ou e-mail). */
  @Public()
  @Post("recover/email")
  recoverEmail(@Body() body: RecoverEmailDto, @Req() req: AppRequest) {
    return this.auth.recoverByEmail(String(body?.login || ""), req.ip || "");
  }

  @Get("account")
  account(@CurrentUser() u: AuthUser): Promise<AccountInfo> {
    return this.auth.account(u);
  }

  /** Cadastrar/trocar e-mail (manda link de confirmação). */
  @Post("email")
  setEmail(@Body() body: SetEmailDto, @CurrentUser() u: AuthUser) {
    return this.auth.setEmail(u, String(body?.password || ""), String(body?.email || ""));
  }

  @Post("email/remove")
  removeEmail(@Body() body: PasswordDto, @CurrentUser() u: AuthUser) {
    return this.auth.removeEmail(u, String(body?.password || ""));
  }

  /** Link de confirmação aberto (?confirm-email=). Público: a pessoa pode abrir em outro aparelho. */
  @Public()
  @Post("email/confirm")
  confirmEmail(@Body() body: TokenDto) {
    return this.auth.confirmEmail(String(body?.token || ""));
  }

  @Post("password")
  changePassword(@Body() body: ChangePasswordDto, @CurrentUser() u: AuthUser) {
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
