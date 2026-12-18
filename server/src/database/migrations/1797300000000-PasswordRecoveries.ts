import { MigrationInterface, QueryRunner } from "typeorm";

/** Tentativas de "esqueci minha senha" respondendo perguntas sobre o gear da conta. */
export class PasswordRecoveries1797300000000 implements MigrationInterface {
  name = "PasswordRecoveries1797300000000";

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "password_recoveries" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "userId" uuid NOT NULL,
      "answers" jsonb NOT NULL,
      "ip" character varying(64),
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
      "answeredAt" TIMESTAMP WITH TIME ZONE,
      "success" boolean,
      CONSTRAINT "PK_password_recoveries_id" PRIMARY KEY ("id")
    )`);
    await q.query(`CREATE INDEX "IDX_password_recoveries_userId" ON "password_recoveries" ("userId")`);
    await q.query(`CREATE INDEX "IDX_password_recoveries_createdAt" ON "password_recoveries" ("createdAt")`);
    await q.query(
      `ALTER TABLE "password_recoveries" ADD CONSTRAINT "FK_password_recoveries_userId" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "password_recoveries"`);
  }
}
