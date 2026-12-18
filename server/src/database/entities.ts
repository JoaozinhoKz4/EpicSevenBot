// Entidades do banco (TypeORM). Tudo que é da conta tem userId e some junto com a conta (ON DELETE CASCADE).
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import type { Relation } from "typeorm";

export type Role = "user" | "admin";

@Entity("users")
export class User {
  @PrimaryGeneratedColumn("uuid") id: string;
  /** Nome normalizado (minúsculas, sem acento): é o login. */
  @Index({ unique: true }) @Column({ type: "varchar", length: 40 }) key: string;
  @Column({ type: "varchar", length: 40 }) name: string;
  @Column({ type: "varchar", length: 32 }) salt: string;
  @Column({ type: "varchar", length: 128 }) hash: string;
  @Column({ type: "varchar", length: 10, default: "user" }) role: Role;
  @Column({ type: "boolean", default: false }) disabled: boolean;
  @CreateDateColumn({ type: "timestamptz" }) createdAt: Date;
  @Column({ type: "timestamptz", nullable: true }) lastLoginAt: Date | null;
  /**
   * E-mail confirmado (opcional), usado para mandar o link de "esqueci minha senha". Fica em minúsculas
   * e é único entre as contas (índice parcial na migration AccountEmail).
   */
  @Column({ type: "varchar", length: 254, nullable: true }) email: string | null;
  @Column({ type: "timestamptz", nullable: true }) emailVerifiedAt: Date | null;
  /** E-mail novo esperando confirmação: só vira `email` quando a pessoa abre o link enviado para ele. */
  @Column({ type: "varchar", length: 254, nullable: true }) pendingEmail: string | null;
  /** sha256 do token do link de confirmação (o token em si só vai no e-mail). */
  @Column({ type: "varchar", length: 64, nullable: true }) emailTokenHash: string | null;
  @Column({ type: "timestamptz", nullable: true }) emailTokenExpiresAt: Date | null;
}

@Entity("sessions")
export class Session {
  @PrimaryColumn({ type: "varchar", length: 64 }) token: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @CreateDateColumn({ type: "timestamptz" }) createdAt: Date;
  @Column({ type: "timestamptz" }) expiresAt: Date;
}

/**
 * Link de redefinição de senha: de uso único, com validade. Só o hash (sha256) do token fica no banco;
 * o token aparece uma vez para quem gerou o link (admin na aba Admin ou o comando password:reset-link).
 */
@Entity("password_resets")
export class PasswordReset {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Index({ unique: true }) @Column({ type: "varchar", length: 64 }) tokenHash: string;
  /** Quem gerou (conta admin) ou null se veio do comando no servidor. */
  @Column({ type: "uuid", nullable: true }) createdBy: string | null;
  @CreateDateColumn({ type: "timestamptz" }) createdAt: Date;
  @Column({ type: "timestamptz" }) expiresAt: Date;
  @Column({ type: "timestamptz", nullable: true }) usedAt: Date | null;
}

/**
 * "Esqueci minha senha" pelo gear: cada tentativa guarda as respostas certas das perguntas (índice da
 * alternativa) e o resultado. As tentativas das últimas horas contam para o limite por conta.
 */
@Entity("password_recoveries")
export class PasswordRecovery {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Column({ type: "jsonb" }) answers: number[];
  @Column({ type: "varchar", length: 64, nullable: true }) ip: string | null;
  @Index() @CreateDateColumn({ type: "timestamptz" }) createdAt: Date;
  @Column({ type: "timestamptz" }) expiresAt: Date;
  @Column({ type: "timestamptz", nullable: true }) answeredAt: Date | null;
  @Column({ type: "boolean", nullable: true }) success: boolean | null;
}

/**
 * Limite de tentativas guardado no banco (antes ficava em memória e zerava ao reiniciar o backend).
 * Cada linha é uma tentativa num "balde" (ex.: "recover-ip:1.2.3.4"); as antigas são apagadas na subida.
 */
@Entity("rate_hits")
@Index(["bucket", "at"])
export class RateHit {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Column({ type: "varchar", length: 120 }) bucket: string;
  @CreateDateColumn({ type: "timestamptz" }) at: Date;
}

