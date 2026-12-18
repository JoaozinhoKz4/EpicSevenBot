import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Fase 1 do roadmap:
 * - e-mail opcional na conta, com confirmação por link (colunas em "users");
 * - limite de tentativas no banco ("rate_hits"), para valer mesmo depois de reiniciar o backend.
 */
export class AccountEmail1797310000000 implements MigrationInterface {
  name = "AccountEmail1797310000000";

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "users"
      ADD "email" character varying(254),
      ADD "emailVerifiedAt" TIMESTAMP WITH TIME ZONE,
      ADD "pendingEmail" character varying(254),
      ADD "emailTokenHash" character varying(64),
      ADD "emailTokenExpiresAt" TIMESTAMP WITH TIME ZONE`);
    // Um e-mail confirmado pertence a uma conta só; contas sem e-mail não entram no índice.
    await q.query(`CREATE UNIQUE INDEX "IDX_users_email" ON "users" ("email") WHERE "email" IS NOT NULL`);
    await q.query(`CREATE UNIQUE INDEX "IDX_users_emailTokenHash" ON "users" ("emailTokenHash") WHERE "emailTokenHash" IS NOT NULL`);

    await q.query(`CREATE TABLE "rate_hits" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "bucket" character varying(120) NOT NULL,
      "at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_rate_hits_id" PRIMARY KEY ("id")
    )`);
    await q.query(`CREATE INDEX "IDX_rate_hits_bucket_at" ON "rate_hits" ("bucket", "at")`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "rate_hits"`);
    await q.query(`DROP INDEX "IDX_users_emailTokenHash"`);
    await q.query(`DROP INDEX "IDX_users_email"`);
    await q.query(`ALTER TABLE "users" DROP COLUMN "emailTokenExpiresAt", DROP COLUMN "emailTokenHash",
      DROP COLUMN "pendingEmail", DROP COLUMN "emailVerifiedAt", DROP COLUMN "email"`);
  }
}
