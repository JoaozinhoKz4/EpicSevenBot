import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, revealInPane } from "../../constants";
import SpineStage, { useAnimationsPaused } from "../SpineStage";
import { spotlight } from "../Spotlight";
import {
  DEFAULT_SETUP, ELEMENT_PT, ICON, className, elementName, PHASES, actionFor, deriveState, phaseOf, takenSet, turnText,
} from "./draftLogic";
import DraftHistory, { DraftResult } from "./DraftHistory";

const SAVE_KEY = "e7draft";

function loadSaved() {
  try {
    const v = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (v?.setup && Array.isArray(v.actions)) return v;
  } catch { /* nada salvo */ }
  return { setup: DEFAULT_SETUP, actions: [], season: "", onlyOwned: false, onlyBuilt: false };
}

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "–");
const fmtInt = (n) => (n == null ? "–" : Number(n).toLocaleString("pt-BR"));
const wpClass = (p) => (p >= 55 ? "good" : p <= 45 ? "bad" : "mid");

function Icon({ code, size = 36, dim = false }: any) {
  const [err, setErr] = useState(false);
  if (!code) return <span className="d-icon empty" style={{ width: size, height: size }} />;
  return err ? (
    <span className="d-icon empty" style={{ width: size, height: size }}>?</span>
  ) : (
    <img className={`d-icon ${dim ? "dim" : ""}`} src={ICON(code)} alt="" width={size} height={size} loading="lazy" onError={() => setErr(true)} />
  );
}

/* ---------------- Dados (temporada + atualização) ---------------- */

function DataBar({ status, info, season, setSeason, onUpdate }: any) {
  const job = status?.job;
  const cached = new Set((status?.cached || []).map((c) => c.code));
  const seasons = status?.siteSeasons?.length ? status.siteSeasons : status?.cached || [];
  const selected = season || info?.season || "";
  return (
    <section className="d-databar">
      <div className="row">
        <label>
          Temporada{" "}
          <select value={selected} onChange={(e) => setSeason(e.target.value)}>
            {!seasons.length && <option value="">(nenhuma baixada)</option>}
            {seasons.slice(0, 8).map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}{cached.has(s.code) ? "" : " (não baixada)"}
              </option>
            ))}
          </select>
        </label>
        {info && (
          <span className="muted small">
            {fmtInt(info.gamesCount)} partidas Champion+ · atualizado em {fmtDate(info.fetchedAt)}
          </span>
        )}
        <span className="grow" />
        <button disabled={job?.running} onClick={() => onUpdate(selected || null)}>
          {job?.running ? "Baixando..." : cached.has(selected) ? "Atualizar dados" : "Baixar dados"}
        </button>
      </div>
      {job?.running && (
        <div className="d-progress">
          <div style={{ width: `${job.total ? (100 * job.done) / job.total : 3}%` }} />
          <span className="small">
            {job.total ? `Baixando heróis ${job.done}/${job.total}${job.current ? ` · ${job.current}` : ""}` : "Lendo a lista de heróis..."}
          </span>
        </div>
      )}
      {!job?.running && job?.error && <p className="warn">Último download: {job.error}</p>}
    </section>
  );
}

/* ---------------- Tabuleiro ---------------- */

function Slot({ code, hero, label, tag, banned, onRemove, active, focused, onFocus }: any) {
  return (
    <div className={`d-slot ${code ? "filled" : ""} ${active ? "active" : ""} ${banned ? "banned" : ""} ${focused ? "focused" : ""}`} onClick={code ? onFocus : undefined}>
      <span className="d-slot-n">{label}</span>
      <Icon code={code} size={40} dim={banned} />
      <div className="d-slot-txt">
        <div className="d-slot-name">{code ? hero?.name || code : active ? "Escolhendo..." : "–"}</div>
        {tag && <div className="d-slot-tag">{tag}</div>}
      </div>
      {code && onRemove && (
        <button className="icon" title="Remover (e tudo depois dele)" onClick={(e) => { e.stopPropagation(); onRemove(); }}>×</button>
      )}
    </div>
  );
}

