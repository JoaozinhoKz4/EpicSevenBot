// "Esqueci minha senha" sem e-mail: a pessoa prova que é dona da conta reconhecendo peças de gear que estão
// equipadas nos heróis dela, segundo o último gear.txt importado na conta. Cada pergunta é "qual destas
// peças está equipada no herói X?", com a peça certa no meio de outras do mesmo slot da própria conta
// (de preferência com o mesmo principal, para não dar para chutar pelo tipo).
import crypto from "node:crypto";
import { parseGear } from "./gear.js";

export const RECOVERY_QUESTIONS = 2;
export const RECOVERY_OPTIONS = 4;
/** Prioridade dos slots: botas primeiro (a pergunta mais natural), depois o resto. */
const SLOT_ORDER = ["boots", "necklace", "ring", "weapon", "helmet", "armor"];

export interface RecoveryOption {
  set: string;
  slot: string;
  enhance: number;
  main: { type: string; value: number };
  subs: Record<string, number>;
}
export interface RecoveryQuestion {
  hero: string;
  slot: string;
  options: RecoveryOption[];
}
export interface RecoveryQuiz {
  questions: RecoveryQuestion[];
  answers: number[];
}

type Rng = () => number;
const defaultRng: Rng = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const view = (it: any): RecoveryOption => ({
  set: it.set,
  slot: it.slot,
  enhance: it.enhance,
  main: { type: it.main.type, value: it.main.value },
  subs: Object.fromEntries(Object.entries(it.subs || {}).map(([k, v]) => [k, Math.round(Number(v) * 10) / 10])),
});

/** Mesma peça vista de fora (set, principal e subs iguais): não serve de alternativa errada. */
const look = (it: any) => JSON.stringify(view({ ...it, enhance: 0 }));

/**
 * Monta as perguntas a partir dos itens lidos do gear.txt. Devolve null se a conta não tiver gear
 * suficiente (heróis com peça equipada e peças parecidas para servir de alternativa).
 */
export function buildRecoveryQuiz(
  items: any[],
  rng: Rng = defaultRng,
  count = RECOVERY_QUESTIONS,
  nOptions = RECOVERY_OPTIONS,
): RecoveryQuiz | null {
  const usable = items.filter((it) => it?.slot && it?.main?.type && Number(it.main.value));
  const equipped = usable.filter((it) => it.equippedBy && it.equippedBy !== "outro herói");
  const bySlot = new Map<string, any[]>();
  for (const it of usable) bySlot.set(it.slot, [...(bySlot.get(it.slot) || []), it]);

  /** Alternativas erradas: outras peças do slot, com aparência diferente da certa; mesmo principal primeiro. */
  const distractors = (right: any) => {
    const seen = new Set([look(right)]);
    const pool = shuffle(bySlot.get(right.slot) || [], rng).filter((it) => {
      const k = look(it);
      if (it.id === right.id || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    const same = pool.filter((it) => it.main.type === right.main.type);
    const other = pool.filter((it) => it.main.type !== right.main.type);
    return [...same, ...other].slice(0, nOptions - 1);
  };

  const questions: RecoveryQuestion[] = [];
  const answers: number[] = [];
  const usedHeroes = new Set<string>();
  // Candidatos: um por herói, embaralhados, com botas na frente quando houver.
  const candidates = shuffle(equipped, rng).sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
  for (const right of candidates) {
    if (questions.length >= count) break;
    if (usedHeroes.has(right.equippedBy)) continue;
    // O herói não pode ter duas peças iguais no mesmo slot (não acontece no jogo, mas o arquivo pode vir estranho).
    if (equipped.some((it) => it !== right && it.equippedBy === right.equippedBy && it.slot === right.slot)) continue;
    const wrong = distractors(right);
    if (wrong.length < nOptions - 1) continue;
    const options = shuffle([right, ...wrong], rng);
    usedHeroes.add(right.equippedBy);
    questions.push({ hero: right.equippedBy, slot: right.slot, options: options.map(view) });
    answers.push(options.indexOf(right));
  }
  return questions.length >= count ? { questions, answers } : null;
}

/** Atalho: perguntas direto do conteúdo do gear.txt. */
export function recoveryQuizFromGear(content: Buffer | string, rng?: Rng) {
  try {
    return buildRecoveryQuiz(parseGear(content).items, rng);
  } catch {
    return null;
  }
}

/** Confere as respostas (todas precisam estar certas). */
export function checkRecoveryAnswers(expected: number[], given: unknown): boolean {
  if (!Array.isArray(given) || given.length !== expected.length) return false;
  return expected.every((a, i) => Number(given[i]) === a);
}
