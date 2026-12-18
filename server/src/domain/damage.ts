// Dano por skill (Fase 2 do roadmap): compara builds pelo dano que a skill causa, e não só pelos atributos.
//
// Multiplicadores: herodata do Fribbels (já baixado pelo bot), que traz para cada skill `rate` (escala com
// ataque), `pow`, escalas com vida/defesa/velocidade, penetração e número de alvos. Ele cobre os heróis
// novos, ao contrário do e7calc, que parou de ser atualizado em 2024. A fórmula segue a do Fribbels
// (backend StatCalculator.getSkillValue) e a do e7calc (damage.service), que são a mesma:
//
//   golpe  = (ATQ × rate + VIDA × escalaVida + DEF × escalaDef) × 1,871 × pow × (1 + VEL × escalaVel) × bônus
//   defesa = 1 / (DEF_alvo × (1 − penetração) / 300 + 1)
//   normal = golpe × defesa;  crítico = normal × dano crítico (no máximo 350%)
//
// Fica de fora o bônus de aprimoramento (enhance) das skills: é um fator fixo por skill (ex.: +30%), então
// não muda qual build do mesmo herói bate mais. Por isso os números servem para COMPARAR builds; o dano
// absoluto no jogo tende a ser um pouco maior.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./paths.js";

/** Constante de dano do jogo (a mesma no Fribbels e no e7calc). */
export const DAMAGE_CONSTANT = 1.871;
/** Defesa do alvo padrão: a mesma que o Fribbels usa para comparar builds. */
export const DEFAULT_TARGET_DEF = 1500;
const MAX_CRIT_DAMAGE = 350;

export interface SkillData {
  rate?: number;
  pow?: number;
  targets?: number;
  selfHpScaling?: number;
  selfDefScaling?: number;
  selfSpdScaling?: number;
  penetration?: number;
  increasedValue?: number;
  cdmgIncrease?: number;
  extraSelfAtkScaling?: number;
  extraSelfDefScaling?: number;
  extraSelfHpScaling?: number;
  hitTypes?: string[];
  note?: string;
}

export interface DamageStats {
  atk: number;
  hp: number;
  def: number;
  spd: number;
  chc: number; // %
  chd: number; // %
}

export interface DamageTarget {
  /** Defesa do alvo (padrão 1500). */
  def?: number;
  /** Vantagem de elemento: +10% de dano. */
  elementalAdvantage?: boolean;
  /** O alvo está com algum efeito negativo (o set de Fúria dá +30% nesse caso). */
  debuffed?: boolean;
}

let skillsCache: Map<string, Record<string, SkillData>> | null = null;

/** Skills de cada herói (código -> {S1, S2, S3}) lidas do herodata do Fribbels. */
export function loadSkills() {
  if (skillsCache) return skillsCache;
  skillsCache = new Map();
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "herodata.json"), "utf8"));
    for (const h of Object.values<any>(raw)) if (h?.code && h.skills) skillsCache.set(h.code, h.skills);
  } catch {
    // Sem herodata (primeira subida sem internet): ninguém tem dados de dano até baixar.
  }
  return skillsCache;
}

/** Esquece o cache (depois de baixar um herodata novo). */
export const resetSkills = () => {
  skillsCache = null;
};

/** A skill causa dano? (tem multiplicador e tipos de acerto) */
export const isDamaging = (s?: SkillData) => Boolean(s && (s.rate || s.selfHpScaling || s.selfDefScaling) && s.pow);

/** Skills de dano do herói, ou {} se o Fribbels não tem os dados dele. */
export function damageSkills(code: string): Record<string, SkillData> {
  const all = loadSkills().get(code) || {};
  return Object.fromEntries(Object.entries(all).filter(([, s]) => isDamaging(s)));
}

/**
 * Bônus de dano dos sets equipados: Fúria (+30% contra alvo com efeito negativo) e Torrente (+10% a cada
 * 2 peças). A Penetração entra na conta da defesa, só para skills de alvo único (como no Fribbels).
 */
function setMods(sets: { set: string; count: number }[] = [], target: DamageTarget) {
  const count = (name: string) => sets.find((s) => s.set === name)?.count || 0;
  return {
    dmg: 1 + (count("rage") && target.debuffed ? 0.3 : 0) + count("torrent") * 0.1,
    penSet: count("penetration") > 0,
  };
}

/** Dano de uma skill com os status finais da build. Valores arredondados. */
export function skillDamage(skill: SkillData, stats: DamageStats, sets: { set: string; count: number }[] = [], target: DamageTarget = {}) {
  const mods = setMods(sets, target);
  const def = target.def ?? DEFAULT_TARGET_DEF;
  const singleTarget = (skill.targets ?? 1) === 1;
  // Penetração da skill e do set (15%, só alvo único) se multiplicam sobre a defesa que sobra.
  const leftDef = (1 - (skill.penetration || 0)) * (1 - (mods.penSet && singleTarget ? 0.15 : 0));
  const defFactor = 1 / ((def * Math.max(0, leftDef)) / 300 + 1);
  const scaling = stats.atk * (skill.rate || 0) + stats.hp * (skill.selfHpScaling || 0) + stats.def * (skill.selfDefScaling || 0);
  const hit =
    scaling *
    DAMAGE_CONSTANT *
    (skill.pow || 1) *
    (1 + stats.spd * (skill.selfSpdScaling || 0)) *
    (1 + (skill.increasedValue || 0)) *
    mods.dmg *
    (target.elementalAdvantage ? 1.1 : 1);
  // Dano extra (golpe adicional que escala com um status): o Fribbels usa 70% de penetração nele.
  const extra =
    (((skill.extraSelfAtkScaling || 0) * stats.atk +
      (skill.extraSelfDefScaling || 0) * stats.def +
      (skill.extraSelfHpScaling || 0) * stats.hp) *
      DAMAGE_CONSTANT) /
    ((def * 0.3) / 300 + 1);
  const critMult = (Math.min(MAX_CRIT_DAMAGE, stats.chd) + 100 * (skill.cdmgIncrease || 0)) / 100;
  const normal = hit * defFactor + extra;
  const crit = hit * defFactor * critMult + extra;
  const chance = Math.max(0, Math.min(100, stats.chc)) / 100;
  // Skills que não podem dar crítico (sem "crit" nos tipos de acerto) ficam com o dano normal.
  const canCrit = !skill.hitTypes || skill.hitTypes.includes("crit");
  return {
    normal: Math.round(normal),
    crit: canCrit ? Math.round(crit) : null,
    /** Média considerando a chance de crítico: é o número usado para ordenar builds. */
    expected: Math.round(canCrit ? chance * crit + (1 - chance) * normal : normal),
    targets: skill.targets ?? 1,
  };
}

/** Dano de todas as skills de dano do herói para uma build (status finais + sets). */
export function buildDamage(code: string, stats: DamageStats, sets: { set: string; count: number }[] = [], target: DamageTarget = {}) {
  const out: Record<string, ReturnType<typeof skillDamage>> = {};
  for (const [name, s] of Object.entries(damageSkills(code))) out[name] = skillDamage(s, stats, sets, target);
  return out;
}