function TeamColumn({ side, s, ph, heroes, removeFrom, contrib }: any) {
  const mine = side === "me";
  const picks = s.picks[side];
  const prebans = s.prebans[side];
  const bannedHere = mine ? s.postban.opp : s.postban.me; // herói deste time que levou pós-ban
  const order = [];
  // posição de cada pick deste lado na ordem geral (1..10)
  const first = s.first === side;
  const pos = first ? [1, 4, 5, 8, 9] : [2, 3, 6, 7, 10];
  for (let i = 0; i < 5; i++) order.push(pos[i]);
  const nextIdx = ph.phase === "pick" && ph.turn === side ? picks.length : -1;
  // Palco animado: o herói clicado, ou o último escolhido.
  const [focus, setFocus] = useState(null);
  const shown = picks.includes(focus) ? focus : picks[picks.length - 1] || null;
  // Destaque animado: ao entrar um pick novo ou ao clicar num pick, o herói abre no centro e vai para o palco.
  const stageRef = useRef(null);
  const paused = useAnimationsPaused();
  const lastLen = useRef(picks.length);
  const showOff = (code) => {
    // Garante o palco visível no painel do tabuleiro antes do herói "voar" até ele.
    if (code) revealInPane(stageRef.current);
    if (code && !paused) spotlight(code, { name: heroes.get(code)?.name || code, target: () => stageRef.current });
  };
  useEffect(() => {
    if (picks.length > lastLen.current) showOff(picks[picks.length - 1]);
    lastLen.current = picks.length;
  }, [picks.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = new Map<string, number>((contrib || []).map((x) => [x.code, x.pp]));
  return (
    <div className={`d-team ${mine ? "me" : "opp"}`}>
      <h3>{mine ? "Meu time" : "Oponente"} {first && <span className="badge">1º pick</span>}</h3>
      <div className="d-stage-wrap" ref={stageRef}>
        {shown ? <SpineStage key={shown} code={shown} height={190} className="d-stage" /> : <div className="d-stage empty">{mine ? "Seus picks aparecem aqui" : "Picks do oponente"}</div>}
        {shown && <span className="d-stage-name">{heroes.get(shown)?.name || shown}</span>}
      </div>
      <div className="d-prebans">
        <span className="muted small">Pré-bans</span>
        {Array.from({ length: s.prebanCount }, (_, i) => (
          <span key={i} title={prebans[i] ? heroes.get(prebans[i])?.name || prebans[i] : "Pré-ban"} className={`d-preban ${ph.phase === "preban" && ph.turn === side && i === prebans.length ? "active" : ""}`}>
            <Icon code={prebans[i]} size={30} dim />
            {prebans[i] && (
              <button className="icon tiny" title="Remover" onClick={() => removeFrom({ type: "preban", side, code: prebans[i] })}>×</button>
            )}
          </span>
        ))}
      </div>
      {Array.from({ length: 5 }, (_, i) => {
        const code = picks[i];
        const prot = s.protectedSlot === i + 1;
        const banned = code && code === bannedHere;
        const tags = [];
        if (prot) tags.push("🛡 protegido");
        if (banned) tags.push("banido no pós-ban");
        else if (code && c.has(code)) tags.push(`${c.get(code) >= 0 ? "+" : ""}${c.get(code)} pp no time`);
        return (
          <Slot
            key={i}
            code={code}
            hero={heroes.get(code)}
            label={order[i]}
            tag={tags.join(" · ")}
            banned={banned}
            active={i === nextIdx}
            onRemove={code ? () => removeFrom({ type: "pick", side, code }) : null}
            focused={code && code === shown}
            onFocus={() => { if (code !== shown) showOff(code); setFocus(code); }}
          />
        );
      })}
    </div>
  );
}

function WinBar({ p, label }: any) {
  if (p == null) return null;
  return (
    <div className="d-winbar" title="Chance estimada pelo modelo com as estatísticas de RTA">
      <div className="d-winbar-me" style={{ width: `${p}%` }}>{p.toFixed(1)}%</div>
      <div className="d-winbar-opp">{(100 - p).toFixed(1)}%</div>
      <span className="d-winbar-label">{label}</span>
    </div>
  );
}

/* ---------------- Sugestões ---------------- */

function Reasons({ list }: any) {
  if (!list?.length) return null;
  return (
    <div className="d-reasons">
      {list.map((r, i) => (
        <span key={i} className={`d-reason ${r.kind}`}>{r.text} ({r.pp > 0 ? "+" : ""}{r.pp})</span>
      ))}
    </div>
  );
}

function SuggestionList({ items, onPick, showWin = true, owned }: any) {
  if (!items?.length) return <p className="muted small">Sem sugestões.</p>;
  return (
    <div className="d-sugs">
      {items.map((h, i) => (
        <button key={h.code} className="d-sug" onClick={() => onPick(h.code)} title="Clique para escolher">
          <span className="d-rank">{i + 1}</span>
          <Icon code={h.code} size={38} />
          <div className="d-sug-body">
            <div className="d-sug-name">
              {h.name} {owned?.has(h.code) && <span className="tick" title="Na sua conta">✓</span>}
            </div>
            <div className="muted small">
              WR {h.wr}% · pick/ban {h.presence}%{h.postbanRate != null ? ` · pós-ban ${h.postbanRate}%` : ""}
              {h.deny > 0.5 ? ` · nega ${h.deny} pp ao oponente` : ""}
            </div>
            <Reasons list={h.reasons} />
          </div>
          {showWin && h.winProb != null && <span className={`d-sug-wp pct ${wpClass(h.winProb)}`}>{h.winProb}%</span>}
        </button>
      ))}
    </div>
  );
}

function Advice({ rec, ph, s, act, owned, heroes, filterLabel }: any) {
  if (!rec) return <p className="muted small"><span className="spinner" /> Calculando...</p>;
  if (ph.phase === "preban") {
    return (
      <>
        <h4>{ph.turn === "me" ? "Sugestões de pré-ban" : "Pré-bans mais comuns (o oponente provavelmente bane um destes)"}</h4>
        <p className="muted small">O pré-ban tira o herói dos dois lados. Nota = força acima de 50% × presença no meta + taxa de pré-ban.</p>
        {filterLabel && (
          <p className="warn">
            Os pré-bans consideram todos os heróis, porque são as ameaças do meta. O filtro "{filterLabel}" passa a valer nas sugestões dos seus picks, na etapa Draft.
          </p>
        )}
        <SuggestionList items={rec.prebans} onPick={act} showWin={false} owned={owned} />
      </>
    );
  }
  if (ph.phase === "pick") {
    const meTurn = ph.turn === "me";
    return (
      <>
        <h4>{meTurn ? "Melhores picks para você agora" : "Picks mais prováveis do oponente"}</h4>
        {rec.pair && (
          <div className="d-pair">
            <span className="muted small">{meTurn ? "Melhor dupla:" : "Dupla mais forte para ele:"}</span>
            {rec.pair.codes.map((c) => <Icon key={c} code={c} size={28} />)}
            <b>{rec.pair.names.join(" + ")}</b>
            <span className={`pct ${wpClass(meTurn ? rec.pair.winProb : 100 - rec.pair.winProb)}`}>
              {meTurn ? rec.pair.winProb : (100 - rec.pair.winProb).toFixed(1)}% p/ você
            </span>
          </div>
        )}
        <SuggestionList items={rec.suggestions} onPick={act} showWin={meTurn} owned={meTurn ? owned : null} />
        <h4 className="d-sub">{meTurn ? "De olho: o que o oponente vai querer" : "Seus melhores picks depois disso"}</h4>
        <SuggestionList items={rec.threats} onPick={() => {}} showWin={!meTurn} owned={meTurn ? null : owned} />
      </>
    );
  }
  if (ph.phase === "postban" || ph.phase === "result") {
    const pb = rec.postban;
    if (!pb) return null;
    return (
      <>
        <h4>Quem banir do oponente</h4>
        <p className="muted small">
          Chance de vitória depois do pós-ban
          {s.postban.opp ? "" : `, supondo que ele bana ${heroes.get(pb.assumedOppBan)?.name || "o seu herói mais importante"}`}.
        </p>
        <div className="d-sugs">
          {pb.myOptions.map((h, i) => (
            <button key={h.code} className={`d-sug ${s.postban.me === h.code ? "chosen" : ""}`} disabled={ph.phase !== "postban" || ph.turn !== "me"} onClick={() => act(h.code)}>
              <span className="d-rank">{i + 1}</span>
              <Icon code={h.code} size={34} />
              <div className="d-sug-body"><div className="d-sug-name">{h.name}</div><div className="muted small">pós-ban histórico {h.postbanRate ?? "–"}%</div></div>
              <span className={`d-sug-wp pct ${wpClass(h.myWinProb)}`}>{h.myWinProb}%</span>
            </button>
          ))}
        </div>
        <h4 className="d-sub">Qual herói seu o oponente deve banir</h4>
        <div className="d-sugs">
          {pb.theirOptions.map((h, i) => (
            <button key={h.code} className={`d-sug ${s.postban.opp === h.code ? "chosen" : ""}`} disabled={ph.phase !== "postban" || ph.turn !== "opp"} onClick={() => act(h.code)}>
              <span className="d-rank">{i + 1}</span>
              <Icon code={h.code} size={34} />
              <div className="d-sug-body"><div className="d-sug-name">{h.name}</div><div className="muted small">pós-ban histórico {h.postbanRate ?? "–"}%</div></div>
              <span className={`d-sug-wp pct ${wpClass(h.myWinProb)}`}>{h.myWinProb}%</span>
            </button>
          ))}
        </div>
      </>
    );
  }
  return null;
}

/* ---------------- Grade de heróis ---------------- */

function HeroGrid({ list, s, ph, act, owned, onlyOwned }: any) {
  const [q, setQ] = useState("");
  const [el, setEl] = useState("");
  const [onlyMeta, setOnlyMeta] = useState(true);
  const taken = takenSet(s);
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return list.filter((h) =>
      (!query || h.name.toLowerCase().includes(query)) &&
      (!el || h.element === el) &&
      (!onlyMeta || query || h.known));
  }, [list, q, el, onlyMeta]);
  const myTurnPick = ph.phase === "pick" && ph.turn === "me";
  // Na sua vez de escolher, com o filtro ligado, a grade mostra só os heróis do filtro.
  const hideOthers = myTurnPick && onlyOwned && owned.size > 0;
  const shown = hideOthers ? filtered.filter((h) => owned.has(h.code)) : filtered;
  return (
    <section className="d-pool">
      <div className="row">
        <h2 style={{ margin: 0 }}>Heróis</h2>
        <input className="grow" placeholder="Buscar herói (nome em inglês)" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={el} onChange={(e) => setEl(e.target.value)}>
          <option value="">Todos os elementos</option>
          {[...new Set([...Object.keys(ELEMENT_PT), ...list.map((h) => h.element).filter(Boolean)])].map((k) => (
            <option key={k} value={k}>{elementName(k)}</option>
          ))}
        </select>
        <label><input type="checkbox" checked={onlyMeta} onChange={(e) => setOnlyMeta(e.target.checked)} /> Só heróis com dados</label>
      </div>
      <p className="muted small">{turnText(ph)} Clique num herói para marcar. Ordenados pela taxa de pick/ban.</p>
      <div className="d-grid pane">
        {shown.map((h) => {
          const a = actionFor(s, ph, h.code);
          const isTaken = taken.has(h.code);
          const notMine = myTurnPick && onlyOwned && owned.size > 0 && !owned.has(h.code);
          return (
            <button
              key={h.code}
              className={`d-tile ${isTaken ? "taken" : ""} ${notMine ? "notmine" : ""}`}
              disabled={!a}
              onClick={() => a && act(h.code)}
              title={`${h.name}${h.element ? ` · ${elementName(h.element)}` : ""}${h.cls ? ` · ${className(h.cls)}` : ""}${h.known ? `\nWR ${h.wr}% · pick/ban ${h.presence}% · pré-ban ${h.prebanRate}%` : "\nsem dados nesta temporada"}`}
            >
              <Icon code={h.code} size={44} dim={isTaken} />
              <span className="d-tile-name">{h.name}</span>
              {h.known && <span className={`d-tile-wr pct ${wpClass(h.wr)}`}>{h.wr}%</span>}
              {owned.has(h.code) && <span className="tick">✓</span>}
            </button>
          );
        })}
      </div>
      <p className="muted small">{shown.length} herói(s){hideOthers ? " (só os do filtro, na sua vez)" : ""}. ✓ = na sua conta (ou montado, com o filtro de montados ligado).</p>
    </section>
  );
}

