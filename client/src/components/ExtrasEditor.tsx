// Bônus fora do gear, no mesmo espírito do modal do Fribbels: artefato (com nível), imprint, EE,
// estrelas, bônus manuais e multiplicadores finais. Fica salvo no servidor por herói e entra nos
// status das abas Builds e Prioridades.
import { useEffect, useRef, useState } from "react";
import { PCT_STATS, STAT_PT } from "../constants";
import { CLASS_PT } from "./draft/draftLogic";
import { catalogApi, gearApi } from "../api";
import styles from "./ExtrasEditor.module.css";
import { Button, Input, Select, bindStyles } from "../ui";

const cx = bindStyles(styles);

let artifactsPromise: any = null;
const loadArtifacts = () =>
  (artifactsPromise ||= catalogApi.artifacts().catch((e: any) => {
    artifactsPromise = null;
    throw e;
  }));

const ORDER = ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "spd", "chc", "chd", "eff", "efr", "final_atk", "final_hp", "final_def"];
const FINAL_PT = { final_atk: "Ataque final", final_hp: "Vida final", final_def: "Defesa final" };
// Linhas da grade de bônus manuais: [rótulo, chave fixa, chave %]
const MANUAL_ROWS = [
  ["Ataque", "atk", "atk_pct"],
  ["Defesa", "def", "def_pct"],
  ["Vida", "hp", "hp_pct"],
  ["Velocidade", "spd"],
  ["Chance crít.", "chc"],
  ["Dano crít.", "chd"],
  ["Eficácia", "eff"],
  ["Resistência", "efr"],
];
const FINAL_ROWS = [
  ["Ataque final", "atk"],
  ["Defesa final", "def"],
  ["Vida final", "hp"],
];

const isPct = (k) => PCT_STATS.has(k) || k.startsWith("final_");
const fmtVal = (k, v) => (isPct(k) ? `${v}%` : Math.round(v).toLocaleString("pt-BR"));
const statName = (k) => FINAL_PT[k] || (STAT_PT[k] || k).replace(" %", "");
export const bonusText = (bonus) =>
  ORDER.filter((k) => bonus?.[k])
    .map((k) => `${statName(k)} +${fmtVal(k, bonus[k])}`)
    .join(" · ");

function artifactLabel(a, level) {
  const lv = Number(level) || 0;
  const at = (b) => Math.round((b * 13 - b) * (lv / 30) + b);
  const parts = [
    a.stats.attack && `Atq ${at(a.stats.attack)}`,
    a.stats.health && `Vida ${at(a.stats.health)}`,
    a.stats.defense && `Def ${at(a.stats.defense)}`,
  ].filter(Boolean);
  return `${a.name} (${a.rarity}★${parts.length ? ` · ${parts.join(" / ")}` : ""})`;
}

const EMPTY = { artifact: "", artifactLevel: 30, imprint: "", ee: "", stars: 6, manual: {}, final: {} };
const fromSaved = (s) => ({
  artifact: s?.artifact || "",
  artifactLevel: s?.artifactLevel ?? 30,
  imprint: s?.imprint || "",
  ee: s?.ee ?? "",
  stars: s?.stars || 6,
  manual: { ...(s?.manual || {}) },
  final: { ...(s?.final || {}) },
});

function Num({ value, onChange, suffix, title }: any) {
  return (
    <span className={cx(`x-num-in ${suffix ? "pct" : ""}`)} title={title}>
      <Input type="number" step="any" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
      {suffix && <i>{suffix}</i>}
    </span>
  );
}

/**
 * `onSaved(info)` recebe { selected, bonus, base, label } depois de cada gravação.
 * `suggest`: artefato da build de referência (vira um atalho).
 * `fallback`: texto do bônus que vale enquanto nada for salvo (ex.: o da build do Samuh).
 * `compact`: uma coluna, com bônus manuais recolhidos (painel lateral).
 */
