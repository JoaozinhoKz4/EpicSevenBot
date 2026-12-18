// Corpos das rotas de gear, GvG, arena, RTA e builds compartilhadas. Os objetos aninhados (peças, bônus,
// estado do draft) são limpos campo a campo no domain; aqui só a forma de cima.
import { IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString, ValidateIf } from "class-validator";
import { IsNumberish } from "../../common/validation.js";

const list = (what: string) => ({ message: `${what}: envie uma lista.` });
const obj = (what: string) => ({ message: `${what}: formato inválido.` });
const str = (what: string) => ({ message: `${what}: envie um texto.` });

// ---------- Gear ----------
export class ExtrasDto {
  @IsOptional() @IsString(str("Artefato")) artifact?: string;
  @IsOptional() @IsNumberish() artifactLevel?: number | string;
  @IsOptional() @IsString(str("Imprint")) imprint?: string;
  @IsOptional() @IsNumberish() ee?: number | string;
  @IsOptional() @IsNumberish() stars?: number | string;
  @IsOptional() @IsObject(obj("Bônus manual")) manual?: Record<string, unknown>;
  @IsOptional() @IsObject(obj("Multiplicador final")) final?: Record<string, unknown>;
}

export class ManualGearDto {
  /** Peça por slot: { ref } (do gear.txt) ou a peça digitada. */
  @IsOptional() @IsObject(obj("Peças")) items?: Record<string, unknown>;
}

export class ImportCodeDto {
  @IsOptional() @IsString(str("Código")) text?: string;
}

export class ItemFixDto {
  @IsOptional() @IsString(str("Conjunto")) set?: string;
  @IsOptional() @IsNumberish() level?: number | string;
  @IsOptional() @IsNumberish() enhance?: number | string;
  @IsOptional() @IsObject(obj("Status principal")) main?: Record<string, unknown>;
}

export class OptimizeDto {
  @IsOptional() @IsArray(list("Alvos")) targets?: any[];
  @IsOptional() @IsObject(obj("Opções")) options?: Record<string, unknown>;
}

// ---------- GvG ----------
export class LookupDto {
  @IsArray(list("Heróis")) names!: unknown[];
}

export class GvgNoteDto {
  @IsOptional() @IsString(str("Defesa")) defId?: string;
  @IsOptional() @IsString(str("Ataque")) attack?: string;
  @IsOptional() @IsArray(list("Heróis")) heroes?: string[];
  @IsOptional() @IsString(str("Nota")) text?: string;
  @IsOptional() @IsString(str("Resultado")) result?: string;
  @IsOptional() @IsObject(obj("Artefatos")) artifacts?: Record<string, string>;
}

export class GvgDefenseDto {
  @IsOptional() @IsArray(list("Heróis")) heroes?: string[];
  @IsOptional() @IsArray(list("Atacantes")) attackers?: string[];
  @IsIn(["held", "fell"], { message: "Marque se a defesa segurou ou caiu." }) result!: "held" | "fell";
  @IsOptional() @IsObject(obj("Artefatos")) artifacts?: Record<string, string>;
  @IsOptional() @IsString(str("Nota")) text?: string;
  /** Data da luta (ISO); sem ela, vale agora. */
  @IsOptional() @IsString(str("Data")) at?: string;
}

// ---------- Arena ----------
export class ArenaDefenseDto {
  @IsOptional() @IsArray(list("Heróis")) heroes?: string[];
  @IsOptional() @IsString(str("Nome")) label?: string;
}

export class ArenaRecordDto {
  @IsOptional() @IsString(str("Defesa")) defId?: string;
  @IsOptional() @IsArray(list("Ataque")) attack?: string[];
  @IsOptional() @IsIn(["luta", "guia"], { message: "Tipo de registro inválido." }) kind?: "luta" | "guia";
  @IsOptional() @IsNumberish() rate?: number | string;
  @IsOptional() @IsNumberish() battles?: number | string;
  @IsOptional() @IsString(str("Resultado")) result?: string;
  @IsOptional() @IsString(str("Nota")) text?: string;
}

// ---------- RTA ----------
export class SeasonDto {
  @IsOptional() @IsString(str("Temporada")) season?: string | null;
}

export class RecommendDto extends SeasonDto {
  /** Estado do draft (picks e bans), lido pelo modelo do RTA. */
  @IsOptional() @IsObject(obj("Draft")) state?: Record<string, unknown>;
  @IsOptional() @IsBoolean() onlyOwned?: boolean;
  @IsOptional() @IsBoolean() onlyBuilt?: boolean;
}

export class ManualDraftDto extends SeasonDto {
  @IsOptional() @IsObject(obj("Times")) picks?: { me?: string[]; opp?: string[] };
  @IsOptional() @IsObject(obj("Pré-bans")) prebans?: { me?: string[]; opp?: string[] };
  @IsOptional() @IsObject(obj("Pós-ban")) postban?: { me?: string; opp?: string };
  @IsOptional() @IsIn(["me", "opp"], { message: "Quem escolhe primeiro: me ou opp." }) first?: "me" | "opp";
  @ValidateIf((o) => o.result !== undefined && o.result !== null)
  @IsIn(["win", "loss"], { message: "Resultado inválido." })
  result?: "win" | "loss" | null;
  @IsOptional() @IsString(str("Nota")) note?: string;
}

export class DraftUpdateDto {
  @ValidateIf((o) => o.result !== undefined && o.result !== null)
  @IsIn(["win", "loss"], { message: "Resultado inválido." })
  result?: "win" | "loss" | null;
  @IsOptional() @IsString(str("Nota")) note?: string | null;
}

// ---------- Build compartilhada ----------
export class ShareBuildDto {
  @IsOptional() @IsArray(list("Peças")) items?: unknown[];
  @IsOptional() @IsObject(obj("Dano")) damage?: Record<string, unknown>;
}
