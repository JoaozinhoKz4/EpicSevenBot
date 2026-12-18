import { MigrationInterface, QueryRunner } from "typeorm";

export class Init1797273126360 implements MigrationInterface {
  name = "Init1797273126360";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "key" character varying(40) NOT NULL, "name" character varying(40) NOT NULL, "salt" character varying(32) NOT NULL, "hash" character varying(128) NOT NULL, "role" character varying(10) NOT NULL DEFAULT 'user', "disabled" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lastLoginAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_93f18065a2dd9f6b26c138b37c" ON "users" ("key") `);
    await queryRunner.query(
      `CREATE TABLE "sessions" ("token" character varying(64) NOT NULL, "userId" uuid NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_e9f62f5dcb8a54b84234c9e7a06" PRIMARY KEY ("token"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_57de40bc620f456c7311aa3a1e" ON "sessions" ("userId") `);
    await queryRunner.query(
      `CREATE TABLE "gear_files" ("userId" uuid NOT NULL, "fileName" character varying(200) NOT NULL, "content" bytea NOT NULL, "uploadedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b0902ae4829f890c81dec0eac0e" PRIMARY KEY ("userId"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_heroes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "code" character varying(20) NOT NULL, "name" character varying(80) NOT NULL, "pieces" integer NOT NULL DEFAULT '0', "built" boolean NOT NULL DEFAULT false, "manual" boolean NOT NULL DEFAULT false, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7f993cc923732a97642bb1400d2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_d04e3eb7d6a6e5ca5d7e167b50" ON "user_heroes" ("userId") `);
    await queryRunner.query(`CREATE INDEX "IDX_6c9a7e625f21c47ccda829547e" ON "user_heroes" ("code") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_c73b526cb3c58b2f93434ef1e3" ON "user_heroes" ("userId", "code") `);
    await queryRunner.query(
      `CREATE TABLE "hero_extras" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "heroCode" character varying(20) NOT NULL, "data" jsonb NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a2b924784dd74c8ee1efcce4b1b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_48916487fc666e02c7db7ec556" ON "hero_extras" ("userId") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_02bb084f5cd218632f84b7c764" ON "hero_extras" ("userId", "heroCode") `);
    await queryRunner.query(
      `CREATE TABLE "manual_heroes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "heroCode" character varying(20) NOT NULL, "data" jsonb NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_9d3b30450767256c1a9bafd3fb0" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_6835d49f734c3a72b43b6cdfe6" ON "manual_heroes" ("userId") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_205ab74ea19eee59ac849a5520" ON "manual_heroes" ("userId", "heroCode") `);
    await queryRunner.query(
      `CREATE TABLE "item_fixes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "itemId" character varying(40) NOT NULL, "data" jsonb NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3acb6978ccb3e101491f74dacde" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_dff21a6186cdda314a5ab6e222" ON "item_fixes" ("userId") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_e8d60d5f265e4dcd231988c417" ON "item_fixes" ("userId", "itemId") `);
    await queryRunner.query(
      `CREATE TABLE "history_snapshots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "snapId" character varying(80) NOT NULL, "date" TIMESTAMP WITH TIME ZONE NOT NULL, "entry" jsonb NOT NULL, "snapshot" json NOT NULL, "raw" bytea, CONSTRAINT "PK_61cebb3a98941aa649bd2757276" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_e3740729558f39c8feba86f2bd" ON "history_snapshots" ("userId") `);
    await queryRunner.query(`CREATE INDEX "IDX_42e8066f9f341e722936a0d52e" ON "history_snapshots" ("date") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_4f12229c0e956b90f5b44aec11" ON "history_snapshots" ("userId", "snapId") `);
    await queryRunner.query(
      `CREATE TABLE "rta_drafts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "key" character varying(16) NOT NULL, "season" character varying(40), "first" character varying(4) NOT NULL, "prebans" jsonb NOT NULL, "picks" jsonb NOT NULL, "postban" jsonb NOT NULL, "myFinal" jsonb NOT NULL, "oppFinal" jsonb NOT NULL, "winProb" real, "result" character varying(8), "note" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_73b88afee4b6cf268ba84213e04" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_3eb7d66fe701c787596990d9ea" ON "rta_drafts" ("userId") `);
    await queryRunner.query(`CREATE INDEX "IDX_528aca2d7db121da06f832a565" ON "rta_drafts" ("createdAt") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_e893286abca0f21b1d139ed369" ON "rta_drafts" ("userId", "key") `);
    await queryRunner.query(
      `CREATE TABLE "gvg_attacks" ("id" character varying(40) NOT NULL, "userId" uuid NOT NULL, "defenseId" character varying(80) NOT NULL, "attackKey" character varying(80) NOT NULL, "heroes" jsonb, "artifacts" jsonb, "result" character varying(8), "text" text NOT NULL DEFAULT '', "at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_57b4e61a544f7f1ef983e1a0966" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_d0774bf82512d26977d53be3fe" ON "gvg_attacks" ("userId") `);
    await queryRunner.query(`CREATE INDEX "IDX_5a9256cfed2ee29d5c0305a11c" ON "gvg_attacks" ("defenseId") `);
    await queryRunner.query(`CREATE INDEX "IDX_61c1dbb42a4b85c9052a78cd5f" ON "gvg_attacks" ("at") `);
    await queryRunner.query(
      `CREATE TABLE "gvg_defenses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "heroes" jsonb NOT NULL, "attackers" jsonb, "artifacts" jsonb, "result" character varying(8) NOT NULL, "text" text NOT NULL DEFAULT '', "at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_1f12d59305d4e44eb546fa0f782" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_c9d3096a88066780df4067495c" ON "gvg_defenses" ("userId") `);
    await queryRunner.query(`CREATE INDEX "IDX_734717f4aa824f0ecbd0387ac5" ON "gvg_defenses" ("at") `);
    await queryRunner.query(
      `CREATE TABLE "arena_defenses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "defId" character varying(120) NOT NULL, "heroes" jsonb NOT NULL, "label" character varying(60), "at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_9a2a0242bab048f41d1e99643dd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_da783cf7a0abeb76735e060379" ON "arena_defenses" ("userId") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_78b6436c1f9a87bb10209f021f" ON "arena_defenses" ("userId", "defId") `);
    await queryRunner.query(
      `CREATE TABLE "arena_records" ("id" character varying(40) NOT NULL, "userId" uuid NOT NULL, "defId" character varying(120) NOT NULL, "data" jsonb NOT NULL, "at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_3a504374414c85c26f10c494ee1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_810a8a01f2e9f0590d2beae085" ON "arena_records" ("userId") `);
    await queryRunner.query(`CREATE INDEX "IDX_68aa7719e3b29d6c70f8ea30d3" ON "arena_records" ("defId") `);
    await queryRunner.query(
      `CREATE TABLE "usage_events" ("id" BIGSERIAL NOT NULL, "userId" uuid, "kind" character varying(12) NOT NULL, "hero" character varying(20) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c9f17d50873fab2c46615f542bc" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_a2ce1943b88adcacb77be3d4d1" ON "usage_events" ("userId") `);
    await queryRunner.query(`CREATE INDEX "IDX_9e71ec9729ea9b7951132bfb8e" ON "usage_events" ("createdAt") `);
    await queryRunner.query(`CREATE INDEX "IDX_1b0b5983ca55290b90d851eb47" ON "usage_events" ("kind", "hero") `);
    await queryRunner.query(
      `ALTER TABLE "sessions" ADD CONSTRAINT "FK_57de40bc620f456c7311aa3a1e6" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "gear_files" ADD CONSTRAINT "FK_b0902ae4829f890c81dec0eac0e" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_heroes" ADD CONSTRAINT "FK_d04e3eb7d6a6e5ca5d7e167b50c" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "hero_extras" ADD CONSTRAINT "FK_48916487fc666e02c7db7ec556e" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "manual_heroes" ADD CONSTRAINT "FK_6835d49f734c3a72b43b6cdfe6a" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "item_fixes" ADD CONSTRAINT "FK_dff21a6186cdda314a5ab6e2221" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "history_snapshots" ADD CONSTRAINT "FK_e3740729558f39c8feba86f2bdf" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "rta_drafts" ADD CONSTRAINT "FK_3eb7d66fe701c787596990d9ea0" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "gvg_attacks" ADD CONSTRAINT "FK_d0774bf82512d26977d53be3fe1" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "gvg_defenses" ADD CONSTRAINT "FK_c9d3096a88066780df4067495c8" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arena_defenses" ADD CONSTRAINT "FK_da783cf7a0abeb76735e060379b" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arena_records" ADD CONSTRAINT "FK_810a8a01f2e9f0590d2beae0859" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "usage_events" ADD CONSTRAINT "FK_a2ce1943b88adcacb77be3d4d16" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "usage_events" DROP CONSTRAINT "FK_a2ce1943b88adcacb77be3d4d16"`);
    await queryRunner.query(`ALTER TABLE "arena_records" DROP CONSTRAINT "FK_810a8a01f2e9f0590d2beae0859"`);
    await queryRunner.query(`ALTER TABLE "arena_defenses" DROP CONSTRAINT "FK_da783cf7a0abeb76735e060379b"`);
    await queryRunner.query(`ALTER TABLE "gvg_defenses" DROP CONSTRAINT "FK_c9d3096a88066780df4067495c8"`);
    await queryRunner.query(`ALTER TABLE "gvg_attacks" DROP CONSTRAINT "FK_d0774bf82512d26977d53be3fe1"`);
    await queryRunner.query(`ALTER TABLE "rta_drafts" DROP CONSTRAINT "FK_3eb7d66fe701c787596990d9ea0"`);
    await queryRunner.query(`ALTER TABLE "history_snapshots" DROP CONSTRAINT "FK_e3740729558f39c8feba86f2bdf"`);
    await queryRunner.query(`ALTER TABLE "item_fixes" DROP CONSTRAINT "FK_dff21a6186cdda314a5ab6e2221"`);
    await queryRunner.query(`ALTER TABLE "manual_heroes" DROP CONSTRAINT "FK_6835d49f734c3a72b43b6cdfe6a"`);
    await queryRunner.query(`ALTER TABLE "hero_extras" DROP CONSTRAINT "FK_48916487fc666e02c7db7ec556e"`);
    await queryRunner.query(`ALTER TABLE "user_heroes" DROP CONSTRAINT "FK_d04e3eb7d6a6e5ca5d7e167b50c"`);
    await queryRunner.query(`ALTER TABLE "gear_files" DROP CONSTRAINT "FK_b0902ae4829f890c81dec0eac0e"`);
    await queryRunner.query(`ALTER TABLE "sessions" DROP CONSTRAINT "FK_57de40bc620f456c7311aa3a1e6"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1b0b5983ca55290b90d851eb47"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9e71ec9729ea9b7951132bfb8e"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a2ce1943b88adcacb77be3d4d1"`);
    await queryRunner.query(`DROP TABLE "usage_events"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_68aa7719e3b29d6c70f8ea30d3"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_810a8a01f2e9f0590d2beae085"`);
    await queryRunner.query(`DROP TABLE "arena_records"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_78b6436c1f9a87bb10209f021f"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_da783cf7a0abeb76735e060379"`);
    await queryRunner.query(`DROP TABLE "arena_defenses"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_734717f4aa824f0ecbd0387ac5"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c9d3096a88066780df4067495c"`);
    await queryRunner.query(`DROP TABLE "gvg_defenses"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_61c1dbb42a4b85c9052a78cd5f"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5a9256cfed2ee29d5c0305a11c"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d0774bf82512d26977d53be3fe"`);
    await queryRunner.query(`DROP TABLE "gvg_attacks"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e893286abca0f21b1d139ed369"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_528aca2d7db121da06f832a565"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3eb7d66fe701c787596990d9ea"`);
    await queryRunner.query(`DROP TABLE "rta_drafts"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_4f12229c0e956b90f5b44aec11"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_42e8066f9f341e722936a0d52e"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e3740729558f39c8feba86f2bd"`);
    await queryRunner.query(`DROP TABLE "history_snapshots"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e8d60d5f265e4dcd231988c417"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dff21a6186cdda314a5ab6e222"`);
    await queryRunner.query(`DROP TABLE "item_fixes"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_205ab74ea19eee59ac849a5520"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6835d49f734c3a72b43b6cdfe6"`);
    await queryRunner.query(`DROP TABLE "manual_heroes"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_02bb084f5cd218632f84b7c764"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_48916487fc666e02c7db7ec556"`);
    await queryRunner.query(`DROP TABLE "hero_extras"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c73b526cb3c58b2f93434ef1e3"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6c9a7e625f21c47ccda829547e"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d04e3eb7d6a6e5ca5d7e167b50"`);
    await queryRunner.query(`DROP TABLE "user_heroes"`);
    await queryRunner.query(`DROP TABLE "gear_files"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_57de40bc620f456c7311aa3a1e"`);
    await queryRunner.query(`DROP TABLE "sessions"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_93f18065a2dd9f6b26c138b37c"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