/* ---------------- Aba ---------------- */

export default function DraftTab({ owned: ownedList, built: builtList = [] }: any) {
  const saved = useRef(loadSaved()).current;
  const [setup, setSetup] = useState(saved.setup);
  const [actions, setActions] = useState(saved.actions);
  const [season, setSeason] = useState(saved.season || "");
  const [onlyOwned, setOnlyOwned] = useState(saved.onlyOwned);
  const [onlyBuilt, setOnlyBuilt] = useState(Boolean(saved.onlyBuilt));
  const [status, setStatus] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [rec, setRec] = useState(null);
  const [error, setError] = useState("");
  const ownedAll = useMemo(() => new Set(ownedList), [ownedList]);
  const built = useMemo(() => new Set(builtList), [builtList]);
  const useBuilt = onlyBuilt && built.size > 0;
  // Conjunto que marca (✓) e filtra as sugestões: montados quando o filtro deles está ligado.
  const owned = useBuilt ? built : ownedAll;

  const s = useMemo(() => deriveState(setup, actions), [setup, actions]);
  const ph = useMemo(() => phaseOf(s), [s]);
  const heroes = useMemo(() => new Map((catalog?.heroes || []).map((h) => [h.code, h])), [catalog]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ setup, actions, season, onlyOwned, onlyBuilt }));
    } catch { /* armazenamento indisponível */ }
  }, [setup, actions, season, onlyOwned, onlyBuilt]);

  // Status do download (consulta a cada 1,5 s enquanto baixa).
  const refreshStatus = useCallback(() => api("/api/rta/status").then(setStatus).catch((e) => setError(e.message)), []);
  useEffect(() => { refreshStatus(); }, [refreshStatus]);
  const running = status?.job?.running;
  const lastFinished = status?.job?.running === false ? status?.cached?.map((c) => c.fetchedAt).join() : "";
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(refreshStatus, 1500);
    return () => clearInterval(t);
  }, [running, refreshStatus]);

  // Catálogo de heróis da temporada escolhida.
  useEffect(() => {
    const q = season ? `?season=${encodeURIComponent(season)}` : "";
    api(`/api/rta/heroes${q}`)
      .then((c) => { setCatalog(c); setError(""); })
      .catch((e) => { setCatalog(null); setError(e.message); });
  }, [season, lastFinished]);

  // Recomendações a cada mudança.
  useEffect(() => {
    if (!catalog) return undefined;
    let alive = true;
    setRec(null);
    api("/api/rta/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ season: catalog.season, state: s, onlyOwned: onlyOwned && ownedAll.size > 0, onlyBuilt: useBuilt }),
    })
      .then((r) => alive && setRec(r))
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [catalog, s, onlyOwned, useBuilt, ownedAll.size]);

  const act = (code) => {
    const a = actionFor(s, ph, code);
    if (a) setActions((xs) => [...xs, a]);
  };
  // Remover um herói desfaz essa ação e tudo o que veio depois (a ordem do draft depende disso).
  const removeFrom = (target) => {
    setActions((xs) => {
      const i = xs.findIndex((a) => a.type === target.type && a.side === target.side && a.code === target.code);
      return i < 0 ? xs : xs.slice(0, i);
    });
  };
  const undo = () => setActions((xs) => xs.slice(0, -1));
  const reset = () => setActions([]);
  const changeSetup = (patch) => {
    setSetup((x) => ({ ...x, ...patch }));
    setActions([]);
  };
  const update = (seasonCode) => api("/api/rta/update", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ season: seasonCode }),
  }).then((r) => setStatus(r.status)).catch((e) => setError(e.message));

  const hasCache = (status?.cached || []).length > 0;
  const winLabel = ph.phase === "result" ? "resultado final (4 x 4)" : "chance estimada agora";

  return (
    <main className="draft">
      <DataBar
        status={status}
        info={catalog}
        season={season}
        setSeason={setSeason}
        onUpdate={update}
      />

      {!catalog && (
        <section>
          {running ? (
            <p><span className="spinner" /> Baixando as estatísticas de RTA pela primeira vez. Leva cerca de 1 minuto...</p>
          ) : (
            <p className="err">{error || "Carregando..."}{!hasCache && !running && " Clique em Baixar dados."}</p>
          )}
        </section>
      )}

      {catalog && (
        <div className={`d-work ${ph.phase === "result" ? "solo" : ""}`}>
          <div className="d-main pane">
          <section>
            <div className="row">
              <label>
                Primeiro pick{" "}
                <select value={setup.first} onChange={(e) => changeSetup({ first: e.target.value })}>
                  <option value="me">Eu</option>
                  <option value="opp">Oponente</option>
                </select>
              </label>
              <label>
                Pré-bans por jogador{" "}
                <select value={setup.prebanCount} onChange={(e) => changeSetup({ prebanCount: +e.target.value })}>
                  {[0, 1, 2].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label title="Herói nessa posição não pode levar pós-ban">
                Pick protegido{" "}
                <select value={setup.protectedSlot} onChange={(e) => changeSetup({ protectedSlot: +e.target.value })}>
                  <option value={0}>nenhum</option>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}º pick de cada time</option>)}
                </select>
              </label>
              <label title={ownedAll.size ? "" : "Importe o gear.txt (botão no cabeçalho) para saber seus heróis"}>
                <input type="checkbox" disabled={!ownedAll.size || useBuilt} checked={(onlyOwned || useBuilt) && ownedAll.size > 0} onChange={(e) => setOnlyOwned(e.target.checked)} />{" "}
                Sugerir só heróis da minha conta{ownedAll.size ? ` (${ownedAll.size})` : ""}
              </label>
              <label title="Heróis com pelo menos 4 peças equipadas no seu gear atual (inclui o gear manual)">
                <input type="checkbox" disabled={!built.size} checked={useBuilt} onChange={(e) => setOnlyBuilt(e.target.checked)} />{" "}
                Só heróis montados{built.size ? ` (${built.size})` : ""}
              </label>
              <span className="grow" />
              <button disabled={!actions.length} onClick={undo}>Desfazer</button>
              <button disabled={!actions.length} onClick={reset}>Recomeçar</button>
            </div>
            {!owned.size && (
              <p className="muted small">
                Para sugerir só heróis da sua conta, importe o gear.txt pelo botão no cabeçalho uma vez. Ele fica salvo, mesmo reiniciando o bot.
              </p>
            )}
            {(onlyOwned || useBuilt) && owned.size > 0 && (
              <p className="muted small">
                {useBuilt ? "Sugerindo só heróis montados (✓). " : ""}Filtro ativo nas sugestões dos seus picks. Pré-bans e picks do oponente continuam considerando todos os heróis.
              </p>
            )}
            <div className="d-steps">
              {PHASES.map(([k, label]) => (
                <span key={k} className={`d-step ${ph.phase === k ? "on" : ""} ${PHASES.findIndex((p) => p[0] === ph.phase) > PHASES.findIndex((p) => p[0] === k) ? "done" : ""}`}>{label}</span>
              ))}
              <b className={`d-turn ${ph.turn || ""}`}>{turnText(ph)}</b>
            </div>
            <WinBar p={rec?.winProb} label={winLabel} />
            {ph.phase === "result" && <DraftResult draft={rec?.savedDraft} onChange={(d) => setRec((x) => (x ? { ...x, savedDraft: d } : x))} />}
            <div className="d-board">
              <TeamColumn side="me" s={s} ph={ph} heroes={heroes} removeFrom={removeFrom} contrib={rec?.contrib?.me} />
              <div className="d-advice">
                <Advice rec={rec} ph={ph} s={s} act={act} owned={owned} heroes={heroes}
                  filterLabel={useBuilt ? "Só heróis montados" : onlyOwned && ownedAll.size ? "Sugerir só heróis da minha conta" : ""} />
              </div>
              <TeamColumn side="opp" s={s} ph={ph} heroes={heroes} removeFrom={removeFrom} contrib={rec?.contrib?.opp} />
            </div>
            {error && <p className="err">{error}</p>}
            <p className="muted small">
              Como funciona: a chance de vitória soma a força de cada herói (win rate suavizado), a sinergia entre os parceiros
              e os confrontos contra o time inimigo, tudo a partir de partidas de RTA no rank Champion ou acima. É uma estimativa, não uma garantia.
            </p>
          </section>
          </div>
          {ph.phase !== "result" && (
            <HeroGrid list={catalog.heroes} s={s} ph={ph} act={act} owned={owned} onlyOwned={onlyOwned || useBuilt} />
          )}
        </div>
      )}
      <DraftHistory heroes={heroes} refreshKey={`${rec?.savedDraft?.id || ""}:${rec?.savedDraft?.result || ""}`} />
    </main>
  );
}
