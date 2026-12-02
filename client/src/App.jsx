import { useEffect, useState } from "react";
import { api } from "./constants.js";
import GearUpload from "./components/GearUpload.jsx";
import HeroPicker from "./components/HeroPicker.jsx";
import SelectedHeroes from "./components/SelectedHeroes.jsx";
import Results from "./components/Results.jsx";

const STORAGE_KEY = "e7targets";

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

export default function App() {
  const [gear, setGear] = useState(null);
  const [heroes, setHeroes] = useState([]);
  const [targets, setTargets] = useState(loadSaved);
  const [options, setOptions] = useState({ minEnhance: 15, forceSets: true, top: 5 });
  const [results, setResults] = useState(null);
  const [running, setRunning] = useState(false);
  const [adding, setAdding] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/heroes").then(setHeroes).catch((e) => setError(e.message));
    api("/api/gear").then(setGear).catch(() => {});
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(targets));
    } catch { /* armazenamento indisponível */ }
  }, [targets]);

  const owned = new Set(gear?.owned || []);

  async function addHero(code) {
    if (targets.some((t) => t.code === code)) return;
    setAdding((n) => n + 1);
    try {
      const t = await api(`/api/target/${encodeURIComponent(code)}`);
      setTargets((ts) => (ts.some((x) => x.code === code) ? ts : [...ts, t]));
    } catch (e) {
      setError(e.message);
    } finally {
      setAdding((n) => n - 1);
    }
  }

  async function run() {
    setRunning(true);
    setError("");
    try {
      const r = await api("/api/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targets, options }),
      });
      setResults(r.results);
      setTimeout(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <header>
        <h1>Bot de Builds · Epic Seven</h1>
        <span className="sub">Envie seu gear, escolha os heróis e gere builds a partir das builds de referência do Samuh.</span>
      </header>
      <main>
        <section>
          <h2><span className="n">1</span>Arquivo de gear</h2>
          <GearUpload gear={gear} onLoaded={setGear} />
        </section>

        <section>
          <h2><span className="n">2</span>Heróis para buildar</h2>
          <HeroPicker heroes={heroes} owned={owned} selected={new Set(targets.map((t) => t.code))} onAdd={addHero} />
          <SelectedHeroes targets={targets} setTargets={setTargets} owned={owned} />
        </section>

        <section>
          <h2><span className="n">3</span>Opções</h2>
          <div className="row">
            <label>
              Itens a partir de{" "}
              <select value={options.minEnhance} onChange={(e) => setOptions({ ...options, minEnhance: +e.target.value })}>
                <option value={15}>+15</option>
                <option value={12}>+12</option>
                <option value={0}>qualquer</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={options.forceSets} onChange={(e) => setOptions({ ...options, forceSets: e.target.checked })} />{" "}
              Usar os sets da referência
            </label>
            <label>
              Builds por herói{" "}
              <select value={options.top} onChange={(e) => setOptions({ ...options, top: +e.target.value })}>
                {[3, 5, 10].map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
            <span className="grow" />
            <button className="primary" disabled={running || adding > 0 || !targets.length || !gear?.total} onClick={run}>
              {running ? "Calculando..." : "Gerar builds"}
            </button>
          </div>
          {!gear?.total && <p className="muted small">Envie o arquivo de gear para liberar o botão.</p>}
          {gear?.total > 0 && !targets.length && <p className="muted small">Adicione pelo menos um herói.</p>}
          {running && <p className="muted small"><span className="spinner" /> Calculando {targets.length} herói(s)...</p>}
          {error && <p className="err">{error}</p>}
        </section>

        {results && <Results results={results} />}
      </main>
    </>
  );
}
