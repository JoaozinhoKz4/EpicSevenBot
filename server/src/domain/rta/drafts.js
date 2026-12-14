// Histórico de drafts de RTA: quando o simulador chega no resultado, o draft vira um registro da conta.
import crypto from "node:crypto";

/** Chave do draft (mesmos pré-bans, picks e pós-bans = mesmo draft). */
export const draftKey = (state) =>
  crypto.createHash("sha1").update(JSON.stringify([state.first, state.prebans, state.picks, state.postban])).digest("hex").slice(0, 16);

/** Resumo para salvar a partir da resposta do recommend; null se o draft ainda não acabou. */
export function draftSummary(rec, season) {
  if (rec?.phase !== "result" || !rec.state) return null;
  const s = rec.state;
  const me = s.picks?.me || [];
  const opp = s.picks?.opp || [];
  if (me.length < 5 || opp.length < 5) return null;
  return {
    key: draftKey(s),
    season: season || null,
    first: s.first,
    prebans: s.prebans,
    picks: s.picks,
    postban: s.postban,
    myFinal: me.filter((c) => c !== s.postban?.opp),
    oppFinal: opp.filter((c) => c !== s.postban?.me),
    winProb: typeof rec.winProb === "number" ? rec.winProb : null,
  };
}

/** Estatística dos seus drafts: por herói pickado, quantas vezes e quantas vitórias (dos que têm resultado). */
export function draftStats(drafts) {
  const heroes = new Map();
  let wins = 0;
  let decided = 0;
  for (const d of drafts) {
    if (d.result === "win" || d.result === "loss") {
      decided++;
      if (d.result === "win") wins++;
    }
    for (const code of d.picks?.me || []) {
      const h = heroes.get(code) || { code, picks: 0, wins: 0, losses: 0, postbanned: 0 };
      h.picks++;
      if (d.postban?.opp === code) h.postbanned++;
      else if (d.result === "win") h.wins++;
      else if (d.result === "loss") h.losses++;
      heroes.set(code, h);
    }
  }
  return {
    total: drafts.length,
    decided,
    wins,
    winRate: decided ? wins / decided : null,
    heroes: [...heroes.values()].sort((a, b) => b.picks - a.picks || b.wins - a.wins),
  };
}
