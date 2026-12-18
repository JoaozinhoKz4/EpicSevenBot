// Limite de tentativas por "balde" (ex.: por IP), guardado no banco na tabela rate_hits.
// Antes ficava num Map em memória: zerava ao reiniciar o backend e não valia com mais de uma instância.
import { HttpException, HttpStatus } from "@nestjs/common";
import { DataSource, LessThan, MoreThan } from "typeorm";
import { RateHit } from "../database/entities.js";

/**
 * Registra uma tentativa no balde e lança 429 se já houver `max` tentativas dentro de `windowMs`.
 * A tentativa recusada não é gravada, para o bloqueio não se estender sozinho.
 */
export async function hitRateLimit(db: DataSource, bucket: string, max: number, windowMs: number, message: string) {
  const repo = db.getRepository(RateHit);
  const key = bucket.slice(0, 120);
  const recent = await repo.count({ where: { bucket: key, at: MoreThan(new Date(Date.now() - windowMs)) } });
  if (recent >= max) throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
  await repo.insert({ bucket: key });
}

/** Apaga tentativas antigas (chamado na subida do backend). */
export async function pruneRateHits(db: DataSource, olderThanMs = 7 * 864e5) {
  await db.getRepository(RateHit).delete({ at: LessThan(new Date(Date.now() - olderThanMs)) });
}
