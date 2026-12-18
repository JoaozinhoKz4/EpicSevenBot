// Aba "Prioridades": separa os heróis da conta em buildar / menos prioritário / não precisa,
// pelo uso no RTA, em PVE e na GvG. Dá para escolher o foco (Geral, PVE, RTA ou GvG): a faixa sai da
// nota daquele modo e as mudanças manuais ficam separadas por foco. O herói escolhido aparece animado no palco ao lado dos detalhes.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, revealInPane } from "../../constants";
import SpineStage from "../SpineStage";
import { spotlight } from "../Spotlight";
import { SetsInUse, StatStrip } from "../Results";
import ExtrasEditor from "../ExtrasEditor";
import { UpgradePanel } from "./UpgradePanel";
import { openGearImport } from "../GearImport";
import { ICON, className, elementColor, elementName } from "../draft/draftLogic";

const OVERRIDE_KEY = "e7prioridade-manual";
const HIDE_LOW_KEY = "e7prioridade-esconder3";
const FOCUS_KEY = "e7prioridade-foco";
const FOCUS_FALLBACK = [
  { key: "all", label: "Geral" }, { key: "pve", label: "PVE" }, { key: "rta", label: "RTA" }, { key: "gvg", label: "GvG" },
];
const FOCUS_INFO = {
  all: { ico: "◎", hint: "Junta RTA, PVE e GvG: forte em qualquer um já basta." },
  pve: { ico: "⛰", hint: "Expedição, Caçadas, Abismo e Provação das Constelações." },
  rta: { ico: "⚔", hint: "Picks e pré-bans da temporada de RTA." },
  gvg: { ico: "⛨", hint: "Defesas mais comuns e times que as derrubam na Guerra de Guildas." },
};
const MODE_TXT = { all: "no RTA, em PVE ou na GvG", pve: "em PVE", rta: "no RTA", gvg: "na GvG" };
const tierHint = (key, focus) => ({
  build: `Muito usados ${MODE_TXT[focus]}. Vale investir equipamento bom.`,
  later: "Úteis em alguma situação. Builde depois dos principais ou quando o conteúdo pedir.",
  skip: `Quase sem uso ${MODE_TXT[focus]} hoje. Não gaste equipamento bom com eles.`,
})[key];

/** Mudanças manuais por foco. Versões antigas guardavam um objeto só (vale como "Geral"). */
function readOverrides() {
  const v = readJson(OVERRIDE_KEY, {});
  const legacy = Object.values(v).some((x) => typeof x === "string");
  return legacy ? { all: v } : v;
}

function readJson(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* armazenamento indisponível */ }
}

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "–");
const fmtInt = (n) => (n == null ? "–" : Number(n).toLocaleString("pt-BR"));
const level = (v) => (v >= 55 ? "good" : v >= 25 ? "mid" : "low");

function Icon({ code, size = 40 }: any) {
  const [err, setErr] = useState(false);
  return err ? (
    <span className="d-icon empty" style={{ width: size, height: size }}>?</span>
  ) : (
    <img className="d-icon" src={ICON(code)} alt="" width={size} height={size} loading="lazy" onError={() => setErr(true)} />
  );
}

function Bar({ label, value }: any) {
  return (
    <div className="p-bar" title={`${label}: ${value} de 100`}>
      <span className="p-bar-label">{label}</span>
      <span className="p-bar-track"><span className={`p-bar-fill ${level(value)}`} style={{ width: `${Math.max(2, value)}%` }} /></span>
      <span className="p-bar-n">{value}</span>
    </div>
  );
}

function Stars({ n }: any) {
  return n ? <span className="p-stars" title={`${n} estrelas`}>{"★".repeat(n)}</span> : null;
}

