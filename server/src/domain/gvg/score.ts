// Nota de GvG por herói (0 a 100), a partir dos mesmos dados da aba GvG:
//  - Defesa: em quantas lutas o herói estava na defesa (top 50 + defesas rastreadas), em % de
//    todas as lutas do relatório, com bônus pela taxa de segurar.
//  - Ataque: em quantas lutas ele estava num time que atacou essas defesas (soluções com dados),
//    pesadas pela taxa de vitória, mais as soluções da comunidade e relatos.
//  - Nota de GvG: "ou" das duas, 1 - (1 - defesa)(1 - ataque).
const DEF_FULL = 12; // % das lutas em defesa que já vale nota máxima
const ATK_FULL = 12; // % das lutas de ataque (com vitória) que já vale nota máxima
const CURVE = 0.6;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const curve = (x, full) => Math.pow(clamp(x / full, 0, 1), CURVE);
const r1 = (x) => Math.round(x * 10) / 10;

export function gvgScores(gvg) {
  const out = new Map<any, any>();
  if (!gvg?.defenses?.length) return out;
  const get = (code) => {
    if (!out.has(code))
      out.set(code, { def: 0, defHolds: 0, defTeams: 0, bestDef: null, atk: 0, atkWins: 0, atkTeams: 0, community: 0, bestAtk: null });
    return out.get(code);
  };
  let defTotal = 0;
  let atkTotal = 0;
  for (const d of gvg.defenses) {
    const b = d.battles || 0;
    defTotal += b;
    for (const h of d.heroes) {
      if (!h.code || !b) continue;
      const e = get(h.code);
      e.def += b;
      e.defHolds += d.holds || 0;
      e.defTeams++;
      if (!e.bestDef || b > e.bestDef.battles) e.bestDef = { battles: b, rank: d.rank, team: d.heroes.map((x) => x.name).join(", ") };
    }
    for (const c of [...(d.counters || []), ...(d.reports || [])]) {
      const n = c.battles ?? c.w + c.l;
      atkTotal += n;
      for (const h of c.heroes) {
        if (!h.code || !n) continue;
        const e = get(h.code);
        e.atk += n;
        e.atkWins += c.w || 0;
        e.atkTeams++;
        if (!e.bestAtk || n > e.bestAtk.battles)
          e.bestAtk = { battles: n, rate: c.w / Math.max(1, n), vs: d.heroes.map((x) => x.name).join(", ") };
      }
    }
    for (const c of d.community || []) for (const h of c.heroes) if (h.code) get(h.code).community++;
  }
  for (const [code, e] of out) {
    const defPct = defTotal ? (100 * e.def) / defTotal : 0;
    const holdRate = e.def ? e.defHolds / e.def : 0;
    const atkPct = atkTotal ? (100 * e.atk) / atkTotal : 0;
    const winRate = e.atk ? e.atkWins / e.atk : 0;
    const defScore = curve(defPct, DEF_FULL) * clamp(1 + (holdRate - 0.08) * 2, 0.9, 1.15);
    const atkScore = Math.max(curve(atkPct * clamp(winRate / 0.85, 0.5, 1.1), ATK_FULL), Math.min(0.5, e.community * 0.15));
    const score = 100 * clamp(1 - (1 - clamp(defScore, 0, 1)) * (1 - clamp(atkScore, 0, 1)), 0, 1);
    out.set(code, {
      score: Math.round(score),
      defScore: Math.round(100 * clamp(defScore, 0, 1)),
      atkScore: Math.round(100 * clamp(atkScore, 0, 1)),
      defPct: r1(defPct),
      holdRate: r1(100 * holdRate),
      defTeams: e.defTeams,
      atkPct: r1(atkPct),
      winRate: r1(100 * winRate),
      atkTeams: e.atkTeams,
      community: e.community,
      bestDef: e.bestDef,
      bestAtk: e.bestAtk,
    });
  }
  return out;
}

/** Frases para o painel do herói. */
export function gvgReasons(g) {
  const why = [];
  if (!g) return why;
  if (g.defPct >= 0.5) {
    why.push({
      kind: "gvg",
      text: `GvG defesa: em ${g.defPct}% das lutas do relatório (${g.defTeams} defesa(s), segura ${g.holdRate}%)${g.bestDef?.rank ? `; nº ${g.bestDef.rank}: ${g.bestDef.team}` : ""}`,
    });
  }
  if (g.atkPct >= 0.5) {
    why.push({
      kind: "gvg",
      text: `GvG ataque: em ${g.atkPct}% dos ataques registrados, vitória ${g.winRate}% (${g.atkTeams} time(s))${g.bestAtk ? `; mais usado contra ${g.bestAtk.vs}` : ""}`,
    });
  } else if (g.community > 0) {
    why.push({ kind: "gvg", text: `GvG ataque: aparece em ${g.community} solução(ões) da comunidade` });
  }
  return why;
}
