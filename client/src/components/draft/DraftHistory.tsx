import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../constants";
import { ProgressBar } from "../../ui";

const fmt = (d) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const pct = (x) => (x == null ? "—" : `${Math.round(x * 100)}%`);
const json = (method, body) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Mini({ code, heroes, banned, onClick, title }: any) {
  const name = heroes.get(code)?.name || code;
  return (
    <img
      className={`dh-ico ${banned ? "ban" : ""} ${onClick ? "click" : ""}`}
      src={`/api/icon/${code}`}
      alt={name}
      title={title || `${name}${banned ? " (pós-ban)" : ""}`}
      loading="lazy"
      onClick={onClick}
    />
  );
}

/** Marcar o resultado do draft que acabou de terminar (fica no histórico da conta). */
export function DraftResult({ draft, onChange }: any) {
  if (!draft) return null;
  const set = (result) => api(`/api/rta/drafts/${draft.id}`, json("PATCH", { result: draft.result === result ? null : result }))
    .then((r) => onChange?.(r.draft)).catch(() => {});
  return (
    <div className="row dh-result">
      <span className="muted small">Draft salvo no seu histórico. Como foi a partida? (dá para marcar depois em "Meus drafts")</span>
      <button className={draft.result === "win" ? "on win" : ""} onClick={() => set("win")}>✓ Venci</button>
      <button className={draft.result === "loss" ? "on loss" : ""} onClick={() => set("loss")}>✗ Perdi</button>
    </div>
  );
}

