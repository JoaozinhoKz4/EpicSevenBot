// Motor do simulador de draft de RTA.
// Modelo simples e explicável (sem rede neural): cada time tem uma nota em escala logit,
//   força média dos heróis + sinergia média entre parceiros + vantagem média nos confrontos,
// e a chance de vitória é a sigmoide da diferença. Os números do epic7rtastats são suavizados
// (encolhidos para a média) quando há poucas partidas.

const K_HERO = 60; // partidas "fictícias" a 50% para suavizar o win rate do herói
const K_PAIR = 40; // idem para duplas e confrontos (encolhe para o win rate do herói)
const DENY_W = 0.35; // peso de tirar um herói bom do oponente
const META_W = 0.02; // leve preferência por heróis comprovados no meta
const RISK_W = 0.015; // leve penalidade por herói que costuma levar pós-ban

const logit = (p) => Math.log(p / (1 - p));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (x) => Math.round(x * 1000) / 10;

/** Pega os dados crus de uma temporada e monta o índice usado nas contas. */
export function buildModel(data) {
  const games = data.gamesCount || 1;
  const heroes = new Map<any, any>();
  for (const h of data.heroes) {
    const n = h.wins + h.losses;
    const wr = (h.wins + K_HERO * 0.5) / (n + K_HERO);
    heroes.set(h.code, {
      ...h,
      picks: n,
      wr,
      rawWr: n ? h.wins / n : null,
      strength: logit(wr),
      presence: h.appearances / games, // pick/ban rate do site
      prebanRate: h.prebans / games,
      postbanRate: n ? h.postbans / n : 0,
    });
  }
  const names = new Map<any, any>((data.allHeroes || []).map((h) => [h.code, h]));
  for (const h of data.heroes) if (!names.has(h.code)) names.set(h.code, { code: h.code, name: h.name });

  const cache = new Map<any, any>();
  /** Efeito (logit) de uma tabela de [vitórias, derrotas] de `a` relativa ao win rate de `a`. */
  function rel(a, table, b) {
    const ha = heroes.get(a);
    const row = ha?.[table]?.[b];
    if (!row) return null;
    const [w, l] = row;
    const est = (w + K_PAIR * ha.wr) / (w + l + K_PAIR);
    return { eff: logit(est) - logit(ha.wr), n: w + l };
  }
  function combine(x, y) {
    if (!x && !y) return 0;
    if (!x) return y.eff;
    if (!y) return x.eff;
    return (x.eff * x.n + y.eff * y.n) / (x.n + y.n);
  }
  /** Sinergia de a com b (simétrica). */
  function syn(a, b) {
    const k = `s${a}|${b}`;
    if (!cache.has(k)) {
      const v = combine(rel(a, "paired", b), rel(b, "paired", a));
      cache.set(k, v);
      cache.set(`s${b}|${a}`, v);
    }
    return cache.get(k);
  }
  /** Vantagem de a contra b (antissimétrica). */
  function vs(a, b) {
    const k = `v${a}|${b}`;
    if (!cache.has(k)) {
      const x = rel(a, "against", b);
      const y = rel(b, "against", a);
      const v = combine(x, y && { eff: -y.eff, n: y.n });
      cache.set(k, v);
      cache.set(`v${b}|${a}`, -v);
    }
    return cache.get(k);
  }
  const strength = (c) => heroes.get(c)?.strength ?? 0;
  const teamSyn = (t) => {
    const xs = [];
    for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) xs.push(syn(t[i], t[j]));
    return mean(xs);
  };
  /** Nota logit de A contra B. */
  function score(A, B) {
    const cross = [];
    for (const a of A) for (const b of B) cross.push(vs(a, b));
    return mean(A.map(strength)) - mean(B.map(strength)) + teamSyn(A) - teamSyn(B) + mean(cross);
  }
  const winProb = (A, B) => sigmoid(score(A, B));
  const name = (c) => names.get(c)?.name || heroes.get(c)?.name || c;
  return { data, heroes, names, syn, vs, strength, winProb, name };
}

