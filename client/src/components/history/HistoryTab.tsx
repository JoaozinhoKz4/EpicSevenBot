// Histórico de builds: cada gear.txt importado com login vira uma foto datada da conta.
// Menu de heróis à esquerda; à direita, as builds do herói ao longo do tempo, com o que fazer
// para voltar cada uma no jogo (onde cada peça está hoje).
import { useEffect, useMemo, useRef, useState } from "react";
import { PCT_STATS, SET_PT, SLOT_PT, STATS, STAT_PT, api, fmt } from "../../constants";
import { SetIcon, SlotIcon, StatIcon } from "../Icons";
import { openManualGear } from "../ManualGear";
import PieceFix from "./PieceFix";

const FOUR = new Set(["attack", "speed", "destruction", "lifesteal", "counter", "rage", "revenge", "injury", "protection", "reversal", "riposte", "warfare", "weakening"]);
const SEL_KEY = "e7history-hero";

const dateTxt = (iso, withTime = false) =>
  iso ? new Date(iso).toLocaleString("pt-BR", withTime
    ? { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "2-digit", month: "2-digit", year: "numeric" }) : "–";
const val = (k, v) => (PCT_STATS.has(k) ? `${Math.round(v)}%` : Math.round(v));

function activeSets(items) {
  const counts: Record<string, number> = {};
  for (const it of items) counts[it.set] = (counts[it.set] || 0) + 1;
  return Object.entries(counts)
    .map(([set, n]) => ({ set, times: Math.floor(n / (FOUR.has(set) ? 4 : 2)) }))
    .filter((s) => s.times > 0)
    .sort((a, b) => Number(FOUR.has(b.set)) - Number(FOUR.has(a.set)));
}

const STATUS = {
  here: { cls: "ok", txt: () => "Já está nele" },
  other: { cls: "warn", txt: (it) => `Hoje em: ${it.owner}` },
  free: { cls: "free", txt: () => "Solto no inventário" },
  gone: { cls: "bad", txt: () => "Não existe mais" },
};

function periodTitle(p) {
  if (p.current) return "Build atual";
  return p.from === p.to ? `Em ${dateTxt(p.from)}` : `De ${dateTxt(p.from)} até ${dateTxt(p.to)}`;
}

function Delta({ k, now, then }: any) {
  if (now == null || then == null) return null;
  const d = Math.round(then) - Math.round(now);
  if (!d) return null;
  return <span className={`h-delta ${d > 0 ? "up" : "down"}`} title={`Comparado com a build atual (${fmt(k, now)})`}>{d > 0 ? "+" : ""}{d}{PCT_STATS.has(k) ? "%" : ""}</span>;
}

/** Etiquetas de origem da peça: corrigida na leitura, ajustada por você ou do gear manual. */
function PieceFlags({ it }: any) {
  const out = [];
  if (it.manual) out.push(<span key="m" className="h-flag man" title="Peça digitada no gear manual">gear manual</span>);
  else if (it.fixed) out.push(<span key="f" className="h-flag fix" title="Você ajustou esta peça">✎ ajustada</span>);
  else if (it.noLevel || it.autoFix?.length) {
    const what = [it.noLevel && "nível 0", it.autoFix?.includes("main") && "principal zerado", it.autoFix?.includes("slot") && "sem slot", it.autoFix?.includes("set") && "set novo"].filter(Boolean).join(", ");
    out.push(<span key="a" className="h-flag warn" title={`O gear.txt trouxe esta peça com ${what}. O bot corrigiu o que deu; confira no jogo e ajuste se precisar.`}>⚠ conferir</span>);
  }
  return out;
}

