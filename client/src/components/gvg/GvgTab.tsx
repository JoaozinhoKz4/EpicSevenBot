// Aba "GvG": defesas mais comuns da Guerra de Guildas (relatório do e7bot via E7GW),
// os times que mais as derrubam (com artefatos), suas notas de ataque e o que dá para montar
// com os heróis da conta. O botão Sync baixa os dados de novo do E7GW e do EpicSevenBuilds.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, revealInPane } from "../../constants";
import { ICON, applyMeta, elementName } from "../draft/draftLogic";
import { analyzeMatchup } from "./matchup";
import MyGvgLog from "./MyGvgLog";

const MODE_KEY = "e7gvg-modo";
const MINE_KEY = "e7gvg-so-meus";
const TAKINHA_GVG = "https://epicseven.takinhaflix.com/gvg";
const LOW_SAMPLE = 30;
const POS_PT = { Front: "Frente", Back: "Trás", Top: "Cima", Bottom: "Baixo", Left: "Esquerda", Right: "Direita", Center: "Centro" };
const SETS_PT = {
  Speed: "Velocidade", Health: "Vida", Defense: "Defesa", Attack: "Ataque", Critical: "Crítico", Hit: "Eficácia",
  Destruction: "Destruição", Lifesteal: "Vampirismo", Counter: "Contra-ataque", Resist: "Resistência", Unity: "União",
  Rage: "Fúria", Immunity: "Imunidade", Penetration: "Penetração", Revenge: "Vingança", Injury: "Ferimento",
  Protection: "Proteção", Torrent: "Torrente", Reversal: "Reversão", Riposte: "Retaliação", Warfare: "Guerra",
  Pursuit: "Perseguição", Weakening: "Enfraquecimento", Fervor: "Fervor",
};

const pct = (v, d = 1) => (v == null ? "–" : `${(v * 100).toFixed(d).replace(".", ",")}%`);
const fmtInt = (n) => (n == null ? "–" : Number(n).toLocaleString("pt-BR"));
const fmtDay = (iso) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "–");
const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "–");
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const codesOf = (team) => team.map((h) => h.code).filter(Boolean);
const keyOf = (codes) => [...codes].sort().join("+");
const haveCount = (team, owned) => team.filter((h) => h.code && owned.has(h.code)).length;
const uniqSets = (sets) => [...new Set<string>(sets || [])].map((s) => SETS_PT[s] || s).join(" + ");

function readLs(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}
function writeLs(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* armazenamento indisponível */ }
}

export function Icon({ code, size = 34, dim = false, title }: any) {
  const [err, setErr] = useState(false);
  if (!code || err) return <span className="d-icon empty" style={{ width: size, height: size }} title={title}>?</span>;
  return <img className={`d-icon ${dim ? "dim" : ""}`} src={ICON(code)} alt="" width={size} height={size} loading="lazy" title={title} onError={() => setErr(true)} />;
}

function ArtIcon({ code, size = 18 }: any) {
  const [err, setErr] = useState(false);
  if (!code || err) return <span className="g-art-ico none" style={{ width: size, height: size }}>◆</span>;
  return <img className="g-art-ico" src={`/api/artifact-icon/${encodeURIComponent(code)}`} alt="" width={size} height={size} loading="lazy" onError={() => setErr(true)} />;
}

/** Chip de artefato. `opt` vem de data.artifacts[código do herói]. */
export function ArtChip({ opt, level, compact }: any) {
  if (!opt) return null;
  const why = [
    opt.gvg ? `${opt.gvg} solução(ões) de GvG no E7GW` : null,
    opt.samuh ? `${opt.samuh} build(s) do Samuh` : null,
    opt.mine ? "o seu (editor de bônus)" : null,
  ].filter(Boolean).join(" · ");
  return (
    <span className={`g-art ${compact ? "compact" : ""} ${opt.mine ? "mine" : ""}`} title={`${opt.name}${opt.pt ? ` (${opt.pt})` : ""}${why ? `\n${why}` : ""}`}>
      <ArtIcon code={opt.code} size={compact ? 16 : 18} />
      <span className="g-art-name">{opt.name}</span>
      {level != null && <span className="g-art-lv">+{level}</span>}
    </span>
  );
}

/** Três heróis em linha. Com `owned`, apaga quem não está na conta; com `arts`, mostra o artefato sugerido. */
export function Team({ team, owned, size = 34, names = false, arts = null, chosen = null }: any) {
  const hasGear = owned && owned.size > 0;
  return (
    <span className={`g-team ${names ? "named" : ""}`}>
      {team.map((h, i) => {
        const missing = hasGear && h.code && !owned.has(h.code);
        const opts = arts?.[h.code] || [];
        const pick = chosen?.[h.code] ? opts.find((o) => o.name === chosen[h.code]) || { name: chosen[h.code], code: null, gvg: 0, samuh: 0 } : opts[0];
        return (
          <span key={`${h.name}-${i}`} className={`g-hero ${missing ? "missing" : ""}`}>
            <Icon code={h.code} size={size} dim={missing} title={`${h.name}${missing ? " (não está na sua conta)" : ""}`} />
            {names && <span className="g-hero-name">{h.name}</span>}
            {arts && pick && <ArtChip opt={pick} compact />}
          </span>
        );
      })}
    </span>
  );
}

function Have({ team, owned }: any) {
  if (!owned.size) return null;
  const n = haveCount(team, owned);
  return <span className={`g-have ${n === 3 ? "full" : n === 2 ? "two" : ""}`} title="Heróis desse time que estão na sua conta">{n}/3</span>;
}

export function RateBar({ rate, battles }: any) {
  const low = battles < LOW_SAMPLE;
  const cls = rate >= 0.95 ? "good" : rate >= 0.85 ? "mid" : "low";
  return (
    <span className={`g-rate ${low ? "lowsample" : ""}`} title={low ? "Pouca amostra: confira antes de confiar" : `${pct(rate, 2)} de vitória`}>
      <span className="g-rate-track"><span className={`g-rate-fill ${cls}`} style={{ width: `${Math.max(3, rate * 100)}%` }} /></span>
      <span className="g-rate-n">{pct(rate)}</span>
    </span>
  );
}

