import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Antes do schema novo: a versão anterior (Express) guardava tudo na tabela app_files e os eventos em
 * usage_events (colunas user_key/created_at). Os eventos antigos são renomeados para legacy_usage_events;
 * app_files fica como está para o "npm run legacy:import" levar os dados para as tabelas novas.
 */
export class Legacy1797273000000 implements MigrationInterface {
  name = "Legacy1797273000000";

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    const old = await q.query(
      `SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'usage_events' AND column_name = 'user_key'`,
    );
    if (old.length) {
      await q.query(`ALTER TABLE "usage_events" RENAME TO "legacy_usage_events"`);
      await q.query(`DROP INDEX IF EXISTS "usage_events_kind_hero"`);
      await q.query(`DROP INDEX IF EXISTS "usage_events_created"`);
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    const old = await q.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'legacy_usage_events'`,
    );
    if (old.length) await q.query(`ALTER TABLE "legacy_usage_events" RENAME TO "usage_events"`);
  }
}
