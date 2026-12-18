// Histórico de drafts de RTA: quando o simulador chega no resultado, o draft vira um registro da conta.
import crypto from "node:crypto";

/** Chave do draft (mesmos pré-bans, picks e pós-bans = mesmo draft). */
export const draftKey = (state) =>
  crypto
    .createHash("sha1")
    .update(JSON.stringify([state.first, state.prebans, state.picks, state.postban]))
    .digest("hex")
    .slice(0, 16);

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

const uniq = (list) => [...new Set<any>((Array.isArray(list) ? list : []).map((c) => String(c || "").trim()).filter(Boolean))];

/**
 * Partida registrada à mão (sem passar pelo simulador): times, pós-bans e resultado.
 * Lança erro com mensagem para o usuário se faltar algo.
 */
export function manualDraft(body) {
  const me = uniq(body?.picks?.me).slice(0, 5);
  const opp = uniq(body?.picks?.opp).slice(0, 5);
  if (me.length < 1 || opp.length < 1) throw new Error("Escolha os heróis dos dois times.");
  const pbMe = body?.postban?.me && opp.includes(body.postban.me) ? body.postban.me : null; // eu banei do oponente
  const pbOpp = body?.postban?.opp && me.includes(body.postban.opp) ? body.postban.opp : null; // oponente baniu de mim
  const result = body?.result ?? null;
  if (![null, "win", "loss"].includes(result)) throw new Error("Resultado inválido.");
  const prebans = { me: uniq(body?.prebans?.me).slice(0, 2), opp: uniq(body?.prebans?.opp).slice(0, 2) };
  return {
    key: crypto.randomBytes(8).toString("hex"),
    season: body?.season || null,
    first: body?.first === "opp" ? "opp" : "me",
    prebans,
    picks: { me, opp },
    postban: { me: pbMe, opp: pbOpp },
    myFinal: me.filter((c) => c !== pbOpp),
    oppFinal: opp.filter((c) => c !== pbMe),
    winProb: null,
    result,
    note:
      String(body?.note || "")
        .trim()
        .slice(0, 1000) || null,
  };
}

const bump = (map, code) => {
  const h = map.get(code) || { code, games: 0, wins: 0, losses: 0, pending: 0, postbanned: 0, winRate: null };
  map.set(code, h);
  return h;
};
const finish = (map) =>
  [...map.values()]
    .map((h) => ({ ...h, winRate: h.wins + h.losses ? h.wins / (h.wins + h.losses) : null }))
    .sort((a, b) => b.games - a.games || b.wins - a.wins);

/**
 * Estatística dos seus drafts.
 * - heroes: os seus picks. Herói que levou pós-ban não jogou, então conta à parte (postbanned) e fica fora do win rate.
 * - against: heróis do oponente que estavam na partida (depois do seu pós-ban): seu win rate contra eles.
 * - calibration: chance média prevista pelo modelo x win rate real, nos drafts com resultado.
 */
export function draftStats(drafts) {
  const heroes = new Map<any, any>();
  const against = new Map<any, any>();
  let wins = 0;
  let decided = 0;
  let probSum = 0;
  let probN = 0;
  let probWins = 0;
  for (const d of drafts) {
    const done = d.result === "win" || d.result === "loss";
    if (done) {
      decided++;
      if (d.result === "win") wins++;
      if (typeof d.winProb === "number") {
        probSum += d.winProb;
        probN++;
        if (d.result === "win") probWins++;
      }
    }
    for (const code of d.picks?.me || []) {
      const h = bump(heroes, code);
      if (d.postban?.opp === code) {
        h.postbanned++;
        continue;
      }
      h.games++;
      if (d.result === "win") h.wins++;
      else if (d.result === "loss") h.losses++;
      else h.pending++;
    }
    for (const code of d.picks?.opp || []) {
      if (d.postban?.me === code) continue;
      const h = bump(against, code);
      h.games++;
      if (d.result === "win") h.wins++;
      else if (d.result === "loss") h.losses++;
      else h.pending++;
    }
  }
  return {
    total: drafts.length,
    decided,
    pending: drafts.length - decided,
    wins,
    losses: decided - wins,
    winRate: decided ? wins / decided : null,
    calibration: probN ? { games: probN, predicted: probSum / probN / 100, actual: probWins / probN } : null,
    heroes: finish(heroes),
    against: finish(against),
  };
}
