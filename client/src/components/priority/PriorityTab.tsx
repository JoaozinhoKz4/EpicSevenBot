// Aba "Prioridades": separa os heróis da conta em buildar / menos prioritário / não precisa,
// pelo uso no RTA, em PVE e na GvG. Dá para escolher o foco (Geral, PVE, RTA ou GvG): a faixa sai da
// nota daquele modo e as mudanças manuais ficam separadas por foco. O herói escolhido aparece animado no palco ao lado dos detalhes.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { revealInPane } from "../../constants";
import { spotlight } from "../Spotlight";
import { UpgradePanel } from "./UpgradePanel";
import { openGearImport } from "../GearImport";
import { priorityApi } from "../../api";
import {
  FOCUS_FALLBACK,
  FOCUS_INFO,
  FOCUS_KEY,
  HIDE_LOW_KEY,
  OVERRIDE_KEY,
  fmtDate,
  fmtInt,
  readJson,
  readOverrides,
  tierHint,
  writeJson,
} from "./shared";
import { HeroDetail } from "./HeroDetail";
import { Tile } from "./Tile";
import styles from "./priority.module.css";
import draftStyles from "../draft/draft.module.css";
import { Button, Input, bindStyles } from "../../ui";

// A barra de dados (d-databar) é a mesma do Draft.
const cx = bindStyles({ ...draftStyles, ...styles });