// ---------- Ordem do draft ----------

/** Ordem dos 10 picks: quem escolhe primeiro pega 1, depois 2 e 2 alternados, e o último pega 1. */
export function pickOrder(first) {
  const A = first;
  const B = first === "me" ? "opp" : "me";
  return [A, B, B, A, A, B, B, A, A, B];
}

/** Em que fase o draft está e quem joga agora. */
export function draftPhase(s) {
  const prebanN = s.prebanCount ?? 2;
  if ((s.prebans?.me?.length || 0) < prebanN || (s.prebans?.opp?.length || 0) < prebanN) {
    return { phase: "preban", turn: (s.prebans?.me?.length || 0) < prebanN ? "me" : "opp" };
  }
  const order = pickOrder(s.first || "me");
  const made = (s.picks?.me?.length || 0) + (s.picks?.opp?.length || 0);
  if (made < 10) {
    const turn = order[made];
    let left = 0;
    for (let i = made; i < 10 && order[i] === turn; i++) left++;
    // Se o lado da vez já tem picks a mais (entrada fora de ordem), respeita o que falta.
    return { phase: "pick", turn, picksLeftInTurn: left, step: made };
  }
  if (!s.postban?.me || !s.postban?.opp) return { phase: "postban", turn: !s.postban?.me ? "me" : "opp" };
  return { phase: "result", turn: null };
}

// ---------- Recomendações ----------

function heroInfo(m, c) {
  const h = m.heroes.get(c);
  const n = m.names.get(c);
  return {
    code: c,
    name: m.name(c),
    element: n?.element ?? null,
    cls: n?.cls ?? null,
    known: Boolean(h),
    wr: h ? pct(h.rawWr ?? 0.5) : null,
    picks: h?.picks ?? 0,
    presence: h ? pct(h.presence) : null,
    prebanRate: h ? pct(h.prebanRate) : null,
    postbanRate: h ? pct(h.postbanRate) : null,
  };
}

/** Motivos legíveis: melhores sinergias e confrontos do candidato. Valores em pontos percentuais aprox. */
function reasons(m, c, mine, theirs) {
  const out = [];
  const pp = (e) => Math.round(e * 250) / 10; // logit perto de 50% -> pontos percentuais
  const syns = mine.map((a) => ({ a, e: m.syn(c, a) })).sort((x, y) => y.e - x.e);
  const vss = theirs.map((b) => ({ b, e: m.vs(c, b) })).sort((x, y) => y.e - x.e);
  for (const { a, e } of syns.slice(0, 2)) if (e > 0.02) out.push({ kind: "syn", text: `combina com ${m.name(a)}`, pp: pp(e) });
  for (const { b, e } of vss.slice(0, 2)) if (e > 0.02) out.push({ kind: "vs", text: `forte contra ${m.name(b)}`, pp: pp(e) });
  const worstVs = vss[vss.length - 1];
  if (worstVs && worstVs.e < -0.04) out.push({ kind: "bad", text: `sofre contra ${m.name(worstVs.b)}`, pp: pp(worstVs.e) });
  const worstSyn = syns[syns.length - 1];
  if (worstSyn && worstSyn.e < -0.06) out.push({ kind: "bad", text: `não combina com ${m.name(worstSyn.a)}`, pp: pp(worstSyn.e) });
  return out;
}

