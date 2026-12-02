import { useState } from "react";
import { BONUS_KEYS, MAIN_OPTS, SET_PT, SLOT_PT, STATS, STAT_PT, fmt, mainsText, setsText } from "../constants.js";

export default function SelectedHeroes({ targets, setTargets, owned }) {
  const [open, setOpen] = useState(null);

  if (!targets.length) return <p className="muted small">Nenhum herói selecionado.</p>;

  const update = (i, patch) => setTargets((ts) => ts.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const move = (i, d) =>
    setTargets((ts) => {
      const j = i + d;
      if (j < 0 || j >= ts.length) return ts;
      const c = [...ts];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
  const remove = (i) => setTargets((ts) => ts.filter((_, j) => j !== i));

  return (
    <div className="selected">
      <p className="muted small">A ordem é a prioridade: o primeiro herói escolhe os itens primeiro e um item não se repete entre heróis.</p>
      {targets.map((t, i) => (
        <div key={t.code} className={`hero ${open === t.code ? "open" : ""}`}>
          <div className="hero-head">
            <span className="muted">{i + 1}.</span>
            {t.icon && <img src={t.icon} alt="" />}
            <div className="grow">
              <div className="name">{t.name}</div>
              <div className="muted small">{setsText(t)} · {mainsText(t)}</div>
            </div>
            {owned.has(t.code) && <span className="badge">na sua conta</span>}
            <span className={`badge ${t.source === "samuh" ? "ref" : "man"}`}>{t.source === "samuh" ? "Build do Samuh" : "Alvo manual"}</span>
            <button className="icon" onClick={() => setOpen(open === t.code ? null : t.code)}>{open === t.code ? "Fechar" : "Ajustar"}</button>
            <button className="icon" onClick={() => move(i, -1)} title="Subir">▲</button>
            <button className="icon" onClick={() => move(i, 1)} title="Descer">▼</button>
            <button className="icon" onClick={() => remove(i)} title="Remover">✕</button>
          </div>
          {open === t.code && <TargetEditor t={t} onChange={(patch) => update(i, patch)} />}
        </div>
      ))}
    </div>
  );
}

const numOrNull = (v) => (v === "" ? null : Number(v));

function setField(obj, key, value) {
  const out = { ...(obj || {}) };
  if (value == null || Number.isNaN(value)) delete out[key];
  else out[key] = value;
  return out;
}

function TargetEditor({ t, onChange }) {
  const sets = [0, 1, 2].map((r) => t.sets?.[r] || { set: "", pieces: 2 });
  const changeSet = (r, patch) => {
    const next = sets.map((s, j) => (j === r ? { ...s, ...patch } : s)).filter((s) => s.set);
    onChange({ sets: next });
  };

  return (
    <div className="hero-body">
      <div className="grid2">
        <div className="box">
          <h4>Sets exigidos</h4>
          {sets.map((s, r) => (
            <div className="row" key={r}>
              <select value={s.set} onChange={(e) => changeSet(r, { set: e.target.value, pieces: s.pieces || 2 })}>
                <option value="">—</option>
                {Object.entries(SET_PT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select value={s.pieces} onChange={(e) => changeSet(r, { pieces: +e.target.value })}>
                {[2, 4, 6].map((p) => <option key={p}>{p}</option>)}
              </select>
              <span className="muted small">peças</span>
            </div>
          ))}
          <h4 style={{ marginTop: 12 }}>Status principal</h4>
          {["necklace", "ring", "boots"].map((slot) => (
            <div className="row" key={slot}>
              <span style={{ width: 56 }}>{SLOT_PT[slot]}</span>
              <select
                value={t.mains?.[slot]?.[0] || ""}
                onChange={(e) => onChange({ mains: { ...(t.mains || {}), [slot]: e.target.value ? [e.target.value] : [] } })}
              >
                <option value="">qualquer</option>
                {MAIN_OPTS[slot].map((m) => <option key={m} value={m}>{STAT_PT[m]}</option>)}
              </select>
            </div>
          ))}
        </div>

        <div className="box">
          <h4>Status: base, {t.ref ? "referência" : "peso"}, mínimo e máximo</h4>
          <table>
            <thead>
              <tr><th>Status</th><th>Base</th><th>{t.ref ? "Ref." : "Peso"}</th><th>Mín.</th><th>Máx.</th></tr>
            </thead>
            <tbody>
              {STATS.map((s) => (
                <tr key={s}>
                  <td>{STAT_PT[s]}</td>
                  <td>{fmt(s, t.base?.[s])}</td>
                  <td>
                    {t.ref ? fmt(s, t.ref[s]) : (
                      <input type="number" step="0.1" value={t.weights?.[s] ?? ""} placeholder="peso"
                        onChange={(e) => onChange({ weights: setField(t.weights, s, numOrNull(e.target.value)) })} />
                    )}
                  </td>
                  <td><input type="number" value={t.min?.[s] ?? ""} onChange={(e) => onChange({ min: setField(t.min, s, numOrNull(e.target.value)) })} /></td>
                  <td><input type="number" value={t.max?.[s] ?? ""} onChange={(e) => onChange({ max: setField(t.max, s, numOrNull(e.target.value)) })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="box">
        <h4>Bônus fora do gear (artefato, imprint, EE){t.artifact ? ` · a referência usa ${t.artifact}` : ""}</h4>
        <div className="bonus">
          {BONUS_KEYS.map((k) => (
            <label key={k} className="small">
              {STAT_PT[k]}{" "}
              <input type="number" value={t.bonus?.[k] ?? ""} onChange={(e) => onChange({ bonus: setField(t.bonus, k, numOrNull(e.target.value)) })} />
            </label>
          ))}
        </div>
        <p className="muted small">Valores iniciais copiados da build do Samuh. Troque pelo seu artefato e imprint se forem diferentes.</p>
      </div>
    </div>
  );
}
