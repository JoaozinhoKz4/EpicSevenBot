// Ajuste de uma peça que o gear.txt trouxe errada (nível 0, principal zerado, set novo, substatus trocado).
// O ajuste fica salvo pelo id da peça e vale em todo gear.txt novo e no histórico.
import { useEffect, useState } from "react";
import { SET_PT, STAT_PT, api } from "../../constants";

const MAINS = {
  weapon: ["atk"], helmet: ["hp"], armor: ["def"],
  necklace: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "chc", "chd"],
  ring: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "eff", "efr"],
  boots: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "spd"],
};
const SUB_KEYS = ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "spd", "chc", "chd", "eff", "efr"];

function toDraft(it) {
  const subs = Object.entries(it.subs || {}).map(([k, v]) => [k, String(v)]);
  while (subs.length < 4) subs.push(["", ""]);
  return { set: it.set, level: it.level ? String(it.level) : "", enhance: String(it.enhance), main: { type: it.main.type, value: String(it.main.value) }, subs };
}

export default function PieceFix({ id, onDone, onCancel }: any) {
  const [info, setInfo] = useState(null);
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/item-fix/${encodeURIComponent(id)}`)
      .then((r) => { setInfo(r); setD(toDraft(r.current || r.original)); })
      .catch((e) => setError(e.message));
  }, [id]);

  if (error && !d) return <div className="h-fix"><p className="err">{error}</p><button onClick={onCancel}>Fechar</button></div>;
  if (!d) return <div className="h-fix"><span className="spinner" /></div>;
  const o = info.original;
  const sets = [...new Set([...Object.keys(SET_PT), o.set, d.set])];
  const setSub = (i, k, v) => setD({ ...d, subs: d.subs.map((s, j) => (j === i ? (k === 0 ? [v, s[1]] : [s[0], v]) : s)) });

  async function save() {
    setBusy(true);
    setError("");
    try {
      const r = await api(`/api/item-fix/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          set: d.set, level: d.level, enhance: d.enhance, main: d.main,
          subs: Object.fromEntries(d.subs.filter(([k, v]) => k && v !== "").map(([k, v]) => [k, v])),
        }),
      });
      onDone(r.gear);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function undo() {
    setBusy(true);
    try {
      const r = await api(`/api/item-fix/${encodeURIComponent(id)}`, { method: "DELETE" });
      onDone(r.gear);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="h-fix">
      <div className="h-fix-head">
        <b>Ajustar peça</b>
        <span className="muted small">
          O ajuste fica salvo para esta peça e vale nos próximos gear.txt e no histórico.
          {o.noLevel ? " O gear.txt trouxe nível 0." : ""}
          {o.autoFix?.includes("main") ? ` O principal veio zerado e foi calculado como ${o.main.value}.` : ""}
        </span>
      </div>
      <div className="h-fix-grid">
        <label>Set
          <select value={d.set} onChange={(e) => setD({ ...d, set: e.target.value })}>
            {sets.map((s) => <option key={s} value={s}>{SET_PT[s] || `${s} (novo)`}</option>)}
          </select>
        </label>
        <label>Nível
          <input type="number" min={1} max={100} placeholder="?" value={d.level} onChange={(e) => setD({ ...d, level: e.target.value })} />
        </label>
        <label>Aprimor.
          <select value={d.enhance} onChange={(e) => setD({ ...d, enhance: e.target.value })}>
            {Array.from({ length: 16 }, (_, i) => <option key={i} value={i}>+{i}</option>)}
          </select>
        </label>
        <label className="wide">Principal
          <span className="h-fix-pair">
            <select value={d.main.type} onChange={(e) => setD({ ...d, main: { ...d.main, type: e.target.value } })} disabled={MAINS[o.slot].length === 1}>
              {MAINS[o.slot].map((k) => <option key={k} value={k}>{STAT_PT[k]}</option>)}
            </select>
            <input type="number" min={0} step="any" value={d.main.value} onChange={(e) => setD({ ...d, main: { ...d.main, value: e.target.value } })} />
          </span>
        </label>
        {d.subs.map(([k, v], i) => (
          <label key={i} className="wide">Substatus {i + 1}
            <span className="h-fix-pair">
              <select value={k} onChange={(e) => setSub(i, 0, e.target.value)}>
                <option value="">—</option>
                {SUB_KEYS.filter((s) => s !== d.main.type).map((s) => <option key={s} value={s}>{STAT_PT[s]}</option>)}
              </select>
              <input type="number" min={0} step="any" value={v} onChange={(e) => setSub(i, 1, e.target.value)} disabled={!k} />
            </span>
          </label>
        ))}
      </div>
      {error && <p className="err">{error}</p>}
      <div className="row h-fix-foot">
        <button className="primary" disabled={busy} onClick={save}>{busy ? "Salvando..." : "Salvar ajuste"}</button>
        {info.fix && <button disabled={busy} onClick={undo} title="Volta a peça para o que veio no gear.txt">Desfazer ajuste</button>}
        <button disabled={busy} onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  );
}
