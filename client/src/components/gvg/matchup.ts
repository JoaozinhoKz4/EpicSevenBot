// Análise de confronto da GvG feita só com o kit dos heróis (marcadores vindos das skills).
// analyzeMatchup(ataque, defesa, kits) -> quem countera quem, ameaças, o que fazer, o que evitar
// e quem matar primeiro. É uma leitura do kit, não da luta: o texto deixa isso claro.

export const TAG_PT = {
  dispel: "dissipar buffs",
  buffBlock: "bloqueio de buffs",
  extinction: "Extinção",
  unhealable: "bloqueio de cura",
  crReduce: "redução de prontidão",
  crPush: "aumento de prontidão",
  cleanse: "limpeza de debuffs",
  immunity: "Imunidade",
  barrier: "Barreira",
  invincible: "Invencibilidade/Imortalidade",
  skillNull: "Persistência/Véu",
  aoe: "ataque em área",
  ignoreRes: "ignora resistência",
  defDown: "Redução de Defesa",
  atkUp: "Aumento de Ataque",
  defUp: "Aumento de Defesa",
  speedUp: "Aumento de Velocidade",
  counter: "contra-ataque",
  noCounter: "impede contra-ataque",
  dmgShare: "divide dano",
  ignoreShare: "ignora divisão de dano",
  revive: "reviver",
  heal: "cura",
  penetration: "penetração de defesa",
  extraTurn: "turno extra",
  dmgCap: "limite de dano recebido",
  ccImmune: "imune a controle",
  stealth: "Furtividade",
  evasion: "esquiva",
  reflect: "reflete dano",
  slowStart: "S3 começa em recarga",
  targetMaxHp: "dano pela vida máxima",
  shortenBuffs: "encurta buffs",
  provoke: "Provocar",
  stun: "Atordoar/Congelar",
  sleep: "Sono",
  silence: "Silêncio",
  fear: "Medo",
  crBlock: "bloqueia aumento de prontidão",
  crImmune: "imune a mexer na prontidão",
};

const HARD_CC = ["stun", "sleep", "provoke", "fear", "silence"];
const PROTECT = ["immunity", "barrier", "invincible", "skillNull", "atkUp", "defUp", "speedUp"];

const tagsOf = (kits, h) => kits?.[h.code]?.tags || null;
const join = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const listPt = (tags) => join(tags.map((t) => TAG_PT[t] || t));

/** "S2" ou "S2 (Nome da skill)" quando o nome é conhecido. */
function skillLabel(kits, h, tag) {
  const idx = tagsOf(kits, h)?.[tag] || [];
  const skills = kits?.[h.code]?.skills;
  return idx
    .map((i) => {
      const s = skills?.find((x) => x.i === i);
      return s?.name ? `S${i} (${s.name})` : `S${i}`;
    })
    .join(" / ");
}
const has = (kits, h, tag) => Boolean(tagsOf(kits, h)?.[tag]?.length);
const withTag = (kits, team, tag) => team.filter((h) => has(kits, h, tag));
const tagsIn = (kits, h, list) => list.filter((t) => has(kits, h, t));
const sk = (kits, h, tag) => {
  const l = skillLabel(kits, h, tag);
  return l ? ` (${l})` : "";
};

/**
 * @param attack  [{code,name}] time de ataque
 * @param defense [{code,name}] defesa
 * @param kits    {code: {tags:{tag:[1,2,3]}, skills?:[{i,name}]}}
 */