/**
 * Build compartilhada por link (Fase 3): uma cópia congelada da build (herói, peças, status, dano), aberta por
 * qualquer pessoa com o link, sem login. O id é aleatório e longo; apagar a conta apaga os links dela.
 */
@Entity("shared_builds")
export class SharedBuild {
  @PrimaryColumn({ type: "varchar", length: 32 }) id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Column({ type: "jsonb" }) payload: any;
  @CreateDateColumn({ type: "timestamptz" }) createdAt: Date;
  @Column({ type: "integer", default: 0 }) views: number;
}

/** gear.txt atual da conta (o export do Fribbels, como foi enviado). */
@Entity("gear_files")
export class GearFile {
  @PrimaryColumn({ type: "uuid" }) userId: string;
  @OneToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Column({ type: "varchar", length: 200 }) fileName: string;
  @Column({ type: "bytea" }) content: Buffer;
  @UpdateDateColumn({ type: "timestamptz" }) uploadedAt: Date;
}

/** Heróis da conta, refeitos a cada gear novo (gear.txt + gear manual). */
@Entity("user_heroes")
@Index(["userId", "code"], { unique: true })
export class UserHero {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Index() @Column({ type: "varchar", length: 20 }) code: string;
  @Column({ type: "varchar", length: 80 }) name: string;
  /** Peças equipadas agora. */
  @Column({ type: "int", default: 0 }) pieces: number;
  /** 4 ou mais peças. */
  @Column({ type: "boolean", default: false }) built: boolean;
  /** Veio do gear manual. */
  @Column({ type: "boolean", default: false }) manual: boolean;
  @UpdateDateColumn({ type: "timestamptz" }) updatedAt: Date;
}

/** Artefato, imprint, EE, estrelas e bônus manuais de um herói da conta. */
@Entity("hero_extras")
@Index(["userId", "heroCode"], { unique: true })
export class HeroExtras {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Column({ type: "varchar", length: 20 }) heroCode: string;
  @Column({ type: "jsonb" }) data: Record<string, unknown>;
  @UpdateDateColumn({ type: "timestamptz" }) updatedAt: Date;
}

/** Herói do gear manual (que o gear.txt ainda não traz) e as peças dele. */
@Entity("manual_heroes")
@Index(["userId", "heroCode"], { unique: true })
export class ManualHero {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Column({ type: "varchar", length: 20 }) heroCode: string;
  @Column({ type: "jsonb" }) data: Record<string, unknown>;
  @UpdateDateColumn({ type: "timestamptz" }) updatedAt: Date;
}

/** Ajuste de uma peça que o gear.txt trouxe errada (pelo id da peça no jogo). */
@Entity("item_fixes")
@Index(["userId", "itemId"], { unique: true })
export class ItemFix {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Column({ type: "varchar", length: 40 }) itemId: string;
  @Column({ type: "jsonb" }) data: Record<string, unknown>;
  @UpdateDateColumn({ type: "timestamptz" }) updatedAt: Date;
}

/** Foto do gear num momento (histórico de builds). */
@Entity("history_snapshots")
@Index(["userId", "snapId"], { unique: true })
export class HistorySnapshot {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Column({ type: "varchar", length: 80 }) snapId: string;
  @Index() @Column({ type: "timestamptz" }) date: Date;
  /** Dados da lista (arquivo, hash, contagens...), no formato que o frontend usa. */
  @Column({ type: "jsonb" }) entry: Record<string, unknown>;
  /** Builds de cada herói e dono de cada item (json preserva a ordem das chaves). */
  @Column({ type: "json" }) snapshot: Record<string, unknown>;
  /** gear.txt original compactado (gzip), para refazer a foto se os ajustes mudarem. */
  @Column({ type: "bytea", nullable: true }) raw: Buffer | null;
}

