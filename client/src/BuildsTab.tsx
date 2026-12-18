import { useEffect, useRef, useState } from "react";
import { revealInPane } from "./constants";
import { openGearImport } from "./components/GearImport";
import HeroPicker from "./components/HeroPicker";
import SelectedHeroes from "./components/SelectedHeroes";
import Results from "./components/Results";
import { Button, Select } from "./ui";
import { catalogApi, gearApi } from "./api";
import { cx } from "./appShell";

export const STORAGE_KEY = "e7targets";

export function loadSaved() {
  try {
    // Ícones sempre pelo backend local (alvos salvos antigos tinham endereço externo).
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]").map((t) => ({ ...t, icon: `/api/icon/${t.code}` }));
  } catch {
    return [];
  }
}

export function BuildsTab({ gear }: any) {
  const [heroes, setHeroes] = useState<any[]>([]);
  const [targets, setTargets] = useState(loadSaved);
  const [options, setOptions] = useState({ minEnhance: 15, forceSets: true, top: 5, reforge: false, rankBy: "" });
  const [results, setResults] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [adding, setAdding] = useState(0);
  const [error, setError] = useState("");
  const resultsPane = useRef<any>(null);

  useEffect(() => {
    catalogApi
      .heroes()
      .then(setHeroes)
      .catch((e: any) => setError(e.message));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(targets));
    } catch {
      /* armazenamento indisponível */
    }
  }, [targets]);

  const owned = new Set(gear?.owned || []);

  async function addHero(code) {
    if (targets.some((t) => t.code === code)) return;
    setAdding((n) => n + 1);
    try {
      const t = await gearApi.target(code);
      setTargets((ts) => (ts.some((x) => x.code === code) ? ts : [...ts, t]));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setAdding((n) => n - 1);
    }
  }

  async function run() {
    setRunning(true);
    setError("");
    try {
      const r = await gearApi.optimize(targets, options);
      setResults(r.results);
      // Resultados têm painel próprio: volta ao topo dele (no modo estreito, leva a página até eles).
      setTimeout(() => {
        const pane = resultsPane.current;
        if (!pane) return;
        if (pane.scrollHeight > pane.clientHeight) pane.scrollTo({ top: 0, behavior: "smooth" });
        else revealInPane(pane, { align: "start" });
      }, 50);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <p className={cx("sub tab-sub")}>Envie seu gear, escolha os heróis e gere builds a partir das builds de referência do Samuh.</p>
      <main className={cx("builds")}>
        <div className={cx("b-left")}>
          <section className={cx("b-heroes pane")}>
            <h2>
              <span className={cx("n")}>1</span>Heróis para buildar
            </h2>
            <HeroPicker heroes={heroes} owned={owned} selected={new Set(targets.map((t) => t.code))} onAdd={addHero} />
            <SelectedHeroes targets={targets} setTargets={setTargets} owned={owned} />
          </section>

          <section className={cx("b-options")}>
            <h2>
              <span className={cx("n")}>2</span>Opções
            </h2>
            <div className={cx("row")}>
              <label>
                Itens a partir de{" "}
                <Select value={options.minEnhance} onChange={(e) => setOptions({ ...options, minEnhance: +e.target.value })}>
                  <option value={15}>+15</option>
                  <option value={12}>+12</option>
                  <option value={0}>qualquer</option>
                </Select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={options.forceSets}
                  onChange={(e) => setOptions({ ...options, forceSets: e.target.checked })}
                />{" "}
                Usar os sets da referência
              </label>
              <label title="Considera as peças lv85 +15 como se já estivessem reforjadas (lv90) e mostra quais reforjar.">
                <input type="checkbox" checked={options.reforge} onChange={(e) => setOptions({ ...options, reforge: e.target.checked })} />{" "}
                Considerar reforja (lv85 → 90)
              </label>
              <label title="Ordena as builds pelo dano médio da skill (com a chance de crítico), contra um alvo com 1500 de defesa.">
                Ordenar por{" "}
                <Select value={options.rankBy} onChange={(e) => setOptions({ ...options, rankBy: e.target.value })}>
                  <option value="">atributos (referência)</option>
                  <option value="S1">dano da S1</option>
                  <option value="S2">dano da S2</option>
                  <option value="S3">dano da S3</option>
                </Select>
              </label>
              <label>
                Builds por herói{" "}
                <Select value={options.top} onChange={(e) => setOptions({ ...options, top: +e.target.value })}>
                  {[3, 5, 10].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Select>
              </label>
              <span className={cx("grow")} />
              <Button variant="primary" disabled={running || adding > 0 || !targets.length || !gear?.total} onClick={run}>
                {running ? "Calculando..." : "Gerar builds"}
              </Button>
            </div>
            {!gear?.total && (
              <p className={cx("muted small")}>
                Importe o gear.txt para liberar o botão.{" "}
                <Button className={cx("linkish")} onClick={openGearImport}>
                  Importar agora
                </Button>
              </p>
            )}
            {gear?.total > 0 && !targets.length && <p className={cx("muted small")}>Adicione pelo menos um herói.</p>}
            {running && (
              <p className={cx("muted small")}>
                <span className={cx("spinner")} /> Calculando {targets.length} herói(s)...
              </p>
            )}
            {error && <p className={cx("err")}>{error}</p>}
          </section>
        </div>

        <div className={cx("b-right pane")} ref={resultsPane}>
          {results ? (
            <Results results={results} />
          ) : (
            <section className={cx("b-empty")}>
              <h2>
                <span className={cx("n")}>3</span>Builds geradas
              </h2>
              <p className={cx("muted small")}>
                {running ? (
                  <>
                    <span className={cx("spinner")} /> Calculando...
                  </>
                ) : (
                  "Escolha os heróis, ajuste as opções e clique em “Gerar builds”. As builds aparecem aqui."
                )}
              </p>
            </section>
          )}
        </div>
      </main>
    </>
  );
}
