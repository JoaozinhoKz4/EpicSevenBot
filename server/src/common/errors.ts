// Respostas de erro no formato que o frontend espera: { error: "mensagem" }.
import { ArgumentsHost, BadRequestException, Catch, ExceptionFilter, HttpException, Logger } from "@nestjs/common";
import type { Response } from "express";

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger("Erro");
  catch(err: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (res.headersSent) return;
    if (err instanceof HttpException) {
      const body = err.getResponse() as any;
      if (typeof body === "string") return res.status(err.getStatus()).json({ error: body });
      // BadRequestException("x") vira { message: "x", error: "Bad Request" }; ApiError já vem com { error: "x", ... }.
      const { message, statusCode: _s, error, ...extra } = body || {};
      const msg = message ?? error ?? err.message;
      return res.status(err.getStatus()).json({ ...extra, error: Array.isArray(msg) ? msg.join(" ") : msg });
    }
    this.log.error(err instanceof Error ? err.stack || err.message : String(err));
    res.status(500).json({ error: err instanceof Error ? err.message : "Erro interno." });
  }
}

/** Roda uma regra do bot e transforma o erro dela (mensagem em português) em 400. */
export function rule<T>(fn: () => T, prefix = ""): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof HttpException) throw e;
    throw new BadRequestException(`${prefix}${(e as Error).message}`);
  }
}

/** Erro 4xx com campos extras na resposta (ex.: status do RTA). */
export class ApiError extends HttpException {
  constructor(status: number, error: string, extra: Record<string, unknown> = {}) {
    super({ error, ...extra }, status);
  }
}
