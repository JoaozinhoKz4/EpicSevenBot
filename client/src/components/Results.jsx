import { useState } from "react";
import { PCT_STATS, SET_PT, SLOT_PT, STATS, STAT_PT, fmt, mainsText, setsText } from "../constants.js";

const pctClass = (p) => (p == null ? "" : p >= 98 ? "good" : p >= 88 ? "mid" : "bad");
const val = (k, v) => (PCT_STATS.has(k) ? `${Math.round(v)}%` : Math.round(v));

export default function Results({ results }) {
  return (
    <div id="results" className="results">
      {results.map((h) => <HeroResult key={h.code} h={h} />)}
    </div>
  );
}

function HeroResult({ h }) {
  const [open, setOpen] = useState(0);
  const ref = h.target?.ref;
  return (
    <div className="res-hero">
      <h3>{h.name}</h3>
      <div className="muted small">
        Alvo: {setsText(h.target)} · {mainsText(h.target)}
        {h.combos ? ` · ${h.combos.toLocaleString("pt-BR")} combinações em ${h.seconds}s` : ""}
      </div>
      {(h.warnings || []).map((w) => <div key={w} className="warn">⚠ {w}</div>)}
      {h.error && !h.builds?.length && <div className="err">{h.error}</div>}
      {(h.builds || []).map((b, i) => (
        <div key={i} className={`build ${open === i ? "open" : ""}`}>
          <div className="build-head" onClick={() => setOpen(open === i ? -1 : i)}>
            <span className="score">{b.score}{ref ? "%" : ""}</span>
            <span>{b.sets.map((s) => SET_PT[s.set] + (s.count > 1 ? ` ×${s.count}` : "")).join(" + ") || "sem set completo"}</span>
            <span className="muted small">
              VEL {Math.round(b.stats.spd)} · ATQ {Math.round(b.stats.atk)} · VIDA {Math.round(b.stats.hp)} · DEF {Math.round(b.stats.def)} ·
              CC {Math.round(b.stats.chc)}% · DC {Math.round(b.stats.chd)}% · EFI {Math.round(b.stats.eff)}% · RES {Math.round(b.stats.efr)}%
            </span>
            {i === 0 && <span className="badge ref">Recomendada</span>}
          </div>
          {open === i && (
            <div className="build-body">
              <div className="grid2">
                <div className="box">
                  <table>
                    <thead>
                      <tr><th>Status</th><th>Build</th>{ref && <><th>Referência</th><th>%</th></>}</tr>
                    </thead>
                    <tbody>
                      {STATS.map((s) => {
                        const p = b.pctOfRef?.[s];
                        return (
                          <tr key={s}>
                            <td>{STAT_PT[s]}</td>
                            <td>{fmt(s, b.stats[s])}</td>
                            {ref && <><td className="muted">{fmt(s, ref[s])}</td><td className={`pct ${pctClass(p)}`}>{p == null ? "–" : `${Math.round(p)}%`}</td></>}
                          </tr>
                        );
                      })}
                      <tr><td>EHP</td><td>{b.derived.ehp.toLocaleString("pt-BR")}</td>{ref && <><td /><td /></>}</tr>
                      <tr><td>Dano médio</td><td>{b.derived.dmg.toLocaleString("pt-BR")}</td>{ref && <><td /><td /></>}</tr>
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="items">
                {b.items.map((it) => (
                  <div key={it.id} className="item">
                    <div className="slot">{SLOT_PT[it.slot]} <span className="muted small">+{it.enhance} · nv {it.level}</span></div>
                    <div className="set">{SET_PT[it.set] || it.set}</div>
                    <div className="main">{STAT_PT[it.main.type]} {val(it.main.type, it.main.value)}</div>
                    <ul>
                      {Object.entries(it.subs).map(([k, v]) => <li key={k}>{STAT_PT[k]} {val(k, v)}</li>)}
                    </ul>
                    {it.equippedBy && <div className="eq">Equipado em: {it.equippedBy}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