function Period({ p, now, nowSlots, code, onChanged }: any) {
  const [open, setOpen] = useState(p.current);
  const [fixing, setFixing] = useState(null);
  const sets = activeSets(p.items);
  const toSwap = p.items.filter((it) => !it.sameAsNow);
  const gone = p.items.filter((it) => it.status === "gone").length;
  // Slots vazios nesta build que hoje têm peça: é preciso tirar a peça atual.
  const toRemove = p.missing.filter((s) => nowSlots.has(s)).length;
  const changes = toSwap.length + toRemove;
  return (
    <div className={`h-period ${p.current ? "current" : ""} ${open ? "open" : ""}`}>
      <button className="h-period-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="h-dot" aria-hidden="true" />
        <span className="h-period-title">
          <b>{periodTitle(p)}</b>
          <span className="muted small">
            {p.current ? `desde ${dateTxt(p.from)}` : `${p.snaps} ${p.snaps === 1 ? "registro" : "registros"}`}
            {" · "}{p.items.length}/6 peças
            {p.manual ? " · com ajuste manual" : ""}
          </span>
        </span>
        <span className="set-chips">
          {sets.length ? sets.map((s) => (
            <span key={s.set} className="set-chip" title={SET_PT[s.set]}>
              <SetIcon set={s.set} size={20} />{SET_PT[s.set] || s.set}{s.times > 1 ? ` ×${s.times}` : ""}
            </span>
          )) : <span className="muted small">{p.items.length ? "sem set completo" : "sem equipamento"}</span>}
        </span>
        <span className="grow" />
        {!p.current && p.items.length > 0 && (
          <span className={`h-restore ${gone ? "bad" : toSwap.length ? "" : "ok"}`}>
            {changes ? `${changes} ${changes === 1 ? "troca" : "trocas"}${gone ? ` · ${gone} não existe mais` : ""}` : "igual à atual"}
          </span>
        )}
        <span className="h-caret" aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>
      {p.stats && (
        <div className="h-stats">
          {STATS.map((s) => (
            <span key={s} className="stat-pill" title={STAT_PT[s]}>
              <StatIcon stat={s} size={14} />{fmt(s, p.stats[s])}
              {!p.current && <Delta k={s} now={now?.[s]} then={p.stats[s]} />}
            </span>
          ))}
        </div>
      )}
      {open && (
        <div className="h-items">
          {p.items.map((it) => {
            const st = STATUS[it.status];
            return (
              <div key={it.id} className={`item h-item ${it.changed ? "changed" : ""} ${p.current ? "" : `st-${st.cls}`}`}>
                <div className="slot">
                  <SlotIcon slot={it.slot} />{SLOT_PT[it.slot]}
                  <span className="muted small">+{it.enhance} · nv {it.level || "?"}</span>
                  {it.changed && <span className="h-new" title="Peça diferente da build anterior">trocou</span>}
                </div>
                <div className="h-flags"><PieceFlags it={it} /></div>
                <div className="set"><SetIcon set={it.set} size={18} />{SET_PT[it.set] || it.set}{it.rank ? <span className="muted small"> · {it.rank}</span> : null}</div>
                <div className="main"><StatIcon stat={it.main.type} />{STAT_PT[it.main.type]} {val(it.main.type, it.main.value)}</div>
                <ul className="subs">
                  {Object.entries(it.subs).map(([k, v]) => <li key={k}><StatIcon stat={k} size={14} />{STAT_PT[k]} {val(k, v)}</li>)}
                </ul>
                {p.current && (
                  it.manual
                    ? <button className="linkish small h-adjust" onClick={() => openManualGear(code)}>Editar no gear manual</button>
                    : <button className="linkish small h-adjust" onClick={() => setFixing(it.id)}>{it.fixed ? "Mudar ajuste" : "Ajustar peça"}</button>
                )}
                {!p.current && (
                  <div className={`h-status ${st.cls}`}>
                    {st.txt(it)}
                    {it.nowEnhance != null && <span className="muted"> · hoje +{it.nowEnhance}</span>}
                  </div>
                )}
              </div>
            );
          })}
          {fixing && (
            <PieceFix id={fixing} onCancel={() => setFixing(null)} onDone={(g) => { setFixing(null); onChanged(g); }} />
          )}
          {p.missing.map((s) => (
            <div key={s} className="item h-item empty">
              <div className="slot"><SlotIcon slot={s} />{SLOT_PT[s]}</div>
              <div className="muted small">{!p.current && nowSlots.has(s) ? "vazio nesta build: tire a peça atual" : "vazio"}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function HeroTimeline({ id, refreshKey, onChanged }: any) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!id) return;
    let alive = true;
    setError("");
    api(`/api/history/hero/${encodeURIComponent(id)}`).then((d) => alive && setData(d)).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [id, refreshKey]);
  if (!id) return <p className="muted">Escolha um herói na lista para ver as builds dele ao longo do tempo.</p>;
  if (error) return <p className="err">{error}</p>;
  if (!data || data.hero.id !== id) return <p className="muted small"><span className="spinner" /> Carregando...</p>;
  const cur = data.periods.find((p) => p.current);
  const now = cur?.stats;
  const nowSlots = new Set((cur?.items || []).map((it) => it.slot));
  const withGear = data.periods.filter((p) => p.items.length);
  return (
    <>
      <div className="h-hero-head">
        {data.hero.icon && <img src={data.hero.icon} alt="" width={56} height={56} className="h-hero-ico" />}
        <div>
          <h2>{data.hero.name}{data.hero.stars ? <span className="muted small"> · {data.hero.stars}★</span> : null}</h2>
          <p className="muted small">
            {withGear.length} {withGear.length === 1 ? "build registrada" : "builds registradas"} · último registro em {dateTxt(data.latestDate, true)}
          </p>
        </div>
        <span className="grow" />
        {data.hero.code && (
          <button onClick={() => openManualGear(data.hero.code)} title="Cadastrar ou mudar à mão a build atual deste herói (fica registrada no histórico)">✎ Gear manual</button>
        )}
      </div>
      <p className="muted small h-help">
        Para voltar uma build antiga no jogo, abra a build e procure cada peça pelo set, status principal e substatus.
        A etiqueta embaixo de cada peça diz onde ela está hoje. Peça com “⚠ conferir” veio incompleta do gear.txt:
        use “Ajustar peça” na build atual para corrigir; o ajuste vale daqui para frente e no histórico.
        {" "}Os status somam o gear com {data.extrasLabel ? <b>{data.extrasLabel}</b> : "a base do herói"} (artefato e imprint não vêm no gear.txt).
      </p>
      <div className="h-timeline">
        {data.periods.map((p) => <Period key={`${p.from}-${p.current}`} p={p} now={now} nowSlots={nowSlots} code={data.hero.code} onChanged={onChanged} />)}
      </div>
    </>
  );
}

function Uploads({ snapshots, onChange }: any) {
  const input = useRef(null);
  const [date, setDate] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState(null);

  function pick(f) {
    if (!f) return;
    setFile(f);
    const d = new Date(f.lastModified - new Date().getTimezoneOffset() * 60000);
    setDate(d.toISOString().slice(0, 16));
    setMsg("");
  }
  async function send() {
    setBusy(true);
    try {
      const r = await api("/api/history/import", {
        method: "POST",
        body: await file.arrayBuffer(),
        headers: { "X-File-Name": encodeURIComponent(file.name), "X-File-Date": String(new Date(date).getTime()), "Content-Type": "application/octet-stream" },
      });
      setMsg(r.duplicate ? `Esse arquivo já está no histórico (${dateTxt(r.entry.date, true)}).` : "✓ Arquivo antigo adicionado ao histórico.");
      setFile(null);
      onChange();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id) {
    await api(`/api/history/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
    setConfirm(null);
    onChange();
  }

  return (
    <section className="h-uploads">
      <h2>Registros <span className="muted small">({snapshots.length})</span></h2>
      <ul className="h-snaps">
        {snapshots.map((s, i) => (
          <li key={s.id}>
            <span className="h-snap-date">{dateTxt(s.date, true)}{i === 0 && <span className="badge">mais recente</span>}</span>
            <span className="muted small">
              {s.kind === "manual" ? <><b className="h-kind">✎ {s.note || "Ajuste manual"}</b> · </> : s.kind === "import" ? "arquivo antigo · " : ""}
              {s.file} · {s.items} itens · {s.geared} heróis equipados
            </span>
            {confirm === s.id ? (
              <span className="h-confirm">Excluir? <button className="linkish" onClick={() => remove(s.id)}>Sim</button> <button className="linkish" onClick={() => setConfirm(null)}>Não</button></span>
            ) : (
              <button className="icon" title="Excluir esta importação do histórico" onClick={() => setConfirm(s.id)}>✕</button>
            )}
          </li>
        ))}
        {!snapshots.length && <li className="muted small">Nenhuma importação ainda. Importe o gear.txt pelo botão do cabeçalho.</li>}
      </ul>
      <details className="h-old">
        <summary>Adicionar um gear.txt antigo</summary>
        <p className="muted small">Tem exports antigos do Fribbels? Eles entram no histórico com a data que você escolher, sem trocar o gear atual.</p>
        <div className="row">
          <button onClick={() => input.current?.click()}>{file ? file.name : "Escolher arquivo"}</button>
          <input ref={input} type="file" accept=".txt,.json" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />
          {file && <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} title="Data do export" />}
          {file && <button className="primary" disabled={busy || !date} onClick={send}>{busy ? "Enviando..." : "Adicionar"}</button>}
        </div>
        {msg && <p className="small">{msg}</p>}
      </details>
    </section>
  );
}

export default function HistoryTab({ active, gear, onGear }: any) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [sel, setSel] = useState(() => { try { return localStorage.getItem(SEL_KEY) || null; } catch { return null; } });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!active) return;
    api("/api/history").then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, [active, gear, tick]);

  useEffect(() => {
    try { if (sel) localStorage.setItem(SEL_KEY, sel); } catch { /* sem armazenamento */ }
  }, [sel]);

  const heroes = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.heroes || []).filter((h) => (all || h.builds > 0) && (!term || h.name.toLowerCase().includes(term)));
  }, [data, q, all]);

  useEffect(() => {
    if (data && (!sel || !data.heroes.some((h) => h.id === sel)) && heroes[0]) setSel(heroes[0].id);
  }, [data, heroes, sel]);

  if (error) return <main className="history"><p className="err">{error}</p></main>;
  if (!data) return <main className="history"><p className="muted"><span className="spinner" /> Carregando o histórico...</p></main>;

  return (
    <>
      <p className="sub tab-sub">Cada gear.txt importado fica guardado com a data. Veja a build de cada herói ao longo do tempo e volte uma build antiga no jogo.</p>
      <main className="history">
        <div className="h-left">
          <section className="h-menu pane">
            <h2>Heróis</h2>
            <input className="h-search" placeholder="Buscar herói..." value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="small muted h-all"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Mostrar heróis que nunca tiveram gear</label>
            <ul className="h-list">
              {heroes.map((h) => (
                <li key={h.id}>
                  <button className={sel === h.id ? "on" : ""} onClick={() => setSel(h.id)}>
                    {h.icon ? <img src={h.icon} alt="" width={34} height={34} loading="lazy" /> : <span className="h-noico" />}
                    <span className="h-list-txt">
                      <b>{h.name}</b>
                      <span className="muted small">
                        {h.builds} {h.builds === 1 ? "build" : "builds"}{h.builds > 1 ? ` · mudou em ${dateTxt(h.lastChange)}` : ""}
                        {!h.inLatest ? " · fora da última importação" : ""}
                      </span>
                    </span>
                    {h.toCheck > 0 && <span className="h-check" title={`${h.toCheck} peça(s) da build atual vieram incompletas do gear.txt: confira e ajuste`}>⚠ {h.toCheck}</span>}
                    {h.manual && <span className="h-man" title="Tem gear manual">✎</span>}
                    {h.builds > 1 && <span className="h-count" title="Builds diferentes registradas">{h.builds}</span>}
                  </button>
                </li>
              ))}
              {!heroes.length && <li className="muted small">{data.snapshots.length ? "Nenhum herói encontrado." : "Importe um gear.txt para começar o histórico."}</li>}
            </ul>
          </section>
          <Uploads snapshots={data.snapshots} onChange={() => setTick((t) => t + 1)} />
        </div>
        <section className="h-right pane">
          <HeroTimeline id={sel} refreshKey={`${tick}-${data.snapshots[0]?.id}`} onChanged={(g) => { if (g) onGear?.(g); setTick((t) => t + 1); }} />
        </section>
      </main>
    </>
  );
}