function HeroDetail({ hero, tiers, manualTier, onMove, onExtras, stageRef, focus, focusLabel }: any) {
  if (!hero) return <div className="p-detail empty muted">Clique num herói para ver por que ele está nessa faixa.</div>;
  const tierLabel = (k) => tiers.find((t) => t.key === k)?.label || k;
  const auto = hero.tier;
  const shown = manualTier || auto;
  return (
    <div className="p-detail">
      <div className="p-stage-wrap" ref={stageRef}>
        <SpineStage key={hero.code} code={hero.code} height={300} className="p-stage" />
        <span className={`p-stage-tier t-${shown}`}>{tierLabel(shown)}</span>
      </div>
      <div className="p-detail-head">
        <Icon code={hero.code} size={36} />
        <div className="grow">
          <div className="p-detail-name">{hero.name}</div>
          <div className="muted small">
            <Stars n={hero.rarity} />{" "}
            {hero.attribute && <span className="el-tag" style={{ "--el": elementColor(hero.attribute) } as React.CSSProperties}>{elementName(hero.attribute)}</span>}
            {className(hero.role) && `${hero.attribute ? " · " : ""}${className(hero.role)}`}
          </div>
        </div>
        <span className={`p-score big ${level(hero.score)}`} title={`Nota ${focus === "all" ? "geral" : `em ${focusLabel}`} (0 a 100)`}>{hero.score}</span>
      </div>
      <div className={`p-bars focus-${focus}`}>
        <Bar label="RTA" value={hero.rtaScore} />
        <Bar label="PVE" value={hero.pveScore} />
        <Bar label="GvG" value={hero.gvgScore ?? 0} />
      </div>
      {hero.why.length ? (
        <ul className="p-why">
          {/* O modo em foco vem primeiro. */}
          {[...hero.why].sort((a, b) => Number(b.kind === focus) - Number(a.kind === focus)).map((w, i) => (
            <li key={i} className={`${w.kind} ${focus !== "all" && w.kind !== focus ? "dim" : ""}`}>{w.text}</li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Não aparece entre os heróis usados no RTA, nos estágios de PVE nem na GvG.</p>
      )}
      {hero.build ? (
        <div className="p-build">
          <h4>
            Status atuais{" "}
            <span className="muted small">
              {hero.build.items.length} de 6 itens · {hero.build.extrasLabel || "sem artefato, imprint e EE"}
            </span>
          </h4>
          <StatStrip stats={hero.build.stats} />
          <div className="muted small p-derived">
            EHP {hero.build.ehp.toLocaleString("pt-BR")} · Dano médio {hero.build.dmg.toLocaleString("pt-BR")}
          </div>
          <SetsInUse items={hero.build.items} />
        </div>
      ) : (
        <p className="muted small">Sem equipamento no gear enviado.</p>
      )}
      <div className="p-extras">
        <h4>Bônus fora do gear <span className="muted small">entra nos status acima e na aba Builds</span></h4>
        <ExtrasEditor key={hero.code} code={hero.code} onSaved={onExtras} compact />
      </div>
      <div className="p-move">
        <span className="muted small">Mover para{focus !== "all" ? ` (foco ${focusLabel})` : ""}</span>
        {tiers.map((t) => (
          <button key={t.key} className={shown === t.key ? "on" : ""} onClick={() => onMove(hero.code, t.key === auto ? null : t.key)}>
            {t.label}
          </button>
        ))}
        {manualTier && <button className="icon" title="Voltar para a faixa calculada" onClick={() => onMove(hero.code, null)}>↺ automático</button>}
      </div>
    </div>
  );
}

function Tile({ hero, manual, selected, onSelect, focus }: any) {
  return (
    <button className={`p-tile ${selected ? "sel" : ""}`} onClick={() => onSelect(hero.code)} title={hero.why.map((w) => w.text).join("\n") || "Sem uso registrado"}>
      <Icon code={hero.code} size={44} />
      <span className="p-tile-name">{hero.name}</span>
      <span className="p-tile-nums">
        <span className={`p-chip rta ${focus === "rta" ? "on" : ""}`} title="Nota no RTA">R {hero.rtaScore}</span>
        <span className={`p-chip pve ${focus === "pve" ? "on" : ""}`} title="Nota em PVE">P {hero.pveScore}</span>
        <span className={`p-chip gvg ${focus === "gvg" ? "on" : ""}`} title="Nota na GvG">G {hero.gvgScore ?? 0}</span>
      </span>
      <span className={`p-score ${level(hero.score)}`}>{hero.score}</span>
      {hero.geared >= 4 && <span className="p-geared" title={`${hero.geared} itens equipados`}>✓</span>}
      {manual && <span className="p-manual" title="Movido por você">✎</span>}
    </button>
  );
}

export default function PriorityTab({ active, gear }: any) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [hideLow, setHideLow] = useState(() => readJson(HIDE_LOW_KEY, true));
  const [allOverrides, setAllOverrides] = useState(readOverrides);
  const [focus, setFocus] = useState(() => {
    const f = readJson(FOCUS_KEY, "all");
    return FOCUS_INFO[f] ? f : "all";
  });
  const [selected, setSelected] = useState(null);
  const [updating, setUpdating] = useState(false);

  const load = useCallback(() => {
    api("/api/priority").then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, []);

  // Recarrega ao abrir a aba e quando outro gear é enviado.
  useEffect(() => { if (active) load(); }, [active, load, gear?.file, gear?.total]);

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
  const setOverrides = (fn) => setAllOverrides((all) => {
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
  const stageRef = useRef(null);
  const sideRef = useRef(null);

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
      await api("/api/pve/update", { method: "POST" });
      load();
    } catch (e) {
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
      <p className="sub tab-sub">Quais heróis da sua conta valem equipamento agora, pelo uso no RTA, em PVE e na GvG.</p>
      <main className="priority">
        <section className="d-databar">
          <div className="row">
            <span className="small">
              <b>RTA</b>{" "}
              <span className="muted">
                {data?.rta ? `${data.rta.seasonName} · ${fmtInt(data.rta.games)} partidas · ${fmtDate(data.rta.fetchedAt)}` : "sem dados (baixe na aba Draft RTA)"}
              </span>
            </span>
            <span className="small">
              <b>PVE</b>{" "}
              <span className="muted">
                {pveModes.length
                  ? `${pveModes.map((m) => `${m.label} (${m.stages} estágios)`).join(", ")} · ${fmtDate(pve.fetchedAt)}`
                  : "sem dados"}
                {pve?.constellation && ` · ${pve.constellation.label} (${pve.constellation.bosses} chefes)`}
              </span>
            </span>
            <span className="small">
              <b>GvG</b>{" "}
              <span className="muted">
                {data?.gvg ? `${data.gvg.defenses} defesas · relatório de ${data.gvg.report || "–"}${data.gvg.syncedAt ? ` · sync ${fmtDate(data.gvg.syncedAt)}` : ""}` : "sem dados (use o Sync na aba GvG)"}
              </span>
            </span>
            <span className="grow" />
            <button disabled={updating || running} onClick={updatePve}>{running ? "Atualizando PVE..." : "Atualizar PVE"}</button>
          </div>
          {!running && pve?.job?.error && <p className="warn">Último download: {pve.job.error}</p>}
          <details className="p-note">
            <summary className="muted small">De onde vêm os dados de PVE</summary>
            <p className="muted small">
            Expedição, Caçadas e Abismo usam a estatística de uso de cada estágio. A Provação das Constelações não tem
            estatística pública, então entra pelos times recomendados em guias da comunidade para cada chefe
            (peça-chave, titular ou alternativa). Salão das Provações e Advento ainda ficam de fora: use o botão
            “Mover para” se um herói for importante para você nesses modos.
            </p>
          </details>
        </section>

        {error && <p className="err">{error}</p>}

        {data && !heroes.length && (
          <section>
            <div className="row">
              <span>Importe o <b>gear.txt</b> para ver os heróis da sua conta aqui.</span>
              <button className="primary" onClick={openGearImport}>Importar gear.txt</button>
            </div>
          </section>
        )}

        {heroes.length > 0 && (
          <div className="p-board">
            <aside className="p-side pane" ref={sideRef}>
              <HeroDetail focus={focus} focusLabel={focusLabel} stageRef={stageRef} onExtras={load} hero={sel} tiers={tiers} manualTier={sel ? overrides[sel.code] : null} onMove={move} />
            </aside>

            <div className="p-lists">
              <div className="p-focus" role="radiogroup" aria-label="Qual sua prioridade?">
                <span className="p-focus-q">Qual sua prioridade?</span>
                <div className="p-focus-opts">
                  {focusList.map((f) => (
                    <button
                      key={f.key}
                      role="radio"
                      aria-checked={focus === f.key}
                      className={`p-focus-btn f-${f.key} ${focus === f.key ? "on" : ""}`}
                      onClick={() => setFocus(f.key)}
                      title={FOCUS_INFO[f.key]?.hint}
                    >
                      <span aria-hidden="true">{FOCUS_INFO[f.key]?.ico}</span>{f.label}
                    </button>
                  ))}
                </div>
                <span className="muted small p-focus-hint">{FOCUS_INFO[focus]?.hint}</span>
              </div>
              <div className="row p-filters">
                <input type="search" placeholder="Buscar herói..." value={query} onChange={(e) => setQuery(e.target.value)} />
                <label className="small">
                  <input type="checkbox" checked={hideLow} onChange={(e) => setHideLow(e.target.checked)} /> Esconder 3★ ou menos sem uso
                </label>
                <span className="grow" />
                {nManual > 0 && (
                  <button className="icon small" onClick={() => setOverrides({})} title="Desfaz todas as mudanças manuais">
                    ↺ Desfazer {nManual} mudança(s) manual(is)
                  </button>
                )}
              </div>
              <div className="p-summary">
                {tiers.map((t) => (
                  <a
                    key={t.key}
                    href={`#p-${t.key}`}
                    className={`p-count t-${t.key}`}
                    onClick={(e) => { e.preventDefault(); revealInPane(document.getElementById(`p-${t.key}`), { align: "start" }); }}
                  >
                    <b>{groups[t.key]?.length || 0}</b> {t.label.toLowerCase()}
                  </a>
                ))}
              </div>

              <div className="p-tiers pane">
              {tiers.map((t) => (
                <section key={t.key} id={`p-${t.key}`} className={`p-tier t-${t.key}`}>
                  <h2>
                    <span className={`p-dot t-${t.key}`} />
                    {t.label}
                    <span className="muted small">{groups[t.key]?.length || 0} heróis</span>
                  </h2>
                  <p className="muted small p-hint">{tierHint(t.key, focus)}</p>
                  {groups[t.key]?.length ? (
                    <div className="p-grid">
                      {groups[t.key].map((h) => (
                        <Tile key={h.code} hero={h} manual={Boolean(overrides[h.code])} selected={sel?.code === h.code} onSelect={pick} focus={focus} />
                      ))}
                    </div>
                  ) : (
                    <p className="muted small">Nenhum herói aqui.</p>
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