/** Ranqueia picks para `side`. */
function rankPicks(m, s, side, { pool = null, limit = 8, oppPicksLeft = 0, slot = 1 } = {}) {
  const mine = side === "me" ? s.picks.me : s.picks.opp;
  const theirs = side === "me" ? s.picks.opp : s.picks.me;
  const taken = new Set<any>([...s.prebans.me, ...s.prebans.opp, ...s.picks.me, ...s.picks.opp]);
  const base = m.winProb(mine, theirs);
  const baseOpp = m.winProb(theirs, mine);
  const protectedSlot = s.protectedSlot || 0;
  const out = [];
  for (const [c, h] of m.heroes) {
    if (taken.has(c)) continue;
    if (pool && !pool.has(c)) continue;
    if (h.picks < 20) continue; // amostra pequena demais
    const p = m.winProb([...mine, c], theirs);
    const gain = p - base;
    const deny = oppPicksLeft > 0 ? Math.max(0, m.winProb([...theirs, c], mine) - baseOpp) : 0;
    const risk = slot === protectedSlot ? 0 : h.postbanRate;
    const value = gain + DENY_W * deny + META_W * Math.sqrt(h.presence) - RISK_W * risk;
    out.push({ c, p, gain, deny, value });
  }
  out.sort((a, b) => b.value - a.value);
  return out.slice(0, limit).map((r) => ({
    ...heroInfo(m, r.c),
    winProb: pct(r.p),
    gain: pct(r.gain),
    deny: pct(r.deny),
    value: Math.round(r.value * 10000) / 100,
    reasons: reasons(m, r.c, mine, theirs),
  }));
}

/** Melhor dupla quando o lado tem 2 picks seguidos. */
function bestPair(m, s, side, candidates) {
  const mine = side === "me" ? s.picks.me : s.picks.opp;
  const theirs = side === "me" ? s.picks.opp : s.picks.me;
  let best = null;
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i];
      const b = candidates[j];
      const p = m.winProb([...mine, a.code, b.code], theirs);
      const v = p + (a.value + b.value - a.gain - b.gain) / 100; // mantém negação/meta/risco
      if (!best || v > best.v) best = { v, p, pair: [a.code, b.code] };
    }
  }
  return best && { codes: best.pair, names: best.pair.map(m.name), winProb: pct(best.p) };
}

/** Sugestões de pré-ban: heróis fortes e muito presentes (o pré-ban tira o herói dos dois lados). */
function rankPrebans(m, s, pool, limit = 8) {
  const taken = new Set<any>([...s.prebans.me, ...s.prebans.opp]);
  const out = [];
  for (const [c, h] of m.heroes) {
    if (taken.has(c) || h.picks < 20) continue;
    // Ameaça: o quanto o herói ganha acima de 50% vezes o quanto aparece, mais o consenso de pré-ban.
    let v = Math.max(0, h.wr - 0.5) * 4 * Math.sqrt(h.presence) + 0.5 * h.prebanRate + 0.1 * h.presence;
    if (pool?.has(c)) v *= 0.6; // banir um herói que você mesmo usaria tem custo
    out.push({ c, v });
  }
  out.sort((a, b) => b.v - a.v);
  return out.slice(0, limit).map((r) => ({ ...heroInfo(m, r.c), value: Math.round(r.v * 1000) / 10, owned: Boolean(pool?.has(r.c)) }));
}

/** Pós-ban: quem banir do oponente e quem o oponente deve banir de você. */
function postbanAnalysis(m, s) {
  const protIdx = (s.protectedSlot || 0) - 1;
  const protMe = protIdx >= 0 ? s.picks.me[protIdx] : null;
  const protOpp = protIdx >= 0 ? s.picks.opp[protIdx] : null;
  const myBan = s.postban?.me || null; // herói do oponente que eu bani
  const oppBan = s.postban?.opp || null; // herói meu que o oponente baniu

  // Para as contas, se a escolha do outro lado ainda não foi feita, assume a mais provável.
  const theirOptions = s.picks.me
    .filter((c) => c !== protMe)
    .map((c) => {
      const after = s.picks.me.filter((x) => x !== c);
      const oppView = s.picks.opp.filter((x) => x !== myBan);
      return { ...heroInfo(m, c), myWinProb: pct(m.winProb(after, oppView)) };
    })
    .sort((a, b) => a.myWinProb - b.myWinProb);
  const assumedOppBan = oppBan || theirOptions[0]?.code || null;
  const myTeamAfter = s.picks.me.filter((x) => x !== assumedOppBan);
  const myOptions = s.picks.opp
    .filter((c) => c !== protOpp)
    .map((c) => ({
      ...heroInfo(m, c),
      myWinProb: pct(
        m.winProb(
          myTeamAfter,
          s.picks.opp.filter((x) => x !== c),
        ),
      ),
    }))
    .sort((a, b) => b.myWinProb - a.myWinProb);
  return { myOptions, theirOptions, assumedOppBan, protected: { me: protMe, opp: protOpp } };
}