export function analyzeMatchup(attack, defense, kits) {
  const counters: any[] = []; // o ataque responde algo da defesa
  const threats: any[] = []; // a defesa pune algo do ataque
  const doList: any[] = [];
  const avoid: any[] = [];
  const missing = [...attack, ...defense].filter((h) => !tagsOf(kits, h)).map((h) => h.name);
  const A = attack.filter((h) => tagsOf(kits, h));
  const D = defense.filter((h) => tagsOf(kits, h));
  const any = (team, tag) => withTag(kits, team, tag).length > 0;
  const codes = (x) => (Array.isArray(x) ? x : x ? [x] : []).map((h) => h.code);
  const add = (list, a, d, text) => list.push({ a: codes(a), d: codes(d), text });
  const names = (hs) => join(hs.map((h) => h.name));
  // Uma linha por herói do ataque, com todos os da defesa que ele pega.
  const pairs = (atkTag, defTags, fn) => {
    for (const a of withTag(kits, A, atkTag)) {
      const ds = D.filter((d) => tagsIn(kits, d, defTags).length);
      if (ds.length) fn(a, ds, (d) => tagsIn(kits, d, defTags));
    }
  };
  // E o contrário: uma linha por herói da defesa, com todos do ataque que ele pega.
  const hits = (defTag, atkTags, fn) => {
    for (const d of withTag(kits, D, defTag)) {
      const as = A.filter((a) => tagsIn(kits, a, atkTags).length);
      if (as.length) fn(d, as);
    }
  };

  // ---------- Quem countera quem (ataque -> defesa) ----------
  pairs("dispel", PROTECT, (a, ds, hit) =>
    add(
      counters,
      a,
      ds,
      `${a.name} dissipa${sk(kits, a, "dispel")} os buffs da defesa: ${join(ds.map((d) => `${listPt(hit(d))} de ${d.name}`))}.`,
    ),
  );
  pairs("buffBlock", PROTECT, (a, ds, hit) =>
    add(
      counters,
      a,
      ds,
      `${a.name} bloqueia buffs${sk(kits, a, "buffBlock")}: corta ${join(ds.map((d) => `${listPt(hit(d))} de ${d.name}`))}.`,
    ),
  );
  pairs("extinction", ["revive"], (a, ds) =>
    add(
      counters,
      a,
      ds,
      `${a.name} aplica Extinção${sk(kits, a, "extinction")}: o reviver de ${names(ds)} não funciona em quem morrer com ela.`,
    ),
  );
  pairs("unhealable", ["heal"], (a, ds) =>
    add(counters, a, ds, `${a.name} bloqueia cura${sk(kits, a, "unhealable")} contra a cura de ${names(ds)}.`),
  );
  pairs("crBlock", ["crPush"], (a, ds) =>
    add(counters, a, ds, `${a.name} impede aumento de prontidão${sk(kits, a, "crBlock")}: segura o empurrão de ${names(ds)}.`),
  );
  pairs("noCounter", ["counter"], (a, ds) =>
    add(counters, a, ds, `${a.name} impede contra-ataque${sk(kits, a, "noCounter")}: desliga o contra-ataque de ${names(ds)}.`),
  );
  pairs("ignoreShare", ["dmgShare"], (a, ds) =>
    add(counters, a, ds, `${a.name} ignora a divisão de dano${sk(kits, a, "ignoreShare")} de ${names(ds)}.`),
  );
  pairs("aoe", ["stealth"], (a, ds) =>
    add(counters, a, ds, `${a.name} acerta todos${sk(kits, a, "aoe")}: a Furtividade de ${names(ds)} não protege de ataque em área.`),
  );
  pairs("targetMaxHp", ["dmgCap"], (a, ds) =>
    add(counters, a, ds, `${a.name} bate pela vida máxima${sk(kits, a, "targetMaxHp")}, bom contra o limite de dano de ${names(ds)}.`),
  );
  pairs("counter", ["aoe"], (a, ds) =>
    add(counters, a, ds, `${a.name} contra-ataca${sk(kits, a, "counter")}: cada AoE de ${names(ds)} devolve dano.`),
  );
  pairs("penetration", ["defUp", "barrier"], (a, ds, hit) =>
    add(
      counters,
      a,
      ds,
      `${a.name} tem penetração${sk(kits, a, "penetration")} contra ${join(ds.map((d) => `${listPt(hit(d))} de ${d.name}`))}.`,
    ),
  );
  for (const a of A) {
    const guard = tagsIn(kits, a, ["skillNull", "invincible", "barrier"]);
    const nukers = D.filter((d) => has(kits, d, "aoe"));
    if (guard.length && nukers.length)
      add(
        counters,
        a,
        nukers,
        `${a.name} protege o time (${guard.map((t) => `${TAG_PT[t]} na ${skillLabel(kits, a, t)}`).join(", ")}) contra a AoE de ${join(nukers.map((d) => d.name))}.`,
      );
  }
  if (!D.some((d) => has(kits, d, "aoe")))
    for (const a of withTag(kits, A, "stealth"))
      add(counters, a, null, `${a.name} entra em Furtividade${sk(kits, a, "stealth")} e a defesa não tem ataque em área para tirá-lo.`);
  // Controle pesado da defesa x limpeza/Imunidade do ataque: uma linha por herói da defesa.
  const fixers = A.filter((a) => tagsIn(kits, a, ["cleanse", "immunity"]).length);
  const ccLabel = (d) => join(tagsIn(kits, d, HARD_CC).map((cc) => `${TAG_PT[cc]}${sk(kits, d, cc)}`));
  for (const d of D.filter((x) => tagsIn(kits, x, HARD_CC).length)) {
    if (!fixers.length) continue;
    const who = join(
      fixers.map((a) => {
        const t = tagsIn(kits, a, ["cleanse", "immunity"]);
        return `${a.name} (${t.map((x) => `${TAG_PT[x]} na ${skillLabel(kits, a, x)}`).join(", ")})`;
      }),
    );
    add(counters, fixers, d, `${who} ${fixers.length > 1 ? "seguram" : "segura"} o ${ccLabel(d)} de ${d.name}.`);
  }
  const pushers = withTag(kits, D, "crPush");
  for (const a of withTag(kits, A, "crReduce")) {
    const target = pushers.find((d) => !has(kits, d, "crImmune")) || D.find((d) => !has(kits, d, "crImmune"));
    if (target)
      add(
        counters,
        a,
        target,
        `${a.name} reduz prontidão${sk(kits, a, "crReduce")}${pushers.includes(target) ? `: atrasa ${target.name}, que empurra o time` : ""}.`,
      );
  }

  // ---------- Ameaças (defesa -> ataque) ----------
  for (const d of withTag(kits, D, "dispel")) {
    const victims = A.filter((a) => tagsIn(kits, a, PROTECT).length);
    if (victims.length)
      add(
        threats,
        victims,
        d,
        `${d.name} dissipa${sk(kits, d, "dispel")} seus buffs (${join(victims.map((a) => `${listPt(tagsIn(kits, a, PROTECT))} de ${a.name}`))}).`,
      );
  }
  for (const d of withTag(kits, D, "buffBlock")) {
    const victims = A.filter((a) => tagsIn(kits, a, PROTECT).length);
    if (victims.length)
      add(
        threats,
        victims,
        d,
        `${d.name} bloqueia buffs${sk(kits, d, "buffBlock")}: ${join(victims.map((a) => a.name))} perde${victims.length > 1 ? "m" : ""} os buffs que trazem.`,
      );
  }
  if (!fixers.length)
    for (const d of D.filter((x) => tagsIn(kits, x, HARD_CC).length))
      add(threats, null, d, `${d.name} aplica ${ccLabel(d)} e ninguém no seu time limpa ou dá Imunidade.`);
  hits("extinction", ["revive"], (d, as) =>
    add(threats, as, d, `${d.name} aplica Extinção${sk(kits, d, "extinction")}: o reviver de ${names(as)} pode não salvar ninguém.`),
  );
  hits("unhealable", ["heal"], (d, as) =>
    add(threats, as, d, `${d.name} bloqueia cura${sk(kits, d, "unhealable")} contra a cura de ${names(as)}.`),
  );
  hits("noCounter", ["counter"], (d, as) =>
    add(threats, as, d, `${d.name} impede contra-ataque${sk(kits, d, "noCounter")}: o contra-ataque de ${names(as)} não sai.`),
  );
  hits("ignoreShare", ["dmgShare"], (d, as) =>
    add(threats, as, d, `${d.name} ignora a divisão de dano${sk(kits, d, "ignoreShare")} de ${names(as)}.`),
  );
  hits("crReduce", ["crPush"], (d, as) =>
    add(threats, as, d, `${d.name} reduz sua prontidão${sk(kits, d, "crReduce")} e atrapalha o empurrão de ${names(as)}.`),
  );
  hits("crBlock", ["crPush"], (d, as) =>
    add(threats, as, d, `${d.name} bloqueia aumento de prontidão${sk(kits, d, "crBlock")}: o empurrão de ${names(as)} pode falhar.`),
  );

  // ---------- O que fazer / o que evitar ----------
  const counterHeroes = withTag(kits, D, "counter");
  const aoeHeroes = withTag(kits, A, "aoe");
  if (counterHeroes.length && !any(A, "noCounter")) {
    if (aoeHeroes.length)
      avoid.push(
        `Evite gastar ataque em área à toa: ${join(counterHeroes.map((d) => d.name))} contra-ataca${counterHeroes.length > 1 ? "m" : ""}. Use a AoE de ${join(aoeHeroes.map((a) => a.name))} quando for para matar.`,
      );
    else
      avoid.push(
        `Não bata em ${join(counterHeroes.map((d) => d.name))} sem necessidade: contra-ataca${counterHeroes.length > 1 ? "m" : ""}.`,
      );
  }
  for (const d of withTag(kits, D, "skillNull"))
    avoid.push(
      `Não abra com a S3 em ${d.name}: Persistência/Véu${sk(kits, d, "skillNull")} anula o primeiro golpe. Quebre com uma S1 antes.`,
    );
  for (const d of withTag(kits, D, "reflect")) avoid.push(`Cuidado ao bater em ${d.name}: reflete dano${sk(kits, d, "reflect")}.`);
  for (const d of withTag(kits, D, "crImmune"))
    if (any(A, "crReduce")) avoid.push(`Não gaste a redução de prontidão em ${d.name}: ele não sofre efeito de prontidão.`);
  for (const d of withTag(kits, D, "evasion"))
    avoid.push(`${d.name} esquiva${sk(kits, d, "evasion")}: guarde a skill principal para quando a esquiva cair.`);
  for (const d of withTag(kits, D, "dmgCap"))
    if (!any(A, "targetMaxHp"))
      avoid.push(`${d.name} limita o dano recebido${sk(kits, d, "dmgCap")}: um golpe gigante rende menos, prefira vários golpes.`);
  for (const d of withTag(kits, D, "stealth"))
    if (!any(A, "aoe"))
      avoid.push(`${d.name} fica em Furtividade${sk(kits, d, "stealth")} e seu time não tem ataque em área: ele vai sobrar por último.`);

  const revivers = withTag(kits, D, "revive");
  if (revivers.length) {
    if (any(A, "extinction"))
      doList.push(`Use a Extinção de ${names(withTag(kits, A, "extinction"))} para que ninguém volte: ${names(revivers)} revive aliados.`);
    else
      doList.push(
        `${join(revivers.map((d) => `${d.name}${sk(kits, d, "revive")}`))} revive aliados e seu time não tem Extinção: derrube quem revive antes da skill sair, ou mate os outros dois juntos.`,
      );
  }
  const ccUsers = D.filter((d) => tagsIn(kits, d, HARD_CC).length);
  if (ccUsers.length && !fixers.length)
    doList.push(`Leve o set Imunidade ou alta Resistência a Efeitos por causa do controle de ${join(ccUsers.map((d) => d.name))}.`);
  const protectors = D.filter((d) => tagsIn(kits, d, PROTECT).length);
  if (protectors.length && any(A, "dispel"))
    doList.push(
      `Use o dissipar de ${join(withTag(kits, A, "dispel").map((a) => a.name))} logo depois que ${join(protectors.map((d) => d.name))} colocar os buffs.`,
    );
  const healers = withTag(kits, D, "heal");
  if (healers.length && !any(A, "unhealable"))
    doList.push(`A defesa se cura (${join(healers.map((d) => d.name))}): concentre o dano em um alvo por vez.`);
  if (pushers.length && any(A, "crReduce"))
    doList.push(`Guarde a redução de prontidão para depois do empurrão de ${join(pushers.map((d) => d.name))}.`);
  const slow = withTag(kits, D, "slowStart");
  if (slow.length)
    doList.push(`A S3 de ${join(slow.map((d) => d.name))} começa a luta em recarga: aproveite as primeiras rodadas para pressionar.`);
  if (any(A, "defDown") && any(A, "aoe"))
    doList.push(`Abra com a Redução de Defesa de ${join(withTag(kits, A, "defDown").map((a) => a.name))} antes da AoE.`);
  const dispellers = withTag(kits, D, "dispel");
  if (dispellers.length && A.some((a) => tagsIn(kits, a, PROTECT).length))
    doList.push(`Coloque seus buffs depois que ${join(dispellers.map((d) => d.name))} agir, para não perdê-los.`);

  // ---------- Mate primeiro ----------
  const covered = (d, tag) =>
    ({
      revive: any(A, "extinction"),
      heal: any(A, "unhealable"),
      counter: any(A, "noCounter"),
      immunity: any(A, "dispel") || any(A, "buffBlock"),
      barrier: any(A, "dispel") || any(A, "buffBlock"),
      cleanse: false,
      crPush: any(A, "crBlock"),
    })[tag] ?? (HARD_CC.includes(tag) ? fixers.length > 0 : false);
  const WEIGHT = { revive: 3, cleanse: 2, crPush: 2, immunity: 1, barrier: 1, counter: 1, heal: 1, skillNull: 1, dispel: 0, extraTurn: 1 };
  let focus: any = null;
  for (const d of D) {
    let score = 0;
    const why: any[] = [];
    for (const [tag, w] of Object.entries(WEIGHT)) {
      if (!has(kits, d, tag)) continue;
      let v = tag === "dispel" ? (A.some((a) => tagsIn(kits, a, PROTECT).length) ? 2 : 0) : w;
      if (covered(d, tag)) v = Math.max(0, v - 2);
      if (v > 0) {
        score += v;
        why.push(TAG_PT[tag]);
      }
    }
    for (const cc of HARD_CC)
      if (has(kits, d, cc) && !covered(d, cc)) {
        score += 2;
        why.push(TAG_PT[cc]);
      }
    if (why.length && (!focus || score > focus.score)) focus = { code: d.code, name: d.name, score, why };
  }

  return { counters, threats, do: doList, avoid, focus, missing, empty: !A.length || !D.length };
}
