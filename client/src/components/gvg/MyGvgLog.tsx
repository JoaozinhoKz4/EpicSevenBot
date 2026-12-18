import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../constants";
import { HeroFilter } from "./GvgTab";
import { HeroIcon } from "../../ui";

const fmt = (d) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const Team = ({ codes, heroesByCode }: any) => (
  <span className="gl-team">{(codes || []).map((c) => <HeroIcon key={c} code={c} size={28} title={heroesByCode.get(c)?.name || c} />)}</span>
);

/** Registrar uma defesa sua (o seu time na torre, quem atacou e se segurou). */
function DefenseForm({ pickHeroes, onSaved }: any) {
  const [heroes, setHeroes] = useState([]);
  const [attackers, setAttackers] = useState([]);
  const [result, setResult] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/gvg/defenses", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ heroes, attackers, result, text }),
      });
      setAttackers([]);
      setResult("");
      setText("");
      onSaved(r);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="gl-form">
      <h3>Registrar uma defesa</h3>
      <HeroFilter heroes={pickHeroes} value={heroes} onChange={setHeroes} placeholder="Seus 3 heróis na torre" />
      <HeroFilter heroes={pickHeroes} value={attackers} onChange={setAttackers} placeholder="Quem atacou (opcional)" />
      <div className="row">
        <button className={result === "held" ? "on held" : ""} onClick={() => setResult("held")}>🛡 Segurou</button>
        <button className={result === "fell" ? "on fell" : ""} onClick={() => setResult("fell")}>✗ Caiu</button>
        <input className="grow" placeholder="Nota (opcional)" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
        <button className="primary" disabled={busy || heroes.length !== 3 || !result} onClick={save}>Salvar</button>
      </div>
      {error && <p className="err small">{error}</p>}
    </section>
  );
}

/** Histórico da conta na GvG: as suas defesas e os seus ataques. */
export default function MyGvgLog({ pickHeroes, heroesByCode, notes, onNotes, onSelectDefense }: any) {
  const [defs, setDefs] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api("/api/gvg/defenses").then(setDefs).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const removeDef = (id) => api(`/api/gvg/defenses/${id}`, { method: "DELETE" }).then(setDefs).catch((e) => setError(e.message));
  const removeNote = (id) => api(`/api/gvg/notes/${encodeURIComponent(id)}`, { method: "DELETE" }).then((r) => onNotes(r.notes)).catch((e) => setError(e.message));

  const attacks = useMemo(() => [...notes].sort((a, b) => String(b.at).localeCompare(String(a.at))), [notes]);
  const atkStats = useMemo(() => {
    const w = attacks.filter((n) => n.result === "win").length;
    const l = attacks.filter((n) => n.result === "loss").length;
    return { w, l };
  }, [attacks]);
  const defTeam = (id) => String(id || "").split("+").filter((c) => /^[a-z0-9_]+$/i.test(c));

  return (
    <div className="gl">
      <h2>Meu histórico de GvG</h2>
      <p className="muted small">Só a sua conta vê esses registros.</p>
      {error && <p className="err small">{error}</p>}

      <DefenseForm pickHeroes={pickHeroes} onSaved={setDefs} />

      <section>
        <h3>Minhas defesas {defs ? <span className="muted small">({defs.defenses.length})</span> : null}</h3>
        {defs?.teams?.length > 0 && (
          <div className="gl-teams">
            {defs.teams.map((t) => (
              <div key={t.key} className="gl-teamstat">
                <Team codes={t.heroes} heroesByCode={heroesByCode} />
                <span><b>{t.held}</b> seguraram · <b>{t.fell}</b> caíram</span>
                <span className="muted small">{Math.round(t.rate * 100)}% segurando</span>
              </div>
            ))}
          </div>
        )}
        {defs && !defs.defenses.length && <p className="muted small">Nenhuma defesa registrada.</p>}
        <div className="gl-list">
          {(defs?.defenses || []).map((d) => (
            <div key={d.id} className={`gl-row ${d.result}`}>
              <span className="small muted">{fmt(d.at)}</span>
              <Team codes={d.heroes} heroesByCode={heroesByCode} />
              <span className="muted small">{d.attackers?.length ? "atacada por" : ""}</span>
              <Team codes={d.attackers} heroesByCode={heroesByCode} />
              <span className={d.result === "held" ? "ok" : "err"}>{d.result === "held" ? "Segurou" : "Caiu"}</span>
              <span className="small grow">{d.text}</span>
              <button onClick={() => removeDef(d.id)} title="Apagar">🗑</button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3>Meus ataques <span className="muted small">({attacks.length}{atkStats.w + atkStats.l ? ` · ${atkStats.w} vitórias, ${atkStats.l} derrotas` : ""})</span></h3>
        <p className="muted small">Ataques que você registrou na lista de cada defesa (aba Atacar → defesa → "Adicionar meu ataque").</p>
        {!attacks.length && <p className="muted small">Nenhum ataque registrado.</p>}
        <div className="gl-list">
          {attacks.map((n) => (
            <div key={n.id} className={`gl-row ${n.result === "win" ? "held" : n.result === "loss" ? "fell" : ""}`}>
              <span className="small muted">{fmt(n.at)}</span>
              <Team codes={n.heroes || defTeam(n.attack)} heroesByCode={heroesByCode} />
              <span className="muted small">contra</span>
              <button className="linkish" onClick={() => onSelectDefense(n.defId)} title="Abrir a defesa"><Team codes={defTeam(n.defId)} heroesByCode={heroesByCode} /></button>
              <span className={n.result === "win" ? "ok" : n.result === "loss" ? "err" : "muted"}>{n.result === "win" ? "Venci" : n.result === "loss" ? "Perdi" : "Nota"}</span>
              <span className="small grow">{n.text}</span>
              <button onClick={() => removeNote(n.id)} title="Apagar">🗑</button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