/** Contribuição de cada herói da sua equipe (quanto a chance cai sem ele). */
function contributions(m, A, B) {
  const p = m.winProb(A, B);
  return A.map((c) => ({
    code: c,
    name: m.name(c),
    pp: pct(
      p -
        m.winProb(
          A.filter((x) => x !== c),
          B,
        ),
    ),
  }));
}

function clean(s) {
  const arr = (x) => (Array.isArray(x) ? x.filter(Boolean).map(String) : []);
  return {
    first: s?.first === "opp" ? "opp" : "me",
    prebanCount: [0, 1, 2].includes(s?.prebanCount) ? s.prebanCount : 2,
    protectedSlot: Number(s?.protectedSlot) || 0,
    prebans: { me: arr(s?.prebans?.me), opp: arr(s?.prebans?.opp) },
    picks: { me: arr(s?.picks?.me).slice(0, 5), opp: arr(s?.picks?.opp).slice(0, 5) },
    postban: { me: s?.postban?.me || null, opp: s?.postban?.opp || null },
  };
}

/** Ponto de entrada da API: estado do draft -> fase, chance de vitória e sugestões. */
export function recommend(m, rawState, { owned = null, onlyOwned = false } = {}) {
  const s = clean(rawState);
  const ph = draftPhase(s);
  const pool = onlyOwned && owned?.size ? owned : null;
  const out: any = { ...ph, state: s };

  let A = s.picks.me;
  let B = s.picks.opp;
  if (ph.phase === "result") {
    A = A.filter((c) => c !== s.postban.opp);
    B = B.filter((c) => c !== s.postban.me);
  }
  out.winProb = pct(m.winProb(A, B));
  out.contrib = { me: contributions(m, A, B), opp: contributions(m, B, A) };

  if (ph.phase === "preban") {
    out.prebans = rankPrebans(m, s, owned);
  }
  if (ph.phase === "pick") {
    const order = pickOrder(s.first);
    const leftFor = (side) => order.slice(ph.step).filter((x) => x === side).length;
    const side = ph.turn;
    const other = side === "me" ? "opp" : "me";
    const slot = s.picks[side].length + 1;
    const opts = { oppPicksLeft: leftFor(other), slot };
    out.suggestions = rankPicks(m, s, side, { ...opts, pool: side === "me" ? pool : null, limit: 10 });
    if (ph.picksLeftInTurn >= 2) out.pair = bestPair(m, s, side, out.suggestions.slice(0, 10));
    // Do outro lado: o que o oponente deve querer (ou o que você quer, se for a vez dele).
    out.threats = rankPicks(m, s, other, {
      oppPicksLeft: leftFor(side),
      slot: s.picks[other].length + 1,
      pool: other === "me" ? pool : null,
      limit: 6,
    });
  }
  if (ph.phase === "postban" || ph.phase === "result") out.postban = postbanAnalysis(m, s);
  return out;
}

/** Lista de heróis para o seletor (todos do site, com estatísticas quando houver). */
export function heroCatalog(m) {
  const codes = new Set<any>([...m.names.keys(), ...m.heroes.keys()]);
  return [...codes].map((c) => heroInfo(m, c)).sort((a, b) => (b.presence ?? -1) - (a.presence ?? -1) || a.name.localeCompare(b.name));
}
