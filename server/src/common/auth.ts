// Sessão, guarda de acesso e contexto da conta em cada requisição.
import {
  CallHandler,
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  NestInterceptor,
  NestMiddleware,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { InjectDataSource } from "@nestjs/typeorm";
import type { NextFunction, Request, Response } from "express";
import { catchError, from, mergeMap, type Observable } from "rxjs";
import { DataSource } from "typeorm";
import { SESSION_DAYS } from "../domain/accounts.js";
import { runWithUserData } from "../domain/context.js";
import { Session } from "../database/entities.js";
import { type AuthUser, type UserState, UserStateService } from "./user-state.service.js";

export const COOKIE = "e7sid";

/** Rota aberta (sem login). */
export const Public = () => SetMetadata("public", true);
/** Rota só de admin. */
export const AdminOnly = () => SetMetadata("admin", true);

export interface AppRequest extends Request {
  user?: AuthUser | null;
  userState?: UserState | null;
}

/** Conta logada (ou null em rota pública). */
export const CurrentUser = createParamDecorator(
  (_d: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AppRequest>().user ?? null,
);
/** Estado da conta logada (bônus, gear, histórico...). */
export const State = createParamDecorator((_d: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AppRequest>().userState);

export function readCookie(req: Request, name: string): string | null {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

const secure = () => (process.env.COOKIE_SECURE === "true" ? "; Secure" : "");
export const setSessionCookie = (res: Response, token: string) =>
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure()}`);
export const clearSessionCookie = (res: Response) =>
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure()}`);

/** O perfil vem só do banco: admin é quem outro admin promoveu na aba Admin (nada de variável de ambiente). */
export const roleOf = (_key: string, role: string): "user" | "admin" => (role === "admin" ? "admin" : "user");

/** Lê a sessão do cookie e, se houver conta, roda o resto da requisição com os dados dela. */
@Injectable()
export class UserContextMiddleware implements NestMiddleware {
  private readonly log = new Logger("Auth");
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly states: UserStateService,
  ) {}

  async use(req: AppRequest, _res: Response, next: NextFunction) {
    req.user = null;
    req.userState = null;
    try {
      const token = readCookie(req, COOKIE);
      if (token) {
        const s = await this.db.getRepository(Session).findOne({ where: { token }, relations: { user: true } });
        if (s && s.expiresAt.getTime() > Date.now() && s.user && !s.user.disabled) {
          req.user = { id: s.user.id, key: s.user.key, name: s.user.name, role: roleOf(s.user.key, s.user.role), token };
        }
      }
      const url = String(req.originalUrl || req.url).split("?")[0];
      if (req.user && url.startsWith("/api/") && !isAsset(url)) {
        req.userState = await this.states.get(req.user);
        return runWithUserData(req.userState.data, () => next());
      }
    } catch (e) {
      this.log.error(`Falha ao carregar a conta: ${(e as Error).message}`);
      return next(e);
    }
    next();
  }
}

// Ícones e animações não dependem da conta: não carregam o estado dela.
const isAsset = (p: string) => /^\/api\/(icon|artifact-icon|element-icon|spine)\//.test(p);

/** Exige login (menos nas rotas @Public) e perfil admin nas rotas @AdminOnly. */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>("public", targets)) return true;
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    if (!req.user) throw new UnauthorizedException("Entre na sua conta.");
    if (this.reflector.getAllAndOverride<boolean>("admin", targets) && req.user.role !== "admin") {
      throw new ForbiddenException("Só administradores podem ver isso.");
    }
    return true;
  }
}

/** Antes de responder, espera as gravações da conta chegarem ao banco. Se falharem, recarrega a conta. */
@Injectable()
export class FlushInterceptor implements NestInterceptor {
  private readonly log = new Logger("Flush");
  constructor(private readonly states: UserStateService) {}
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const flush = async () => {
      const s = req.userState;
      if (!s) return;
      try {
        await s.flush();
      } catch (e) {
        this.log.error(`Gravação falhou para ${s.user.key}: ${(e as Error).message}`);
        this.states.forget(s.user.id);
        throw e;
      }
    };
    return next.handle().pipe(
      mergeMap((value) => from(flush().then(() => value))),
      catchError((err) =>
        from(
          flush()
            .catch(() => {})
            .then(() => Promise.reject(err)),
        ),
      ),
    );
  }
}
