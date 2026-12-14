import { useCallback, useEffect, useState } from "react";
import { api } from "../../constants.js";

const fmt = (d) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const pct = (x) => (x == null ? "—" : `${Math.round(x * 100)}%`);

function Mini({ code, heroes, banned }) {
  const h = heroes.get(code);
  return <img className={`dh-ico ${banned ? "ban" : ""}`} src={`/api/icon/${code}`} alt={h?.name || code} title={`${h?.name || code}${banned ? " (pós-ban)" : ""}`} loading="lazy" />;
}

/** Marcar o resultado do draft que acabou de terminar (fica no histórico da conta). */
export function DraftResult({ draft, onChange }) {
  if (!draft) return null;
  const set = (result) => api(`/api/rta/drafts/${draft.id}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ result: draft.result === result ? null : result }),
  }).then((r) => onChange?.(r.draft)).catch(() => {});
  return (
    <div className="row dh-result">
      <span className="muted small">Draft salvo no seu histórico. Como foi a partida?</span>
      <button className={draft.result === "win" ? "on win" : ""} onClick={() => set("win")}>✓ Venci</button>
      <button className={draft.result === "loss" ? "on loss" : ""} onClick={() => set("loss")}>✗ Perdi</button>
    </div>
  );
}

/** Histórico de drafts da conta: picks de cada draft, resultado e os heróis que você mais pickou. */
export default function DraftHistory({ heroes, refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const load = useCallback(() => api("/api/rta/drafts").then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load, refreshKey]);

  const patch = (id, body) => api(`/api/rta/drafts/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(load).catch((e) => setError(e.message));
  const remove = (id) => api(`/api/rta/drafts/${id}`, { method: "DELETE" }).then(load).catch((e) => setError(e.message));

  const drafts = data?.drafts || [];
  const st = data?.stats;
  return (
    <section className="dh">
      <div className="row">
        <h2 className="grow">Meus drafts {st ? <span className="muted small">({st.total})</span> : null}</h2>
        {st?.decided > 0 && <span className="muted small">{st.wins} vitórias em {st.decided} com resultado ({pct(st.winRate)})</span>}
        <button onClick={() => setOpen((x) => !x)}>{open ? "Esconder" : "Mostrar"}</button>
      </div>
      <p className="muted small">Cada draft que chega no resultado entra aqui sozinho. Marque se venceu ou perdeu para ver o seu aproveitamento por herói.</p>
      {error && <p className="err">{error}</p>}
      {open && (
        <>
          {st?.heroes?.length > 0 && (
            <div className="dh-heroes">
              {st.heroes.slice(0, 12).map((h) => (
                <span key={h.code} className="dh-hero" title={`${h.name}: ${h.picks} picks, ${h.wins} vitórias, ${h.losses} derrotas, ${h.postbanned} pós-bans`}>
                  <img className="dh-ico" src={`/api/icon/${h.code}`} alt="" loading="lazy" />
                  <b>{h.picks}</b>
                  {h.wins + h.losses > 0 && <span className="muted small">{Math.round((h.wins / (h.wins + h.losses)) * 100)}%</span>}
                </span>
              ))}
            </div>
          )}
          {!drafts.length && <p className="muted small">Nenhum draft concluído ainda.</p>}
          <div className="dh-list">
            {drafts.map((d) => (
              <div key={d.id} className={`dh-row ${d.result || ""}`}>
                <span className="dh-date small muted">{fmt(d.createdAt)}<br />{d.first === "me" ? "1º pick: eu" : "1º pick: oponente"}</span>
                <span className="dh-team">{d.picks.me.map((c) => <Mini key={c} code={c} heroes={heroes} banned={d.postban?.opp === c} />)}</span>
                <span className="dh-vs muted">vs</span>
                <span className="dh-team">{d.picks.opp.map((c) => <Mini key={c} code={c} heroes={heroes} banned={d.postban?.me === c} />)}</span>
                <span className="dh-prob small" title="Chance estimada pelo modelo no fim do draft">{d.winProb != null ? `${Math.round(d.winProb)}%` : ""}</span>
                <span className="dh-actions">
                  <button className={d.result === "win" ? "on win" : ""} onClick={() => patch(d.id, { result: d.result === "win" ? null : "win" })} title="Venci">✓</button>
                  <button className={d.result === "loss" ? "on loss" : ""} onClick={() => patch(d.id, { result: d.result === "loss" ? null : "loss" })} title="Perdi">✗</button>
                  <button onClick={() => remove(d.id)} title="Apagar do histórico">🗑</button>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
