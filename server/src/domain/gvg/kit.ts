// Kit dos heróis para a análise de confronto da GvG. A ficha vem do EpicSevenBuilds
// (/api/heroi/<nome>, campo ficha.habilidades: buffs, debuffs e efeitos com ids do jogo).
// Só usa JS puro para rodar igual no Node e no navegador.

// Marcadores que a análise usa. Cada um aponta para ids de buff/debuff/efeito da ficha.
const BY_ID = {
  dispel: ["cmn_dispel"],
  buffBlock: ["stic_buf_impossible"],
  extinction: ["cmn_extinction", "cmn_cannot_revive"],
  unhealable: ["stic_heal_impossible"],
  crReduce: ["cmn_ab_down"],
  crPush: ["cmn_ab_up"],
  cleanse: ["cmn_cleanse"],
  immunity: ["stic_debuf_impossible"],
  barrier: ["stic_protect"],
  invincible: ["stic_invincible", "stic_immortality"],
  skillNull: ["stic_endure", "stic_shroud_1"],
  aoe: ["cmn_aoe"],
  ignoreRes: ["cmn_ignore_res"],
  defDown: ["stic_def_dn"],
  atkUp: ["stic_att_up", "stic_att_up2"],
  defUp: ["stic_def_up"],
  speedUp: ["stic_speed_up"],
  counter: ["cmn_counterattack"],
  noCounter: ["cmn_cannot_counterattack"],
  dmgShare: ["cmn_damage_share"],
  ignoreShare: ["cmn_ignore_dmg_sharing"],
  revive: ["cmn_revive"],
  heal: ["cmn_heal"],
  penetration: ["cmn_penetration"],
  extraTurn: ["cmn_extra_turn"],
  dmgCap: ["cmn_damage_taken_cap", "stic_dmg_limit"],
  ccImmune: ["cmn_debuff_prevent_movement"],
  stealth: ["stic_hide", "stic_stealth_keep"],
  evasion: ["cmn_evasion"],
  reflect: ["cmn_dmg_reflect"],
  slowStart: ["cmn_full_skill_cooldown"],
  targetMaxHp: ["cmn_target_max_health"],
  shortenBuffs: ["cmn_decrease_buff_duration"],
  provoke: ["stic_provoke", "stic_provoke_hp"],
  stun: ["stic_stun", "stic_freezing", "stic_dizzy", "stic_restrict", "stic_danger_4"],
  sleep: ["stic_sleep"],
  silence: ["stic_silence"],
  fear: ["stic_fear", "stic_deceptive"],
  crBlock: ["stic_ab_up_block"],
};
const TAG_OF = new Map<any, any>(Object.entries(BY_ID).flatMap(([tag, ids]) => ids.map((id) => [id, tag])));
// Pelo texto da skill (o que não tem id próprio).
const BY_TEXT: [RegExp, string][] = [
  [/n[ãa]o sofre influ[eê]ncia de efeitos de aumento ou redu[cç][aã]o de prontid[aã]o/i, "crImmune"],
  [/contra-?ataca(?!r)/i, "counter"],
];
export const HARD_CC = ["stun", "sleep", "provoke", "fear", "silence"];

/** Resumo do kit: marcadores com as skills de onde vêm (1, 2, 3) e um resumo curto de cada skill. */
export function extractKit(habilidades) {
  const tags: Record<string, any> = {};
  const skills = [];
  for (const s of Array.isArray(habilidades) ? habilidades : []) {
    if (!s) continue;
    const i = Number(s.indice) || skills.length + 1;
    const mine = new Set<any>();
    for (const o of [...(s.buff || []), ...(s.debuff || []), ...(s.efeitos || [])]) {
      const t = o && TAG_OF.get(o.id);
      if (t) mine.add(t);
    }
    for (const [re, t] of BY_TEXT) if (re.test(s.texto || "")) mine.add(t);
    for (const t of mine) (tags[t] ||= []).push(i);
    skills.push({
      i,
      name: s.nome || `S${i}`,
      cd: Number(s.recarga) || 0,
      passive: Boolean(s.passiva),
      buffs: (s.buff || []).map((o) => o.nome).filter(Boolean),
      debuffs: (s.debuff || []).map((o) => o.nome).filter(Boolean),
      text: String(s.texto || "")
        .replace(/\+\+|--|\*\*/g, "")
        .slice(0, 420),
    });
  }
  return { tags, skills };
}

/** Versão curta (só os marcadores) para a cópia que vem com o bot. */
export const compactKit = (kit) => ({ tags: kit.tags });