/** Busca de herói por nome: mostra até 10 opções e chama onPick com o código. */
function HeroSearch({ heroes, onPick, exclude }: any) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = norm(q);
    if (!t) return [];
    return [...heroes.values()].filter((h) => !exclude.has(h.code) && norm(h.name).includes(t)).slice(0, 10);
  }, [q, heroes, exclude]);
  const pick = (code) => { onPick(code); setQ(""); };
  return (
    <div className="dh-search">
      <input
        value={q}
        placeholder="Buscar herói pelo nome (Enter escolhe o primeiro)…"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && list[0]) pick(list[0].code); }}
      />
      {list.length > 0 && (
        <div className="dh-suggest">
          {list.map((h) => (
            <button key={h.code} type="button" onClick={() => pick(h.code)} title={h.name}>
              <img className="dh-ico" src={`/api/icon/${h.code}`} alt="" loading="lazy" /> {h.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Registrar uma partida que não passou pelo simulador: os dois times, pós-bans e resultado. */
function MatchForm({ heroes, onSaved, onCancel }: any) {
  const [side, setSide] = useState("me");
  const [picks, setPicks] = useState({ me: [], opp: [] });
  // postban.me = herói do oponente que eu bani; postban.opp = herói meu que o oponente baniu.
  const [postban, setPostban] = useState({ me: null, opp: null });
  const [first, setFirst] = useState("me");
  const [result, setResult] = useState(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const used = useMemo(() => new Set([...picks.me, ...picks.opp]), [picks]);

  const add = (code) => {
    if (picks[side].length >= 5) return;
    const next = { ...picks, [side]: [...picks[side], code] };
    setPicks(next);
    if (side === "me" && next.me.length >= 5 && next.opp.length < 5) setSide("opp");
  };
  const remove = (s, code) => {
    setPicks((p) => ({ ...p, [s]: p[s].filter((c) => c !== code) }));
    setPostban((b) => ({ me: b.me === code ? null : b.me, opp: b.opp === code ? null : b.opp }));
  };
  const toggleBan = (s, code) => {
    const key = s === "me" ? "opp" : "me";
    setPostban((b) => ({ ...b, [key]: b[key] === code ? null : code }));
  };
  const save = () => {
    setBusy(true);
    setError("");
    api("/api/rta/drafts", json("POST", { picks, postban, first, result, note }))
      .then(() => onSaved())
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  };

  const team = (s, label) => {
    const banKey = s === "me" ? "opp" : "me";
    return (
      <div className={`dh-form-team ${side === s ? "active" : ""}`} onClick={() => setSide(s)}>
        <div className="small muted">{label} ({picks[s].length}/5){side === s ? " · adicionando aqui" : ""}</div>
        <div className="dh-team">
          {picks[s].map((c) => (
            <span key={c} className="dh-slot">
              <Mini code={c} heroes={heroes} banned={postban[banKey] === c} onClick={(e) => { e.stopPropagation(); toggleBan(s, c); }}
                title={`${heroes.get(c)?.name || c}: clique para marcar ou desmarcar o pós-ban`} />
              <button type="button" className="dh-x" title="Tirar" onClick={(e) => { e.stopPropagation(); remove(s, c); }}>×</button>
            </span>
          ))}
          {!picks[s].length && <span className="muted small">Clique aqui e busque os heróis.</span>}
        </div>
      </div>
    );
  };

  return (
    <div className="dh-form">
      <div className="dh-form-teams">
        {team("me", "Meu time")}
        <span className="dh-vs muted">vs</span>
        {team("opp", "Oponente")}
      </div>
      <HeroSearch heroes={heroes} onPick={add} exclude={used} />
      <p className="muted small">Clique no ícone de um herói para marcar o pós-ban (no seu time, o que o oponente baniu; no dele, o que você baniu).</p>
      <div className="row">
        <label className="small">1º pick
          <select value={first} onChange={(e) => setFirst(e.target.value)}>
            <option value="me">Eu</option>
            <option value="opp">Oponente</option>
          </select>
        </label>
        <button type="button" className={result === "win" ? "on win" : ""} onClick={() => setResult(result === "win" ? null : "win")}>✓ Venci</button>
        <button type="button" className={result === "loss" ? "on loss" : ""} onClick={() => setResult(result === "loss" ? null : "loss")}>✗ Perdi</button>
        <input className="grow" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nota (opcional)" />
      </div>
      {error && <p className="err">{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy || !picks.me.length || !picks.opp.length} onClick={save}>Salvar partida</button>
        <button onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  );
}

/** Tabela de win rate por herói: os seus picks ou os heróis do oponente que você enfrentou. */
function HeroTable({ stats, heroes }: any) {
  const [mode, setMode] = useState("mine");
  const [min, setMin] = useState(1);
  const [sort, setSort] = useState("games");
  const rows = useMemo(() => {
    const decided = (h) => h.wins + h.losses;
    const list = (mode === "mine" ? stats.heroes : stats.against) || [];
    return list
      .filter((h) => (min <= 1 ? true : decided(h) >= min))
      .sort((a, b) => {
        if (sort === "wr") return (b.winRate ?? -1) - (a.winRate ?? -1) || decided(b) - decided(a);
        if (sort === "wrAsc") return (a.winRate ?? 2) - (b.winRate ?? 2) || decided(b) - decided(a);
        return b.games - a.games || b.wins - a.wins;
      });
  }, [stats, mode, min, sort]);

  return (
    <div className="dh-table-wrap">
      <div className="row">
        <div className="seg">
          <button className={mode === "mine" ? "on" : ""} onClick={() => setMode("mine")}>Meus heróis</button>
          <button className={mode === "against" ? "on" : ""} onClick={() => setMode("against")}>Contra (heróis do oponente)</button>
        </div>
        <label className="small">Mínimo de partidas com resultado
          <select value={min} onChange={(e) => setMin(Number(e.target.value))}>
            {[1, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="small">Ordem
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="games">Mais jogados</option>
            <option value="wr">Maior win rate</option>
            <option value="wrAsc">Menor win rate</option>
          </select>
        </label>
      </div>
      <p className="muted small">
        {mode === "mine"
          ? "Seu win rate com cada herói que você pickou. Herói que levou pós-ban não jogou, então conta só na coluna de pós-bans."
          : "Seu win rate nas partidas em que o oponente tinha o herói em campo (depois do seu pós-ban)."}
      </p>
      {!rows.length ? <p className="muted small">Nada com esse filtro ainda.</p> : (
        <table className="dh-table">
          <thead>
            <tr>
              <th>Herói</th><th>Jogos</th><th>V</th><th>D</th><th>Sem resultado</th>{mode === "mine" && <th>Pós-ban</th>}<th>Win rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((h) => (
              <tr key={h.code}>
                <td><span className="dh-hero"><Mini code={h.code} heroes={heroes} /> {heroes.get(h.code)?.name || h.name || h.code}</span></td>
                <td>{h.games}</td>
                <td className="good">{h.wins}</td>
                <td className="bad">{h.losses}</td>
                <td className="muted">{h.pending || ""}</td>
                {mode === "mine" && <td className="muted">{h.postbanned || ""}</td>}
                <td>
                  <ProgressBar className="dh-bar" size="xs" tone={h.winRate >= 0.5 ? "good" : "bad"} value={(h.winRate ?? 0) * 100} label="Taxa de vitória" />
                  <b>{pct(h.winRate)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Histórico de partidas de RTA da conta: resultado de cada uma, win rate geral e por herói. */
export default function DraftHistory({ heroes, refreshKey }: any) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState("all");
  const [season, setSeason] = useState("");
  const [view, setView] = useState("list");

  const load = useCallback(() => {
    const q = season ? `?season=${encodeURIComponent(season)}` : "";
    return api(`/api/rta/drafts${q}`).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, [season]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const patch = (id, body) => api(`/api/rta/drafts/${id}`, json("PATCH", body)).then(load).catch((e) => setError(e.message));
  const remove = (id) => {
    if (!window.confirm("Apagar esta partida do histórico?")) return;
    api(`/api/rta/drafts/${id}`, { method: "DELETE" }).then(load).catch((e) => setError(e.message));
  };
  const editNote = (d) => {
    const note = window.prompt("Nota da partida:", d.note || "");
    if (note !== null) patch(d.id, { note });
  };

  const st = data?.stats;
  const drafts = (data?.drafts || []).filter((d) => filter === "all" || (filter === "pending" ? !d.result : d.result === filter));

  return (
    <section className="dh">
      <div className="row">
        <h2 className="grow">Minhas partidas {st ? <span className="muted small">({st.total})</span> : null}</h2>
        {st?.decided > 0 && <span className="small"><b className="good">{st.wins}V</b> <b className="bad">{st.losses}D</b> · win rate <b>{pct(st.winRate)}</b></span>}
        <button onClick={() => { setAdding((x) => !x); setOpen(true); }}>{adding ? "Fechar" : "+ Registrar partida"}</button>
        <button onClick={() => setOpen((x) => !x)}>{open ? "Esconder" : "Mostrar"}</button>
      </div>
      <p className="muted small">
        Cada draft que chega no resultado entra aqui sozinho, e você também pode registrar uma partida jogada fora do simulador.
        Marque venci ou perdi quando a partida acabar (ou depois) para ver o seu win rate geral e com cada herói.
      </p>
      {st?.pending > 0 && (
        <p className="dh-pending small">
          {st.pending === 1 ? "1 partida está sem resultado." : `${st.pending} partidas estão sem resultado.`}{" "}
          <button className="linkish" onClick={() => { setOpen(true); setView("list"); setFilter("pending"); }}>Marcar agora</button>
        </p>
      )}
      {error && <p className="err">{error}</p>}
      {adding && <MatchForm heroes={heroes} onCancel={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
      {open && (
        <>
          <div className="row">
            <div className="seg">
              <button className={view === "list" ? "on" : ""} onClick={() => setView("list")}>Partidas</button>
              <button className={view === "heroes" ? "on" : ""} onClick={() => setView("heroes")}>Win rate por herói</button>
            </div>
            {data?.seasons?.length > 1 && (
              <label className="small">Temporada
                <select value={season} onChange={(e) => setSeason(e.target.value)}>
                  <option value="">Todas</option>
                  {data.seasons.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
            )}
            {st?.calibration && (
              <span className="muted small grow" title="Média da chance prevista pelo simulador no fim do draft, comparada com o seu resultado real nessas partidas">
                Previsto pelo simulador: {pct(st.calibration.predicted)} · real: {pct(st.calibration.actual)} ({st.calibration.games} partidas)
              </span>
            )}
          </div>

          {view === "heroes" && st && <HeroTable stats={st} heroes={heroes} />}

          {view === "list" && (
            <>
              <div className="seg small">
                {[["all", "Todas"], ["pending", "Sem resultado"], ["win", "Vitórias"], ["loss", "Derrotas"]].map(([k, label]) => (
                  <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{label}</button>
                ))}
              </div>
              {!drafts.length && <p className="muted small">{filter === "all" ? "Nenhuma partida registrada ainda." : "Nenhuma partida com esse filtro."}</p>}
              <div className="dh-list">
                {drafts.map((d) => (
                  <div key={d.id} className={`dh-row ${d.result || "pending"}`}>
                    <span className="dh-date small muted">{fmt(d.createdAt)}<br />{d.first === "me" ? "1º pick: eu" : "1º pick: oponente"}</span>
                    <span className="dh-team">{d.picks.me.map((c) => <Mini key={c} code={c} heroes={heroes} banned={d.postban?.opp === c} />)}</span>
                    <span className="dh-vs muted">vs</span>
                    <span className="dh-team">{d.picks.opp.map((c) => <Mini key={c} code={c} heroes={heroes} banned={d.postban?.me === c} />)}</span>
                    <span className="dh-prob small" title="Chance estimada pelo simulador no fim do draft">{d.winProb != null ? `${Math.round(d.winProb)}%` : ""}</span>
                    <span className="dh-actions">
                      <button className={d.result === "win" ? "on win" : ""} onClick={() => patch(d.id, { result: d.result === "win" ? null : "win" })} title="Venci">✓</button>
                      <button className={d.result === "loss" ? "on loss" : ""} onClick={() => patch(d.id, { result: d.result === "loss" ? null : "loss" })} title="Perdi">✗</button>
                      <button onClick={() => editNote(d)} title={d.note ? `Nota: ${d.note}` : "Escrever nota"}>📝</button>
                      <button onClick={() => remove(d.id)} title="Apagar do histórico">🗑</button>
                    </span>
                    {d.note && <span className="dh-note small muted">{d.note}</span>}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
