import { MigrationInterface, QueryRunner } from "typeorm";

/** Fase 3: builds compartilhadas por link (cópia congelada, leitura pública). */
export class SharedBuilds1797320000000 implements MigrationInterface {
  name = "SharedBuilds1797320000000";

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "shared_builds" (
      "id" character varying(32) NOT NULL,
      "userId" uuid NOT NULL,
      "payload" jsonb NOT NULL,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "views" integer NOT NULL DEFAULT 0,
      CONSTRAINT "PK_shared_builds_id" PRIMARY KEY ("id")
    )`);
    await q.query(`CREATE INDEX "IDX_shared_builds_userId" ON "shared_builds" ("userId")`);
    await q.query(
      `ALTER TABLE "shared_builds" ADD CONSTRAINT "FK_shared_builds_userId" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "shared_builds"`);
  }
}
