import { MigrationInterface, QueryRunner } from "typeorm";

/** Links de redefinição de senha (uso único, com validade). */
export class PasswordResets1797290000000 implements MigrationInterface {
  name = "PasswordResets1797290000000";

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "password_resets" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "userId" uuid NOT NULL,
      "tokenHash" character varying(64) NOT NULL,
      "createdBy" uuid,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
      "usedAt" TIMESTAMP WITH TIME ZONE,
      CONSTRAINT "PK_password_resets_id" PRIMARY KEY ("id")
    )`);
    await q.query(`CREATE INDEX "IDX_password_resets_userId" ON "password_resets" ("userId")`);
    await q.query(`CREATE UNIQUE INDEX "IDX_password_resets_tokenHash" ON "password_resets" ("tokenHash")`);
    await q.query(
      `ALTER TABLE "password_resets" ADD CONSTRAINT "FK_password_resets_userId" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "password_resets"`);
  }
}