/** Seletor de até 3 heróis, com sugestões por nome. */
export function HeroFilter({ heroes, value, onChange, max = 3, placeholder }: any) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const byCode = useMemo(() => new Map<string, any>(heroes.map((h) => [h.code, h])), [heroes]);
  const sugg = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return heroes
      .filter((h) => !value.includes(h.code) && h.name.toLowerCase().includes(s))
      .sort((a, b) => (b.inGvg - a.inGvg) || (a.name.toLowerCase().indexOf(s) - b.name.toLowerCase().indexOf(s)) || a.name.localeCompare(b.name))
      .slice(0, 8);
  }, [heroes, q, value]);
  const add = (code) => {
    if (value.length >= max) return;
    onChange([...value, code]);
    setQ("");
  };
  return (
    <div className="g-filter">
      <div className="g-filter-box">
        {value.map((c) => (
          <span key={c} className="g-pick">
            <Icon code={c} size={22} />
            {byCode.get(c)?.name || c}
            <button className="g-x" onClick={() => onChange(value.filter((x) => x !== c))} title="Tirar">×</button>
          </span>
        ))}
        {value.length < max && (
          <input
            className="grow"
            value={q}
            placeholder={value.length ? "Mais um herói..." : placeholder}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && sugg[0]) add(sugg[0].code);
              if (e.key === "Backspace" && !q && value.length) onChange(value.slice(0, -1));
            }}
          />
        )}
      </div>
      {open && sugg.length > 0 && (
        <div className="g-sugg">
          {sugg.map((h) => (
            <button key={h.code} onMouseDown={(e) => e.preventDefault()} onClick={() => add(h.code)}>
              <Icon code={h.code} size={24} /> <span className="grow">{h.name}</span>
              {h.inGvg > 0 && <span className="muted small">{plural(h.inGvg, "defesa", "defesas")}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DefenseRow({ d, owned, selected, onSelect, extra, noteCount }: any) {
  const sols = d.counters.length + d.community.length + d.reports.length;
  return (
    <button className={`g-row ${selected ? "on" : ""}`} onClick={() => onSelect(d.id)}>
      <span className="g-rank">{d.rank ? `#${d.rank}` : "–"}</span>
      <Team team={d.heroes} owned={extra === "mine" ? owned : null} size={32} />
      <span className="g-row-nums">
        {d.battles ? (
          <>
            <span title="Batalhas contra essa defesa no relatório">{fmtInt(d.battles)} lutas</span>
            <span className={`g-hold ${d.holdRate >= 0.09 ? "hi" : ""}`} title="Quantas vezes a defesa segurou o ataque">segura {pct(d.holdRate)}</span>
          </>
        ) : (
          <span className="muted">fora do top 50{d.teams ? ` · ${plural(d.teams, "time", "times")} no E7GW` : ""}</span>
        )}
      </span>
      <span className="g-row-tags">
        {d.counters.length > 0 && <span className="g-tag" title="Times com placar registrado">{plural(d.counters.length, "ataque", "ataques")}</span>}
        {d.community.length > 0 && <span className="g-tag com" title="Soluções explicadas pela comunidade">{plural(d.community.length, "dica", "dicas")}</span>}
        {d.reports.length > 0 && <span className="g-tag rep" title="Relatos do EpicSevenBuilds">{plural(d.reports.length, "relato", "relatos")}</span>}
        {noteCount > 0 && <span className="g-tag note" title="Suas notas">📝 {noteCount}</span>}
        {!sols && !d.fetched && <span className="g-tag muted" title="Abra e clique em Buscar no E7GW">sem dados</span>}
        {extra === "enemy" && owned.size > 0 && d.counters.some((c) => haveCount(c.heroes, owned) === 3) && (
          <span className="g-tag ok" title="Você tem os 3 heróis de algum time que derruba essa defesa">dá pra atacar</span>
        )}
        {extra === "mine" && <Have team={d.heroes} owned={owned} />}
      </span>
    </button>
  );
}

/** Opções de artefato por herói de um ataque. */
export function ArtifactOptions({ team, arts, chosen, setChosen }: any) {
  return (
    <div className="g-artopts">
      {team.map((h, i) => {
        const opts = arts[h.code] || [];
        return (
          <div key={`${h.name}-${i}`} className="g-artopt">
            <div className="g-artopt-head"><Icon code={h.code} size={26} /> <b>{h.name}</b></div>
            {opts.length ? (
              <div className="g-artopt-list">
                {opts.map((o) => {
                  const on = chosen?.[h.code] === o.name;
                  const ex = o.examples?.find((e) => e.spd || e.sets?.length);
                  return (
                    <button
                      key={o.name}
                      className={`g-artopt-item ${on ? "on" : ""}`}
                      onClick={() => setChosen?.({ ...chosen, [h.code]: on ? undefined : o.name })}
                      title={setChosen ? (on ? "Tirar da nota" : "Usar esse na nota") : ""}
                    >
                      <ArtIcon code={o.code} size={22} />
                      <span className="grow">
                        <span className="g-artopt-name">{o.name}</span>
                        <span className="muted small">
                          {[o.gvg ? `GvG ×${o.gvg}` : null, o.samuh ? `Samuh ×${o.samuh}` : null, o.mine ? "★ seu" : null].filter(Boolean).join(" · ")}
                          {ex ? ` · ex.: ${ex.spd ? `${ex.spd} vel.` : ""}${ex.sets?.length ? ` ${uniqSets(ex.sets)}` : ""}` : ""}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="muted small">Sem artefato registrado para esse herói.</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function NoteCard({ n, heroesByCode, arts, owned, onDelete, showTeam }: any) {
  const team = (n.heroes || n.attack.split("+")).map((c) => heroesByCode.get(c) || { code: c, name: c });
  return (
    <div className={`g-tip g-note-card ${n.result || ""}`}>
      <div className="row">
        {showTeam && <Team team={team} owned={owned} size={28} names arts={arts} chosen={n.artifacts} />}
        <span className="grow" />
        {n.result === "win" && <span className="g-res win">✓ Venci</span>}
        {n.result === "loss" && <span className="g-res loss">✗ Perdi</span>}
        <span className="muted small">{fmtWhen(n.at)}</span>
        <button className="g-x" onClick={() => onDelete(n.id)} title="Apagar nota">×</button>
      </div>
      {!showTeam && n.artifacts && (
        <div className="g-note-arts">
          {Object.entries(n.artifacts).map(([code, name]) => (
            <span key={code} className="g-note-art"><Icon code={code} size={18} /> <ArtChip opt={(arts[code] || []).find((o) => o.name === name) || { name, code: null }} compact /></span>
          ))}
        </div>
      )}
      {n.text && <p>{n.text}</p>}
    </div>
  );
}

/** Formulário de nota: para um ataque da lista (attack) ou para um time seu (escolhe os heróis). */
/** Leitura do kit: quem countera quem, ameaças, o que fazer e o que evitar. */
export function Matchup({ attack, defense, kits }: any) {
  const m = useMemo(() => analyzeMatchup(attack, defense, kits || {}), [attack, defense, kits]);
  if (m.empty) return <p className="muted small">Sem o kit desses heróis ainda. Clique em Sync para baixar.</p>;
  const Line = ({ x, kind }: any) => (
    <li className={`g-mu-line ${kind}`}>
      <span className="g-mu-icons">
        {(kind === "threat" ? x.d : x.a).map((c) => <Icon key={c} code={c} size={22} />)}
        {x.a.length > 0 && x.d.length > 0 && <span className="g-mu-arrow">→</span>}
        {(kind === "threat" ? x.a : x.d).map((c) => <Icon key={c} code={c} size={22} />)}
      </span>
      <span>{x.text}</span>
    </li>
  );
  return (
    <div className="g-mu">
      <div className="g-mu-grid">
        <div>
          <h5>✔ Seu time countera</h5>
          {m.counters.length ? <ul>{m.counters.map((x, i) => <Line key={i} x={x} kind="good" />)}</ul> : <p className="muted small">Nenhum counter direto no kit: esse time ganha mais no dano e na velocidade.</p>}
        </div>
        <div>
          <h5>⚠ A defesa countera você</h5>
          {m.threats.length ? <ul>{m.threats.map((x, i) => <Line key={i} x={x} kind="threat" />)}</ul> : <p className="muted small">Nada no kit da defesa pega seu time em cheio.</p>}
        </div>
      </div>
      {m.focus && (
        <p className="g-mu-focus">
          <Icon code={m.focus.code} size={26} /> <b>Mate primeiro: {m.focus.name}</b> <span className="muted small">({m.focus.why.join(", ")})</span>
        </p>
      )}
      <div className="g-mu-grid">
        {m.do.length > 0 && (
          <div>
            <h5>O que fazer</h5>
            <ul className="g-mu-plain">{m.do.map((t, i) => <li key={i}>{t}</li>)}</ul>
          </div>
        )}
        {m.avoid.length > 0 && (
          <div>
            <h5>O que evitar</h5>
            <ul className="g-mu-plain avoid">{m.avoid.map((t, i) => <li key={i}>{t}</li>)}</ul>
          </div>
        )}
      </div>
      <p className="muted small g-note">
        Leitura automática do kit (buffs, debuffs e efeitos de cada skill no EpicSevenBuilds), não da luta: confira com o placar e as notas.
        {m.missing.length > 0 && ` Sem kit: ${m.missing.join(", ")}.`}
      </p>
    </div>
  );
}

/** Botão que abre a leitura do kit embaixo de um time (dicas e relatos). */
export function MatchupToggle({ attack, defense, kits }: any) {
  const [open, setOpen] = useState(false);
  const m = useMemo(() => analyzeMatchup(attack, defense, kits || {}), [attack, defense, kits]);
  if (m.empty) return null;
  return (
    <div className="g-mu-toggle">
      <button className="g-link" onClick={() => setOpen(!open)}>
        ⚔ Quem countera quem <span className="good">✔{m.counters.length}</span> <span className="bad">⚠{m.threats.length}</span> {open ? "▴" : "▾"}
      </button>
      {open && <Matchup attack={attack} defense={defense} kits={kits} />}
    </div>
  );
}

function NoteForm({ defId, attack, pickHeroes, arts, onSaved, onCancel, defense, kits }: any) {
  const [heroes, setHeroes] = useState([]);
  const [text, setText] = useState("");
  const [result, setResult] = useState(null);
  const [chosen, setChosen] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const own = !attack;
  const team = own ? heroes.map((c) => pickHeroes.find((h) => h.code === c) || { code: c, name: c }) : attack.heroes;
  async function save() {
    setBusy(true);
    setErr("");
    try {
      const artifacts = Object.fromEntries(Object.entries(chosen).filter(([, v]) => v));
      const r = await api("/api/gvg/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ defId, attack: attack?.key, heroes: own ? heroes : undefined, text, result, artifacts }),
      });
      onSaved(r.notes);
      setText("");
      setResult(null);
      setChosen({});
      setHeroes([]);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="g-noteform">
      {own && <HeroFilter heroes={pickHeroes} value={heroes} onChange={setHeroes} placeholder="Os 3 heróis do seu ataque (nome em inglês)" />}
      {team.length === 3 && (
        <>
          <p className="muted small g-note">Artefatos sugeridos (clique para guardar na nota o que você usou):</p>
          <ArtifactOptions team={team} arts={arts} chosen={chosen} setChosen={setChosen} />
          {own && defense && (
            <>
              <p className="muted small g-note">Esse time contra a defesa, pelo kit:</p>
              <Matchup attack={team} defense={defense} kits={kits} />
            </>
          )}
        </>
      )}
      <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ordem das skills, velocidades, quem cortar primeiro, o que deu errado..." />
      <div className="row">
        <button className={`g-resbtn ${result === "win" ? "on win" : ""}`} onClick={() => setResult(result === "win" ? null : "win")}>✓ Venci</button>
        <button className={`g-resbtn ${result === "loss" ? "on loss" : ""}`} onClick={() => setResult(result === "loss" ? null : "loss")}>✗ Perdi</button>
        <span className="grow" />
        {onCancel && <button onClick={onCancel}>Cancelar</button>}
        <button className="primary" disabled={busy || (own && heroes.length < 3) || (!text.trim() && !result)} onClick={save}>
          {busy ? "Salvando..." : "Salvar nota"}
        </button>
      </div>
      {err && <p className="err small">{err}</p>}
    </div>
  );
}

function CounterRow({ c, d, owned, arts, kits, notes, open, onToggle, pickHeroes, heroesByCode, onNotes, onDeleteNote }: any) {
  const can = owned.size && haveCount(c.heroes, owned) === 3;
  const mine = notes.filter((n) => n.attack === c.key);
  const wins = mine.filter((n) => n.result === "win").length;
  const losses = mine.filter((n) => n.result === "loss").length;
  const mu = useMemo(() => analyzeMatchup(c.heroes, d.heroes, kits || {}), [c.heroes, d.heroes, kits]);
  return (
    <div className={`g-counter-wrap ${open ? "open" : ""}`}>
      <button className={`g-counter ${can ? "can" : ""}`} onClick={onToggle} title={open ? "Fechar" : "Ver quem countera quem, artefatos e notas"}>
        <Team team={c.heroes} owned={owned} size={36} names arts={arts} />
        <span className="g-wl" title="Vitórias – derrotas do ataque">{fmtInt(c.w)}–{fmtInt(c.l)}</span>
        <RateBar rate={c.rate} battles={c.battles} />
        <span className="g-counter-side">
          <Have team={c.heroes} owned={owned} />
          {!mu.empty && (
            <span className="g-tag mu" title={`Pelo kit: ${mu.counters.length} counter(s) do seu time, ${mu.threats.length} ameaça(s) da defesa`}>
              <span className="good">✔{mu.counters.length}</span> <span className="bad">⚠{mu.threats.length}</span>
            </span>
          )}
          {mine.length > 0 && <span className="g-tag note" title={`Suas notas: ${wins} vitória(s), ${losses} derrota(s)`}>📝 {mine.length}</span>}
          <span className="g-caret">{open ? "▴" : "▾"}</span>
        </span>
      </button>
      {open && (
        <div className="g-counter-more">
          <h4>Quem countera quem</h4>
          <Matchup attack={c.heroes} defense={d.heroes} kits={kits} />
          <h4>Artefatos</h4>
          <ArtifactOptions team={c.heroes} arts={arts} />
          <h4>Suas notas desse ataque</h4>
          {mine.map((n) => (
            <NoteCard key={n.id} n={n} heroesByCode={heroesByCode} arts={arts} owned={owned} onDelete={onDeleteNote} />
          ))}
          <NoteForm defId={d.id} attack={c} pickHeroes={pickHeroes} arts={arts} kits={kits} onSaved={onNotes} />
        </div>
      )}
    </div>
  );
}

function CounterTable({ d, counters, owned, onlyMine, ...rest }: any) {
  const [open, setOpen] = useState(null);
  useEffect(() => setOpen(null), [d.id]);
  const list = onlyMine && owned.size ? counters.filter((c) => haveCount(c.heroes, owned) === 3) : counters;
  if (!list.length) {
    return <p className="muted small">{onlyMine && counters.length ? "Nenhum desses times dá para montar com a sua conta." : "Sem placar registrado."}</p>;
  }
  return (
    <div className="g-counters">
      {list.map((c) => (
        <CounterRow key={c.key} c={c} d={d} owned={owned} open={open === c.key} onToggle={() => setOpen(open === c.key ? null : c.key)} {...rest} />
      ))}
    </div>
  );
}

function CommunityCard({ c, owned, arts, defense, kits }: any) {
  return (
    <div className="g-tip">
      <div className="row">
        {c.loadout?.length ? (
          <div className="g-loadout">
            {c.loadout.map((l, i) => (
              <div key={i} className="g-load">
                <Icon code={l.code} size={30} dim={owned.size > 0 && l.code && !owned.has(l.code)} />
                <span className="g-load-txt">
                  <b>{l.name}</b>
                  <span className="muted small">
                    {[l.position ? POS_PT[l.position] || l.position : null, l.spd ? `${l.spd} vel.` : null, l.sets?.length ? uniqSets(l.sets) : null].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {l.artifact && <ArtChip opt={(arts[l.code] || []).find((o) => o.name === l.artifact.name) || { name: l.artifact.name, code: l.artifact.code }} level={l.artifact.level} />}
              </div>
            ))}
          </div>
        ) : (
          <Team team={c.heroes} owned={owned} size={32} names arts={arts} />
        )}
        <span className="grow" />
        <Have team={c.heroes} owned={owned} />
      </div>
      {c.tip && <p>{c.tip}</p>}
      {(c.author || c.date) && <p className="muted small g-by">{[c.author, c.date ? fmtDay(c.date) : null].filter(Boolean).join(" · ")}</p>}
      {defense && <MatchupToggle attack={c.heroes} defense={defense} kits={kits} />}
    </div>
  );
}

function DefenseDetail({ d, data, owned, onlyMine, setOnlyMine, onSelect, pickHeroes, heroesByCode, notes, onNotes, onLookup, lookingUp }: any) {
  const [adding, setAdding] = useState(false);
  useEffect(() => setAdding(false), [d?.id]);
  const similar = useMemo(() => {
    if (!d) return [];
    const mine = new Set(codesOf(d.heroes));
    return data.defenses
      .filter((x) => x.id !== d.id && codesOf(x.heroes).filter((c) => mine.has(c)).length >= 2)
      .filter((x) => x.counters.length || x.community.length)
      .slice(0, 6);
  }, [d, data]);
  const delNote = useCallback(async (id) => {
    const r = await api(`/api/gvg/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
    onNotes(r.notes);
  }, [onNotes]);

  if (!d) return <div className="g-empty muted">Escolha uma defesa na lista para ver os times que a derrubam.</div>;
  const arts = data.artifacts || {};
  const defNotes = notes.filter((n) => n.defId === d.id);
  const listed = new Set([...d.counters.map((c) => c.key)]);
  const ownNotes = defNotes.filter((n) => !listed.has(n.attack));
  const nothing = !d.counters.length && !d.community.length && !d.reports.length;
  const shared = { owned, arts, kits: data.kits, notes: defNotes, pickHeroes, heroesByCode, onNotes, onDeleteNote: delNote };
  return (
    <div className="g-detail">
      <div className="g-detail-head">
        <Team team={d.heroes} owned={owned} size={60} names />
        <div className="g-detail-stats">
          {d.rank ? <span className="chip">Top 50: <b>#{d.rank}</b></span> : <span className="chip">Fora do top 50</span>}
          {d.battles != null && <span className="chip">Lutas: <b>{fmtInt(d.battles)}</b></span>}
          {d.holdRate != null && <span className="chip" title="Defesas que seguraram o ataque">Segurou: <b>{pct(d.holdRate)}</b> ({fmtInt(d.holds)})</span>}
          {d.bestRate != null && !d.battles && <span className="chip">Melhor ataque: <b>{pct(d.bestRate)}</b></span>}
          {owned.size > 0 && <span className="chip">Você tem: <b>{haveCount(d.heroes, owned)}/3</b></span>}
        </div>
        <div className="row g-links">
          <a className="g-link" href={d.url} target="_blank" rel="noreferrer">Ver no E7GW ↗</a>
          <a className="g-link" href={TAKINHA_GVG} target="_blank" rel="noreferrer">Relatos no EpicSevenBuilds ↗</a>
          <button className="g-link" disabled={lookingUp} onClick={() => onLookup(d.heroes.map((h) => h.name))} title="Baixa só essa defesa do E7GW agora">
            {lookingUp ? <><span className="spinner" /> Buscando...</> : "↻ Buscar essa defesa no E7GW"}
          </button>
        </div>
      </div>

      {nothing && (
        <p className="warn">
          {d.fetched ? "O E7GW não tem times registrados para essa defesa." : "Essa defesa ainda não foi baixada. Clique em “Buscar essa defesa no E7GW”."}
        </p>
      )}

      {d.counters.length > 0 && (
        <section className="g-block">
          <div className="row">
            <h3 className="grow">Times que derrubam essa defesa</h3>
            {owned.size > 0 && (
              <label className="small"><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Só os que eu consigo montar</label>
            )}
          </div>
          <p className="muted small g-note">
            Placar real de Guerra de Guildas (relatório do e7bot{d.captured ? ` de ${fmtDay(d.captured)}` : ""}), dos mais usados para os menos.
            Embaixo de cada herói vai o artefato mais usado. Clique num time para ver as outras opções de artefato e anotar como foi.
          </p>
          <CounterTable d={d} counters={d.counters} onlyMine={onlyMine} {...shared} />
        </section>
      )}

      <section className="g-block">
        <div className="row">
          <h3 className="grow">Suas notas{ownNotes.length ? ` (${ownNotes.length})` : ""}</h3>
          {!adding && <button onClick={() => setAdding(true)}>+ Adicionar meu ataque</button>}
        </div>
        {!ownNotes.length && !adding && (
          <p className="muted small g-note">Anote um ataque que você usou contra essa defesa (time, artefatos, ordem das skills). Notas de um time da lista ficam dentro dele.</p>
        )}
        <div className="g-tips">
          {ownNotes.map((n) => (
            <NoteCard key={n.id} n={n} heroesByCode={heroesByCode} arts={arts} owned={owned} onDelete={delNote} showTeam />
          ))}
        </div>
        {adding && <NoteForm defId={d.id} defense={d.heroes} kits={data.kits} pickHeroes={pickHeroes} arts={arts} onSaved={(n) => { onNotes(n); setAdding(false); }} onCancel={() => setAdding(false)} />}
      </section>

      {d.community.length > 0 && (
        <section className="g-block">
          <h3>Dicas da comunidade (E7GW)</h3>
          <div className="g-tips">
            {d.community.map((c) => <CommunityCard key={c.id} c={c} owned={owned} arts={arts} defense={d.heroes} kits={data.kits} />)}
          </div>
        </section>
      )}

      {d.reports.length > 0 && (
        <section className="g-block">
          <h3>Relatos do EpicSevenBuilds</h3>
          <p className="muted small g-note">Lutas contadas por jogadores no site. Poucas amostras: use como pista, não como regra.</p>
          <div className="g-counters">
            {d.reports.map((r) => (
              <div key={r.key} className="g-counter static">
                <Team team={r.heroes} owned={owned} size={32} names arts={arts} />
                <span className="g-wl">{fmtInt(r.w)}–{fmtInt(r.l)}</span>
                <RateBar rate={r.rate} battles={r.battles} />
                <Have team={r.heroes} owned={owned} />
                {r.notes && <p className="g-rep-note small">{r.notes}</p>}
                <div className="g-rep-mu"><MatchupToggle attack={r.heroes} defense={d.heroes} kits={data.kits} /></div>
              </div>
            ))}
          </div>
        </section>
      )}

      {similar.length > 0 && (
        <section className="g-block">
          <h3>Defesas parecidas (2 heróis iguais)</h3>
          <p className="muted small g-note">O mesmo núcleo costuma cair para os mesmos times. Clique para abrir.</p>
          <div className="g-similar">
            {similar.map((s) => (
              <button key={s.id} className="g-sim" onClick={() => onSelect(s.id)}>
                <Team team={s.heroes} size={28} />
                <span className="g-sim-best">
                  {s.counters[0] ? (
                    <>
                      <Team team={s.counters[0].heroes} owned={owned} size={24} />
                      <span className="small">{pct(s.counters[0].rate)}</span>
                    </>
                  ) : (
                    <span className="muted small">{plural(s.community.length, "dica", "dicas")}</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function AttackerDetail({ attacker, data, owned, onSelect }: any) {
  if (!attacker) return <div className="g-empty muted">Escolha um atacante para ver os times e as defesas que ele derruba.</div>;
  const rows = [];
  for (const d of data.defenses) {
    for (const c of d.counters) if (codesOf(c.heroes).includes(attacker.code)) rows.push({ d, c });
  }
  rows.sort((a, b) => b.c.battles - a.c.battles);
  const opts = data.artifacts?.[attacker.code] || [];
  return (
    <div className="g-detail">
      <div className="g-detail-head">
        <span className="g-team named"><span className="g-hero"><Icon code={attacker.code} size={60} /><span className="g-hero-name">{attacker.name}</span></span></span>
        <div className="g-detail-stats">
          <span className="chip">Vitórias: <b>{fmtInt(attacker.w)}</b></span>
          <span className="chip">Aproveitamento: <b>{pct(attacker.rate)}</b></span>
          <span className="chip">Defesas derrubadas: <b>{attacker.defs}</b></span>
          {owned.size > 0 && <span className="chip">{owned.has(attacker.code) ? "✓ Na sua conta" : "Não está na sua conta"}</span>}
        </div>
      </div>
      {opts.length > 0 && (
        <section className="g-block">
          <h3>Artefatos</h3>
          <ArtifactOptions team={[{ code: attacker.code, name: attacker.name }]} arts={data.artifacts} />
        </section>
      )}
      <section className="g-block">
        <h3>Times com {attacker.name}</h3>
        <div className="g-counters">
          {rows.map(({ d, c }, i) => (
            <div key={i} className={`g-counter vs ${owned.size && haveCount(c.heroes, owned) === 3 ? "can" : ""}`}>
              <Team team={c.heroes} owned={owned} size={34} />
              <span className="g-vs">contra</span>
              <button className="g-vs-def" onClick={() => onSelect(d.id)} title="Abrir essa defesa"><Team team={d.heroes} size={28} /></button>
              <span className="g-wl">{fmtInt(c.w)}–{fmtInt(c.l)}</span>
              <RateBar rate={c.rate} battles={c.battles} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/** Barra de dados + botão Sync (E7GW e EpicSevenBuilds), com progresso. */
function SyncBar({ data, sync, onSync }: any) {
  const running = sync?.running;
  const pctDone = sync?.total ? Math.round((sync.done / sync.total) * 100) : 0;
  return (
    <div className="g-syncbar">
      <span className="g-sync-info small">
        {data.fromSync ? (
          <>Relatório do e7bot de <b>{fmtDay(data.report)}</b> · sincronizado em {fmtWhen(data.syncedAt)}</>
        ) : (
          <>Cópia que veio com o bot (relatório de {fmtDay(data.report)}). Clique em Sync para baixar o mais novo.</>
        )}
      </span>
      <span className="grow" />
      {running && (
        <span className="g-sync-prog small" title={sync.step}>
          <span className="g-sync-track"><span style={{ width: `${pctDone}%` }} /></span>
          {sync.done}/{sync.total || "?"} · {sync.step}
        </span>
      )}
      {!running && sync?.error && <span className="err small" title={sync.error}>Sync falhou: {sync.error}</span>}
      {!running && !sync?.error && sync?.warnings?.length > 0 && <span className="warn small">{sync.warnings.join(" · ")}</span>}
      {!running && (sync?.heroes?.added?.length > 0 || sync?.heroes?.elements?.length > 0) && (
        <span className="small" style={{ color: "var(--good)" }} title="A lista de heróis e tipos foi atualizada no Sync">
          {sync.heroes.added.length > 0 && <>Heróis novos: {sync.heroes.added.join(", ")}. </>}
          {sync.heroes.elements.length > 0 && <>Tipo novo: {sync.heroes.elements.map(elementName).join(", ")}.</>}
        </span>
      )}
      <button className="primary g-syncbtn" disabled={running} onClick={onSync} title="Atualiza a lista de heróis e tipos (Fribbels, EpicSevenBuilds e E7GW) e baixa de novo as defesas e ataques do E7GW e os relatos do EpicSevenBuilds (leva cerca de 1 minuto)">
        {running ? <><span className="spinner" /> Sincronizando...</> : "⟳ Sync"}
      </button>
    </div>
  );
}

export default function GvgTab({ gear }: any) {
  const [data, setData] = useState(null);
  const [notes, setNotes] = useState([]);
  const [sync, setSync] = useState(null);
  const [allHeroes, setAllHeroes] = useState([]);
  const [error, setError] = useState("");
  const [mode, setMode] = useState(() => readLs(MODE_KEY, "enemy"));
  const [filter, setFilter] = useState([]);
  const [sort, setSort] = useState("battles");
  const [sel, setSel] = useState(null);
  const [attSel, setAttSel] = useState(null);
  const [onlyMine, setOnlyMine] = useState(() => readLs(MINE_KEY, false));
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupErr, setLookupErr] = useState("");
  const detailRef = useRef(null);
  const owned = useMemo(() => new Set(gear?.owned || []), [gear]);

  const applyPayload = useCallback((p) => {
    const { notes: n, sync: s, ...rest } = p;
    setData(rest);
    setNotes(n || []);
    if (s) setSync(s);
  }, []);
  const reload = useCallback(() => api("/api/gvg").then(applyPayload).catch((e) => setError(e.message)), [applyPayload]);

  useEffect(() => {
    reload();
    api("/api/heroes").then(setAllHeroes).catch(() => {});
  }, [reload]);
  useEffect(() => writeLs(MODE_KEY, mode), [mode]);
  useEffect(() => writeLs(MINE_KEY, onlyMine), [onlyMine]);

  // Enquanto o Sync roda, acompanha o progresso; ao terminar, recarrega os dados.
  useEffect(() => {
    if (!sync?.running) return undefined;
    const t = setInterval(async () => {
      try {
        const s = await api("/api/gvg/sync");
        setSync(s);
        if (!s.running) {
          clearInterval(t);
          reload();
          api("/api/meta").then(applyMeta).catch(() => {}); // tipos novos que o Sync trouxe
        }
      } catch { /* tenta de novo */ }
    }, 1500);
    return () => clearInterval(t);
  }, [sync?.running, reload]);

  async function startSync() {
    try {
      const r = await api("/api/gvg/sync", { method: "POST" });
      setSync(r.status);
    } catch (e) {
      setSync({ running: false, error: e.message });
    }
  }

  async function lookup(names) {
    setLookingUp(true);
    setLookupErr("");
    try {
      const r = await api("/api/gvg/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ names }) });
      applyPayload(r);
      if (r.id) {
        setSel(r.id);
        setFilter([]);
      }
    } catch (e) {
      setLookupErr(e.message);
    } finally {
      setLookingUp(false);
    }
  }

  // Heróis para os filtros: todos do jogo, com os que aparecem em defesas primeiro.
  const pickHeroes = useMemo(() => {
    const count = new Map();
    for (const d of data?.defenses || []) for (const c of codesOf(d.heroes)) count.set(c, (count.get(c) || 0) + 1);
    return allHeroes.map((h) => ({ code: h.code, name: h.name, inGvg: count.get(h.code) || 0 }));
  }, [allHeroes, data]);
  const heroesByCode = useMemo(() => new Map(allHeroes.map((h) => [h.code, { code: h.code, name: h.name }])), [allHeroes]);

  const notesByDef = useMemo(() => {
    const m = new Map();
    for (const n of notes) m.set(n.defId, (m.get(n.defId) || 0) + 1);
    return m;
  }, [notes]);

  const enemyList = useMemo(() => {
    if (!data) return { exact: [], near: [] };
    const sols = (d) => d.counters.length + d.community.length + d.reports.length;
    const sorted = [...data.defenses].sort((a, b) => {
      if (sort === "hold") return (b.holdRate ?? -1) - (a.holdRate ?? -1) || (a.rank ?? 999) - (b.rank ?? 999);
      if (sort === "counters") return sols(b) - sols(a) || (a.rank ?? 999) - (b.rank ?? 999);
      if (sort === "notes") return (notesByDef.get(b.id) || 0) - (notesByDef.get(a.id) || 0) || (a.rank ?? 999) - (b.rank ?? 999);
      return (a.rank ?? 999) - (b.rank ?? 999) || (b.teams ?? 0) - (a.teams ?? 0);
    });
    if (!filter.length) return { exact: sorted, near: [] };
    const hits = (d) => codesOf(d.heroes).filter((c) => filter.includes(c)).length;
    const exact = sorted.filter((d) => hits(d) === filter.length);
    const near = filter.length >= 2 ? sorted.filter((d) => hits(d) === filter.length - 1) : [];
    return { exact, near };
  }, [data, filter, sort, notesByDef]);

  const mineList = useMemo(() => {
    if (!data) return { full: [], one: [] };
    const top = data.defenses.filter((d) => d.battles);
    const byHold = (a, b) => b.holdRate - a.holdRate;
    return {
      full: top.filter((d) => haveCount(d.heroes, owned) === 3).sort(byHold),
      one: top.filter((d) => haveCount(d.heroes, owned) === 2).sort(byHold),
    };
  }, [data, owned]);

  const attackers = useMemo(() => {
    if (!data) return [];
    const m = new Map();
    for (const d of data.defenses) {
      for (const c of d.counters) {
        for (const h of c.heroes) {
          if (!h.code) continue;
          const a = m.get(h.code) || { code: h.code, name: h.name, w: 0, l: 0, defIds: new Set() };
          a.w += c.w;
          a.l += c.l;
          a.defIds.add(d.id);
          m.set(h.code, a);
        }
      }
    }
    return [...m.values()]
      .map((a) => ({ ...a, defs: a.defIds.size, rate: a.w / Math.max(1, a.w + a.l) }))
      .sort((a, b) => b.w - a.w);
  }, [data]);

  const selected = data?.defenses.find((d) => d.id === sel) || null;
  const attacker = attackers.find((a) => a.code === attSel) || null;

  function openDefense(id) {
    setSel(id);
    setLookupErr("");
    if (mode === "attackers" || mode === "log") setMode("enemy");
    setTimeout(() => {
      const el = detailRef.current;
      if (!el) return;
      if (el.scrollHeight > el.clientHeight) el.scrollTo({ top: 0, behavior: "smooth" });
      else revealInPane(el, { align: "start" });
    }, 30);
  }

  useEffect(() => {
    if (!data || sel) return;
    setSel(data.defenses[0]?.id || null);
  }, [data, sel]);

  if (error) return <main className="gvg"><section><p className="err">{error}</p></section></main>;
  if (!data) return <main className="gvg"><section><p className="muted"><span className="spinner" /> Carregando dados de GvG...</p></section></main>;

  const hasGear = owned.size > 0;
  const filterNames = filter.map((c) => heroesByCode.get(c)?.name).filter(Boolean);
  const topCount = data.defenses.filter((d) => d.rank).length;
  return (
    <main className="gvg">
      <SyncBar data={data} sync={sync} onSync={startSync} />
      <div className="g-board">
        <aside className="g-side">
          <div className="g-modes">
            <button className={mode === "enemy" ? "on" : ""} onClick={() => setMode("enemy")} title="Achar os times que derrubam uma defesa">⚔ Atacar</button>
            <button className={mode === "mine" ? "on" : ""} onClick={() => setMode("mine")} title="Defesas fortes que você consegue montar">🛡 Minha defesa</button>
            <button className={mode === "attackers" ? "on" : ""} onClick={() => setMode("attackers")} title="Heróis que mais vencem no ataque">★ Atacantes</button>
            <button className={mode === "log" ? "on" : ""} onClick={() => setMode("log")} title="Suas defesas e seus ataques registrados">📒 Meu histórico</button>
          </div>

          {mode === "enemy" && (
            <>
              <div className="g-side-top">
                <HeroFilter heroes={pickHeroes} value={filter} onChange={setFilter} placeholder="Heróis da torre inimiga (nome em inglês)" />
                <div className="row">
                  <select value={sort} onChange={(e) => setSort(e.target.value)} title="Ordem da lista">
                    <option value="battles">Mais enfrentadas</option>
                    <option value="hold">Mais difíceis (segura mais)</option>
                    <option value="counters">Com mais times registrados</option>
                    <option value="notes">Com minhas notas</option>
                  </select>
                  <span className="muted small">{enemyList.exact.length} defesa(s) · top 50 + {data.defenses.length - topCount} outras</span>
                </div>
              </div>
              <div className="g-list pane">
                {enemyList.exact.map((d) => (
                  <DefenseRow key={d.id} d={d} owned={owned} selected={d.id === sel} onSelect={openDefense} extra="enemy" noteCount={notesByDef.get(d.id) || 0} />
                ))}
                {filter.length === 3 && !enemyList.exact.length && (
                  <div className="g-lookup">
                    <p className="muted small">Essa defesa não está na lista.</p>
                    <button className="primary" disabled={lookingUp || filterNames.length < 3} onClick={() => lookup(filterNames)}>
                      {lookingUp ? <><span className="spinner" /> Buscando...</> : "Buscar esse trio no E7GW"}
                    </button>
                    {lookupErr && <p className="err small">{lookupErr}</p>}
                  </div>
                )}
                {filter.length > 0 && filter.length < 3 && !enemyList.exact.length && <p className="muted small">Nenhuma defesa com esses heróis.</p>}
                {enemyList.near.length > 0 && (
                  <>
                    <p className="muted small g-sep">Quase iguais (falta 1 herói):</p>
                    {enemyList.near.map((d) => (
                      <DefenseRow key={d.id} d={d} owned={owned} selected={d.id === sel} onSelect={openDefense} extra="enemy" noteCount={notesByDef.get(d.id) || 0} />
                    ))}
                  </>
                )}
              </div>
            </>
          )}

          {mode === "mine" && (
            <div className="g-list pane">
              {!hasGear && <p className="warn">Importe o gear.txt para ver quais defesas você consegue montar.</p>}
              <p className="muted small g-note">
                Defesas do top 50 que você monta com a sua conta, da que mais segurou ataques para a que menos.
                Mesmo as melhores seguram só cerca de 10% dos ataques: o que pesa é quantos times do inimigo conseguem derrubá-las.
              </p>
              <h3>Você tem os 3 heróis ({mineList.full.length})</h3>
              {mineList.full.map((d) => (
                <DefenseRow key={d.id} d={d} owned={owned} selected={d.id === sel} onSelect={openDefense} extra="mine" noteCount={notesByDef.get(d.id) || 0} />
              ))}
              {hasGear && !mineList.full.length && <p className="muted small">Nenhuma defesa do top 50 completa com a sua conta.</p>}
              {mineList.one.length > 0 && (
                <>
                  <h3>Falta 1 herói ({mineList.one.length})</h3>
                  {mineList.one.map((d) => (
                    <DefenseRow key={d.id} d={d} owned={owned} selected={d.id === sel} onSelect={openDefense} extra="mine" noteCount={notesByDef.get(d.id) || 0} />
                  ))}
                </>
              )}
            </div>
          )}

          {mode === "log" && (
            <div className="g-list pane">
              <p className="muted small g-note">
                Registre como foram as suas defesas na Guerra de Guildas (quem atacou e se segurou) e veja os ataques que você anotou em cada defesa.
                Tudo fica salvo só na sua conta.
              </p>
            </div>
          )}

          {mode === "attackers" && (
            <div className="g-list pane">
              <p className="muted small g-note">Heróis somados em todos os times de ataque registrados. Bom guia de quem buildar para GvG.</p>
              {attackers.map((a, i) => (
                <button key={a.code} className={`g-row att ${a.code === attSel ? "on" : ""}`} onClick={() => setAttSel(a.code)}>
                  <span className="g-rank">{i + 1}</span>
                  <Icon code={a.code} size={32} dim={hasGear && !owned.has(a.code)} />
                  <span className="g-att-name">{a.name}</span>
                  <span className="g-row-nums">
                    <span>{fmtInt(a.w)} vitórias</span>
                    <span>{plural(a.defs, "defesa", "defesas")}</span>
                  </span>
                  {hasGear && owned.has(a.code) && <span className="g-have full" title="Na sua conta">✓</span>}
                </button>
              ))}
            </div>
          )}
        </aside>

        <div className="g-main pane" ref={detailRef}>
          {lookupErr && mode !== "attackers" && <p className="err small">{lookupErr}</p>}
          {mode === "log" ? (
            <MyGvgLog pickHeroes={pickHeroes} heroesByCode={heroesByCode} notes={notes} onNotes={setNotes} onSelectDefense={openDefense} />
          ) : mode === "attackers" ? (
            <AttackerDetail attacker={attacker} data={data} owned={owned} onSelect={openDefense} />
          ) : (
            <DefenseDetail
              d={selected}
              data={data}
              owned={owned}
              onlyMine={onlyMine}
              setOnlyMine={setOnlyMine}
              onSelect={openDefense}
              pickHeroes={pickHeroes}
              heroesByCode={heroesByCode}
              notes={notes}
              onNotes={setNotes}
              onLookup={lookup}
              lookingUp={lookingUp}
            />
          )}
          <p className="muted small g-foot">
            Fontes: {data.sources.map((s, i) => (
              <span key={s.url}>{i > 0 && " · "}<a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></span>
            ))}. O e7bot só responde pelo Discord; o E7GW publica o relatório dele. Artefatos: soluções de GvG do E7GW, builds do Samuh e o que você escolheu no editor de bônus.
          </p>
        </div>
      </div>
    </main>
  );
}