export default function ExtrasEditor({ code, onSaved, suggest = null, fallback = "", compact = false }: any) {
  const [info, setInfo] = useState<any>(null);
  const [arts, setArts] = useState<any[]>([]);
  const [sel, setSel] = useState(EMPTY);
  const [state, setState] = useState("");
  const [error, setError] = useState("");
  const timer = useRef<any>(null);
  const savedCb = useRef(onSaved);
  savedCb.current = onSaved;

  useEffect(() => {
    let alive = true;
    setInfo(null);
    setError("");
    Promise.all([gearApi.extras(code), loadArtifacts()])
      .then(([x, list]) => {
        if (!alive) return;
        setInfo(x);
        setArts(list);
        setSel(fromSaved(x.selected));
      })
      .catch((e: any) => alive && setError(e.message));
    return () => {
      alive = false;
      clearTimeout(timer.current);
    };
  }, [code]);

  function save(next, delay = 0) {
    setSel(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setState("salvando");
      try {
        const r = await gearApi.saveExtras(code, next);
        setInfo(r);
        setState("salvo");
        setError("");
        savedCb.current?.(r);
      } catch (e: any) {
        setError(e.message);
        setState("");
      }
    }, delay);
  }

  if (error && !info) return <p className={cx("err small")}>{error}</p>;
  if (!info) return <p className={cx("muted small")}>Carregando artefatos...</p>;

  const role = info.role;
  const mine = arts.filter((a) => a.role === role);
  const any = arts.filter((a) => !a.role);
  const other = arts.filter((a) => a.role && a.role !== role);
  const opt = (a) => (
    <option key={a.name} value={a.name}>
      {artifactLabel(a, sel.artifactLevel)}
    </option>
  );
  const ee = info.ee;
  const bonus = bonusText(info.bonus);
  const setManual = (k, v) => save({ ...sel, manual: { ...sel.manual, [k]: v } }, 600);
  const setFinal = (k, v) => save({ ...sel, final: { ...sel.final, [k]: v } }, 600);
  const nExtra =
    Object.values(sel.manual).filter((v) => v !== "" && Number(v)).length +
    Object.values(sel.final).filter((v) => v !== "" && Number(v)).length;
  const hasAny = Boolean(info.selected);

  const main = (
    <div className={cx("x-col")}>
      <h5>Artefato, imprint e EE</h5>
      <label className={cx("x-field")}>
        <span className={cx("x-label")}>Artefato</span>
        <Select value={sel.artifact} onChange={(e) => save({ ...sel, artifact: e.target.value })}>
          <option value="">Nenhum</option>
          {mine.length > 0 && <optgroup label={`Da classe (${CLASS_PT[role] || role})`}>{mine.map(opt)}</optgroup>}
          {any.length > 0 && <optgroup label="Qualquer classe">{any.map(opt)}</optgroup>}
          {other.length > 0 && <optgroup label="Outras classes">{other.map(opt)}</optgroup>}
        </Select>
      </label>
      {suggest && sel.artifact !== suggest && arts.some((a) => a.name === suggest) && (
        <Button type="button" className={cx("x-suggest")} onClick={() => save({ ...sel, artifact: suggest })}>
          Usar o da referência: {suggest}
        </Button>
      )}
      <label className={cx("x-field x-inline")}>
        <span className={cx("x-label")}>Nível</span>
        <Select
          value={sel.artifactLevel}
          disabled={!sel.artifact}
          onChange={(e) => save({ ...sel, artifactLevel: Number(e.target.value) })}
        >
          {Array.from({ length: 31 }, (_, i) => 30 - i).map((n) => (
            <option key={n} value={n}>
              +{n}
            </option>
          ))}
        </Select>
      </label>
      <hr />
      <label className={cx("x-field")}>
        <span className={cx("x-label")}>Imprint</span>
        {info.imprint ? (
          <Select value={sel.imprint} onChange={(e) => save({ ...sel, imprint: e.target.value })}>
            <option value="">Nenhum</option>
            {info.imprint.grades.map((g) => (
              <option key={g.grade} value={g.grade}>
                {g.grade} · {g.key ? `${statName(g.key)} +${fmtVal(g.key, g.value)}` : `Ataque duplo +${g.value}% (não entra nos status)`}
              </option>
            ))}
          </Select>
        ) : (
          <span className={cx("muted small")}>Sem dados de imprint para este herói.</span>
        )}
      </label>
      <hr />
      <label className={cx("x-field")}>
        <span className={cx("x-label")} title="Equipamento exclusivo">
          EE
        </span>
        {ee ? (
          <span className={cx("x-ee")}>
            <Num
              value={sel.ee}
              suffix={isPct(ee.key) ? "%" : ""}
              title={`Faixa do EE: ${ee.min} a ${ee.max}`}
              onChange={(v) => save({ ...sel, ee: v }, 600)}
            />
            <span className={cx("muted small")}>
              {statName(ee.key)}, de {fmtVal(ee.key, ee.min)} a {fmtVal(ee.key, ee.max)}
            </span>
          </span>
        ) : (
          <span className={cx("muted small")}>Este herói não tem EE com status.</span>
        )}
      </label>
      <hr />
      <label className={cx("x-field")}>
        <span className={cx("x-label")}>Estrelas</span>
        <Select value={sel.stars} onChange={(e) => save({ ...sel, stars: Number(e.target.value) })}>
          <option value={6}>6★ despertado (nível 60)</option>
          <option value={5}>5★ despertado (nível 50)</option>
        </Select>
      </label>
    </div>
  );

  const extra = (
    <div className={cx("x-col")}>
      <h5>Outros bônus fora do gear</h5>
      <div className={cx("x-grid")}>
        {MANUAL_ROWS.map(([label, flat, pct]) => (
          <div key={flat} className={cx("x-grid-row")}>
            <span>{label}</span>
            <Num value={sel.manual[flat]} suffix={isPct(flat) ? "%" : ""} onChange={(v) => setManual(flat, v)} />
            {pct ? <Num value={sel.manual[pct]} suffix="%" onChange={(v) => setManual(pct, v)} /> : <span />}
          </div>
        ))}
      </div>
      <h5>
        Multiplicadores finais <span className={cx("muted small")}>(ex.: artefato da Lethe)</span>
      </h5>
      <div className={cx("x-grid")}>
        {FINAL_ROWS.map(([label, k]) => (
          <div key={k} className={cx("x-grid-row")}>
            <span>{label}</span>
            <Num value={sel.final[k]} suffix="%" onChange={(v) => setFinal(k, v)} />
            <span />
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className={cx(`x-editor ${compact ? "compact" : ""}`)}>
      <div className={cx("x-cols")}>
        {main}
        {compact ? (
          <details className={cx("x-more")} open={nExtra > 0 || undefined}>
            <summary className={cx("small")}>Outros bônus e multiplicadores{nExtra ? ` (${nExtra})` : ""}</summary>
            {extra}
          </details>
        ) : (
          extra
        )}
      </div>
      <div className={cx("x-sum small")}>
        {bonus ? (
          <>
            <span className={cx("muted")}>Soma:</span> {bonus}
          </>
        ) : hasAny ? (
          <span className={cx("muted")}>Nenhum bônus de status.</span>
        ) : fallback ? (
          <span className={cx("muted")}>Nada salvo ainda. Por enquanto vale o bônus da build de referência: {fallback}</span>
        ) : (
          <span className={cx("muted")}>Nada escolhido ainda.</span>
        )}
        {hasAny && (
          <Button
            type="button"
            size="icon"
            className={cx("x-clear")}
            title="Apaga artefato, imprint, EE e bônus deste herói"
            onClick={() => save({ ...EMPTY, manual: {}, final: {} })}
          >
            Limpar
          </Button>
        )}
        {state && <span className={cx(`x-state ${state}`)}>{state === "salvo" ? "✓ salvo" : "salvando..."}</span>}
      </div>
      {error && <p className={cx("err small")}>{error}</p>}
    </div>
  );
}