export default function PriorityTab({ active, gear }: any) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [hideLow, setHideLow] = useState(() => readJson(HIDE_LOW_KEY, true));
  const [allOverrides, setAllOverrides] = useState(readOverrides);
  const [focus, setFocus] = useState(() => {
    const f = readJson(FOCUS_KEY, "all");
    return FOCUS_INFO[f] ? f : "all";
  });
  const [selected, setSelected] = useState<any>(null);
  const [updating, setUpdating] = useState(false);

  const load = useCallback(() => {
    priorityApi
      .get()
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e: any) => setError(e.message));
  }, []);

  // Recarrega ao abrir a aba e quando outro gear é enviado.
  useEffect(() => {
    if (active) load();
  }, [active, load, gear?.file, gear?.total]);

  // Enquanto a atualização de PVE roda, consulta de novo a cada 4 s.
  const running = data?.pve?.job?.running;
  useEffect(() => {
    if (!running || !active) return undefined;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [running, active, load]);

  useEffect(() => writeJson(OVERRIDE_KEY, allOverrides), [allOverrides]);
  useEffect(() => writeJson(HIDE_LOW_KEY, hideLow), [hideLow]);
  useEffect(() => writeJson(FOCUS_KEY, focus), [focus]);

  const tiers = data?.tiers || [];
  const focusList = data?.focus || FOCUS_FALLBACK;
  const focusLabel = focusList.find((f) => f.key === focus)?.label || "";
  const overrides = useMemo(() => allOverrides[focus] || {}, [allOverrides, focus]);
  // Nota e faixa do foco escolhido; a lista fica ordenada por ela.
  const heroes = useMemo(() => {
    const list = (data?.heroes || []).map((h) => ({ ...h, score: h.scores?.[focus] ?? h.score, tier: h.tiers?.[focus] ?? h.tier }));
    return list.sort((a, b) => b.score - a.score || (b.rarity || 0) - (a.rarity || 0) || a.name.localeCompare(b.name));
  }, [data, focus]);
  const setOverrides = (fn) =>
    setAllOverrides((all) => {
      const next = typeof fn === "function" ? fn(all[focus] || {}) : fn;
      return { ...all, [focus]: next };
    });

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = Object.fromEntries(tiers.map((t) => [t.key, []]));
    for (const h of heroes) {
      if (hideLow && h.rarity != null && h.rarity < 4 && !overrides[h.code] && h.tier === "skip") continue;
      if (q && !h.name.toLowerCase().includes(q)) continue;
      out[overrides[h.code] || h.tier]?.push(h);
    }
    return out;
  }, [heroes, tiers, query, hideLow, overrides]);

  // Sem clique, mostra o primeiro da faixa "buildar" da lista completa (não muda ao buscar).
  const sel = heroes.find((h) => h.code === selected) || heroes.find((h) => (overrides[h.code] || h.tier) === "build") || heroes[0] || null;
  const stageRef = useRef<any>(null);
  const sideRef = useRef<any>(null);

  // A animação de destaque só abre quando você clica num herói.
  function pick(code) {
    if (code === sel?.code) return;
    setSelected(code);
    // O palco fica no topo do painel de detalhes: volta para ele antes do herói "voar" até lá.
    sideRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    const h = heroes.find((x) => x.code === code);
    spotlight(code, { name: h?.name || "", target: () => stageRef.current });
  }

  function move(code, tier) {
    setOverrides((o) => {
      const n = { ...o };
      if (tier) n[code] = tier;
      else delete n[code];
      return n;
    });
  }

  async function updatePve() {
    setUpdating(true);
    try {
      await priorityApi.updatePve();
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUpdating(false);
    }
  }

  const pve = data?.pve;
  const pveModes = pve ? Object.values<any>(pve.modes).filter((m) => m.stages) : [];
  const nManual = Object.keys(overrides).filter((c) => heroes.some((h) => h.code === c)).length;

  return (
    <>
      <p className={cx("sub tab-sub")}>Quais heróis da sua conta valem equipamento agora, pelo uso no RTA, em PVE e na GvG.</p>
      <main className={cx("priority")}>
        <section className={cx("d-databar")}>
          <div className={cx("row")}>
            <span className={cx("small")}>
              <b>RTA</b>{" "}
              <span className={cx("muted")}>
                {data?.rta
                  ? `${data.rta.seasonName} · ${fmtInt(data.rta.games)} partidas · ${fmtDate(data.rta.fetchedAt)}`
                  : "sem dados (baixe na aba Draft RTA)"}
              </span>
            </span>
            <span className={cx("small")}>
              <b>PVE</b>{" "}
              <span className={cx("muted")}>
                {pveModes.length
                  ? `${pveModes.map((m) => `${m.label} (${m.stages} estágios)`).join(", ")} · ${fmtDate(pve.fetchedAt)}`
                  : "sem dados"}
                {pve?.constellation && ` · ${pve.constellation.label} (${pve.constellation.bosses} chefes)`}
              </span>
            </span>
            <span className={cx("small")}>
              <b>GvG</b>{" "}
              <span className={cx("muted")}>
                {data?.gvg
                  ? `${data.gvg.defenses} defesas · relatório de ${data.gvg.report || "–"}${data.gvg.syncedAt ? ` · sync ${fmtDate(data.gvg.syncedAt)}` : ""}`
                  : "sem dados (use o Sync na aba GvG)"}
              </span>
            </span>
            <span className={cx("grow")} />
            <Button disabled={updating || running} onClick={updatePve}>
              {running ? "Atualizando PVE..." : "Atualizar PVE"}
            </Button>
          </div>
          {!running && pve?.job?.error && <p className={cx("warn")}>Último download: {pve.job.error}</p>}
          <details className={cx("p-note")}>
            <summary className={cx("muted small")}>De onde vêm os dados de PVE</summary>
            <p className={cx("muted small")}>
              Expedição, Caçadas e Abismo usam a estatística de uso de cada estágio. A Provação das Constelações não tem estatística
              pública, então entra pelos times recomendados em guias da comunidade para cada chefe (peça-chave, titular ou alternativa).
              Salão das Provações e Advento ainda ficam de fora: use o botão “Mover para” se um herói for importante para você nesses modos.
            </p>
          </details>
        </section>

        {error && <p className={cx("err")}>{error}</p>}

        {data && !heroes.length && (
          <section>
            <div className={cx("row")}>
              <span>
                Importe o <b>gear.txt</b> para ver os heróis da sua conta aqui.
              </span>
              <Button variant="primary" onClick={openGearImport}>
                Importar gear.txt
              </Button>
            </div>
          </section>
        )}

        {heroes.length > 0 && (
          <div className={cx("p-board")}>
            <aside className={cx("p-side pane")} ref={sideRef}>
              <HeroDetail
                focus={focus}
                focusLabel={focusLabel}
                stageRef={stageRef}
                onExtras={load}
                hero={sel}
                tiers={tiers}
                manualTier={sel ? overrides[sel.code] : null}
                onMove={move}
              />
            </aside>

            <div className={cx("p-lists")}>
              <div className={cx("p-focus")} role="radiogroup" aria-label="Qual sua prioridade?">
                <span className={cx("p-focus-q")}>Qual sua prioridade?</span>
                <div className={cx("p-focus-opts")}>
                  {focusList.map((f) => (
                    <Button
                      key={f.key}
                      role="radio"
                      aria-checked={focus === f.key}
                      className={cx(`p-focus-btn f-${f.key} ${focus === f.key ? "on" : ""}`)}
                      onClick={() => setFocus(f.key)}
                      title={FOCUS_INFO[f.key]?.hint}
                    >
                      <span aria-hidden="true">{FOCUS_INFO[f.key]?.ico}</span>
                      {f.label}
                    </Button>
                  ))}
                </div>
                <span className={cx("muted small p-focus-hint")}>{FOCUS_INFO[focus]?.hint}</span>
              </div>
              <div className={cx("row p-filters")}>
                <Input type="search" placeholder="Buscar herói..." value={query} onChange={(e) => setQuery(e.target.value)} />
                <label className={cx("small")}>
                  <input type="checkbox" checked={hideLow} onChange={(e) => setHideLow(e.target.checked)} /> Esconder 3★ ou menos sem uso
                </label>
                <span className={cx("grow")} />
                {nManual > 0 && (
                  <Button size="icon" className={cx("small")} onClick={() => setOverrides({})} title="Desfaz todas as mudanças manuais">
                    ↺ Desfazer {nManual} mudança(s) manual(is)
                  </Button>
                )}
              </div>
              <div className={cx("p-summary")}>
                {tiers.map((t) => (
                  <a
                    key={t.key}
                    href={`#p-${t.key}`}
                    className={cx(`p-count t-${t.key}`)}
                    onClick={(e) => {
                      e.preventDefault();
                      revealInPane(document.getElementById(`p-${t.key}`), { align: "start" });
                    }}
                  >
                    <b>{groups[t.key]?.length || 0}</b> {t.label.toLowerCase()}
                  </a>
                ))}
              </div>

              <div className={cx("p-tiers pane")}>
                {tiers.map((t) => (
                  <section key={t.key} id={`p-${t.key}`} className={cx(`p-tier t-${t.key}`)}>
                    <h2>
                      <span className={cx(`p-dot t-${t.key}`)} />
                      {t.label}
                      <span className={cx("muted small")}>{groups[t.key]?.length || 0} heróis</span>
                    </h2>
                    <p className={cx("muted small p-hint")}>{tierHint(t.key, focus)}</p>
                    {groups[t.key]?.length ? (
                      <div className={cx("p-grid")}>
                        {groups[t.key].map((h) => (
                          <Tile
                            key={h.code}
                            hero={h}
                            manual={Boolean(overrides[h.code])}
                            selected={sel?.code === h.code}
                            onSelect={pick}
                            focus={focus}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className={cx("muted small")}>Nenhum herói aqui.</p>
                    )}
                  </section>
                ))}
              </div>
            </div>
          </div>
        )}
        <UpgradePanel />
      </main>
    </>
  );
}