/** Draft de RTA concluído no simulador. */
@Entity("rta_drafts")
@Index(["userId", "key"], { unique: true })
export class RtaDraft {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Column({ type: "varchar", length: 16 }) key: string;
  @Column({ type: "varchar", length: 40, nullable: true }) season: string | null;
  @Column({ type: "varchar", length: 4 }) first: string;
  @Column({ type: "jsonb" }) prebans: { me: string[]; opp: string[] };
  @Column({ type: "jsonb" }) picks: { me: string[]; opp: string[] };
  @Column({ type: "jsonb" }) postban: { me: string | null; opp: string | null };
  @Column({ type: "jsonb" }) myFinal: string[];
  @Column({ type: "jsonb" }) oppFinal: string[];
  @Column({ type: "real", nullable: true }) winProb: number | null;
  /** win, loss ou null (ainda não marcado). */
  @Column({ type: "varchar", length: 8, nullable: true }) result: string | null;
  @Column({ type: "text", nullable: true }) note: string | null;
  @Index() @CreateDateColumn({ type: "timestamptz" }) createdAt: Date;
}

/** Ataque de GvG registrado pela conta (time usado contra uma defesa, resultado e nota). */
@Entity("gvg_attacks")
export class GvgAttack {
  @PrimaryColumn({ type: "varchar", length: 40 }) id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Index() @Column({ type: "varchar", length: 80 }) defenseId: string;
  @Column({ type: "varchar", length: 80 }) attackKey: string;
  @Column({ type: "jsonb", nullable: true }) heroes: string[] | null;
  @Column({ type: "jsonb", nullable: true }) artifacts: Record<string, string> | null;
  @Column({ type: "varchar", length: 8, nullable: true }) result: string | null;
  @Column({ type: "text", default: "" }) text: string;
  @Index() @Column({ type: "timestamptz" }) at: Date;
}

/** Defesa de GvG da conta: o seu time na torre, quem atacou e se segurou. */
@Entity("gvg_defenses")
export class GvgDefense {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Column({ type: "jsonb" }) heroes: string[];
  @Column({ type: "jsonb", nullable: true }) attackers: string[] | null;
  @Column({ type: "jsonb", nullable: true }) artifacts: Record<string, string> | null;
  /** held (segurou) ou fell (caiu). */
  @Column({ type: "varchar", length: 8 }) result: string;
  @Column({ type: "text", default: "" }) text: string;
  @Index() @Column({ type: "timestamptz" }) at: Date;
}

/** Defesa de Arena que a conta enfrenta (4 heróis). */
@Entity("arena_defenses")
@Index(["userId", "defId"], { unique: true })
export class ArenaDefense {
  @PrimaryGeneratedColumn("uuid") id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Column({ type: "varchar", length: 120 }) defId: string;
  @Column({ type: "jsonb" }) heroes: string[];
  @Column({ type: "varchar", length: 60, nullable: true }) label: string | null;
  @Column({ type: "timestamptz" }) at: Date;
}

/** Ataque de Arena: do Guia de Estratégia do jogo (kind guia) ou uma luta sua (kind luta). */
@Entity("arena_records")
export class ArenaRecord {
  @PrimaryColumn({ type: "varchar", length: 40 }) id: string;
  @Index() @Column({ type: "uuid" }) userId: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "userId" }) user: Relation<User>;
  @Index() @Column({ type: "varchar", length: 120 }) defId: string;
  @Column({ type: "jsonb" }) data: Record<string, unknown>;
  @Column({ type: "timestamptz" }) at: Date;
}

/** Uso de heróis na plataforma (métricas do admin). */
@Entity("usage_events")
@Index(["kind", "hero"])
export class UsageEvent {
  @PrimaryGeneratedColumn({ type: "bigint" }) id: string;
  @Index() @Column({ type: "uuid", nullable: true }) userId: string | null;
  @ManyToOne(() => User, { onDelete: "SET NULL", nullable: true }) @JoinColumn({ name: "userId" }) user: Relation<User> | null;
  /** build (otimizador), pick (draft de RTA), team (ataque de Arena/GvG), defense (defesa de GvG). */
  @Column({ type: "varchar", length: 12 }) kind: string;
  @Column({ type: "varchar", length: 20 }) hero: string;
  @Index() @CreateDateColumn({ type: "timestamptz" }) createdAt: Date;
}

export const ENTITIES = [
  User,
  Session,
  PasswordReset,
  PasswordRecovery,
  RateHit,
  SharedBuild,
  GearFile,
  UserHero,
  HeroExtras,
  ManualHero,
  ItemFix,
  HistorySnapshot,
  RtaDraft,
  GvgAttack,
  GvgDefense,
  ArenaDefense,
  ArenaRecord,
  UsageEvent,
];
