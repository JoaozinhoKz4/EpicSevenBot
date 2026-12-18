import { useEffect, useState } from "react";
import SpineStage from "./SpineStage";
import { MAIN_OPTS, SET_PT, SLOT_PT, STATS, STAT_PT, fmt, mainsText, setsText } from "../constants";
import ExtrasEditor, { bonusText } from "./ExtrasEditor";
import { openManualGear } from "./ManualGear";
import { gearApi } from "../api";
import styles from "./SelectedHeroes.module.css";
import { Button, Input, Select, bindStyles } from "../ui";

const cx = bindStyles(styles);

export default function SelectedHeroes({ targets, setTargets, owned }: any) {
  const [open, setOpen] = useState<any>(null);
  const [extrasOpen, setExtrasOpen] = useState<any>(null);
  const [extrasInfo, setExtrasInfo] = useState<Record<string, any>>({}); // code -> resposta de /api/extras

  // Artefato/imprint/EE salvos (podem ter sido escolhidos na aba Prioridades).
  const codes = targets.map((t) => t.code).join(",");
  useEffect(() => {
    let alive = true;
    for (const code of codes ? codes.split(",") : []) {
      gearApi
        .extras(code)
        .then((x) => alive && setExtrasInfo((m) => ({ ...m, [code]: x })))
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [codes]);

  // Depois de salvar: guarda o resumo e traz o alvo com o bônus/base novos do servidor.
  async function extrasSaved(code, info) {
    setExtrasInfo((m) => ({ ...m, [code]: info }));
    try {
      const fresh = await gearApi.target(code);
      setTargets((ts) =>
        ts.map((t) => (t.code === code ? { ...t, bonus: fresh.bonus, base: fresh.base, extras: fresh.extras || null } : t)),
      );
    } catch {
      /* mantém o que estava */
    }
  }

  if (!targets.length) return <p className={cx("muted small")}>Nenhum herói selecionado.</p>;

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
    <div className={cx("selected")}>
      <p className={cx("muted small")}>
        A ordem é a prioridade: o primeiro herói escolhe os itens primeiro e um item não se repete entre heróis.
      </p>
      {targets.map((t, i) => (
        <div key={t.code} className={cx(`hero ${open === t.code ? "open" : ""}`)}>
          <div className={cx("hero-head")}>
            <span className={cx("muted")}>{i + 1}.</span>
            {t.icon && <img src={t.icon} alt="" />}
            <div className={cx("grow")}>
              <div className={cx("name")}>{t.name}</div>
              <div className={cx("muted small")}>
                {setsText(t)} · {mainsText(t)}
              </div>
              <Button
                className={cx(`x-pill ${extrasInfo[t.code]?.label ? "set" : ""} ${extrasOpen === t.code ? "on" : ""}`)}
                onClick={() => setExtrasOpen(extrasOpen === t.code ? null : t.code)}
                title="Artefato, imprint, EE e outros bônus fora do gear. Entram no cálculo das builds."
              >
                <span aria-hidden="true">◈</span>
                {extrasInfo[t.code]?.label ||
                  (t.source === "samuh" ? "Artefato, imprint e EE: usando os da build do Samuh · trocar" : "+ Artefato, imprint e EE")}
              </Button>
            </div>
            {owned.has(t.code) && <span className={cx("badge")}>na sua conta</span>}
            <FilterChips t={t} />
            <span className={cx(`badge ${t.source === "samuh" ? "ref" : "man"}`)}>
              {t.source === "samuh" ? "Build do Samuh" : "Alvo manual"}
            </span>
            <Button
              size="icon"
              onClick={() => openManualGear(t.code)}
              title="Cadastrar à mão o equipamento atual (para herói que o gear.txt ainda não traz)"
            >
              ✎ Gear
            </Button>
            <Button size="icon" onClick={() => setOpen(open === t.code ? null : t.code)}>
              {open === t.code ? "Fechar" : "Ajustar"}
            </Button>
            <Button size="icon" onClick={() => move(i, -1)} title="Subir">
              ▲
            </Button>
            <Button size="icon" onClick={() => move(i, 1)} title="Descer">
              ▼
            </Button>
            <Button size="icon" onClick={() => remove(i)} title="Remover">
              ✕
            </Button>
          </div>
          {extrasOpen === t.code && (
            <div className={cx("hero-extras")}>
              <ExtrasEditor
                code={t.code}
                suggest={t.artifact}
                fallback={t.source === "samuh" && !extrasInfo[t.code]?.selected ? bonusText(t.bonus) : ""}
                onSaved={(info) => extrasSaved(t.code, info)}
              />
              <p className={cx("muted small x-note")}>
                Salvo para este herói: entra no cálculo ao clicar em <b>Gerar builds</b> e também nos status da aba Prioridades.
              </p>
            </div>
          )}
          {open === t.code && (
            <div className={cx("hero-open")}>
              <SpineStage code={t.code} className={cx("edit-stage")} />
              <TargetEditor t={t} onChange={(patch) => update(i, patch)} />
            </div>
          )}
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

function TargetEditor({ t, onChange }: any) {
  const sets = [0, 1, 2].map((r) => t.sets?.[r] || { set: "", pieces: 2 });
  const changeSet = (r, patch) => {
    const next = sets.map((s, j) => (j === r ? { ...s, ...patch } : s)).filter((s) => s.set);
    onChange({ sets: next });
  };

  return (
    <div className={cx("hero-body")}>
      <div className={cx("grid2")}>
        <div className={cx("box")}>
          <h4>Sets exigidos</h4>
          {sets.map((s, r) => (
            <div className={cx("row")} key={r}>
              <Select value={s.set} onChange={(e) => changeSet(r, { set: e.target.value, pieces: s.pieces || 2 })}>
                <option value="">—</option>
                {Object.entries(SET_PT).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
              <Select value={s.pieces} onChange={(e) => changeSet(r, { pieces: +e.target.value })}>
                {[2, 4, 6].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
              <span className={cx("muted small")}>peças</span>
            </div>
          ))}
          <h4 className={cx("mains-title")}>Status principal</h4>
          {["necklace", "ring", "boots"].map((slot) => (
            <div className={cx("row")} key={slot}>
              <span className={cx("mains-slot")}>{SLOT_PT[slot]}</span>
              <Select
                value={t.mains?.[slot]?.[0] || ""}
                onChange={(e) => onChange({ mains: { ...(t.mains || {}), [slot]: e.target.value ? [e.target.value] : [] } })}
              >
                <option value="">qualquer</option>
                {MAIN_OPTS[slot].map((m) => (
                  <option key={m} value={m}>
                    {STAT_PT[m]}
                  </option>
                ))}
              </Select>
            </div>
          ))}
        </div>

        <div className={cx("box")}>
          <h4>Status: base e {t.ref ? "referência" : "peso"}</h4>
          <table>
            <thead>
              <tr>
                <th>Status</th>
                <th>Base</th>
                <th>{t.ref ? "Ref." : "Peso"}</th>
              </tr>
            </thead>
            <tbody>
              {STATS.map((s) => (
                <tr key={s}>
                  <td>{STAT_PT[s]}</td>
                  <td>{fmt(s, t.base?.[s])}</td>
                  <td>
                    {t.ref ? (
                      fmt(s, t.ref[s])
                    ) : (
                      <Input
                        type="number"
                        step="0.1"
                        value={t.weights?.[s] ?? ""}
                        placeholder="peso"
                        onChange={(e) => onChange({ weights: setField(t.weights, s, numOrNull(e.target.value)) })}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <StatFilters t={t} onChange={onChange} />
    </div>
  );
}

// Filtros de mínimo/máximo, como no Fribbels: status finais e métricas derivadas.
const DERIVED_PT = {
  ehp: "EHP",
  dmg: "Dano médio",
  mcdmg: "Dano crítico máx.",
  dmgps: "Dano × velocidade",
  ehpps: "EHP × velocidade",
};
const DERIVED_HINT = {
  ehp: "Vida efetiva: vida × (defesa/300 + 1)",
  dmg: "Dano médio de um golpe, pela chance e dano crítico",
  mcdmg: "Ataque × dano crítico",
  dmgps: "Dano médio × velocidade / 1000",
  ehpps: "EHP × velocidade / 1000",
};
const FILTER_SHORT = { atk: "Atq", hp: "Vida", def: "Def", spd: "Vel", chc: "Crít", chd: "D.crít", eff: "Efic", efr: "Res", ...DERIVED_PT };
const isPctStat = (k) => ["chc", "chd", "eff", "efr"].includes(k);

function filterList(t) {
  const out: any[] = [];
  for (const k of [...STATS, ...Object.keys(DERIVED_PT)]) {
    const lo = t.min?.[k],
      hi = t.max?.[k];
    if (lo == null && hi == null) continue;
    const u = isPctStat(k) ? "%" : "";
    const txt = lo != null && hi != null ? `${lo}${u}–${hi}${u}` : lo != null ? `≥ ${lo}${u}` : `≤ ${hi}${u}`;
    out.push(`${FILTER_SHORT[k]} ${txt}`);
  }
  return out;
}

function FilterChips({ t }: any) {
  const list = filterList(t);
  if (!list.length) return null;
  return (
    <span className={cx("badge filt")} title={`Filtros: ${list.join(", ")}`}>
      ⧩ {list.length > 2 ? `${list.slice(0, 2).join(" · ")} +${list.length - 2}` : list.join(" · ")}
    </span>
  );
}

function StatFilters({ t, onChange }: any) {
  const n = filterList(t).length;
  const row = (k, label, hint?) => (
    <div className={cx("f-row")} key={k} title={hint}>
      <span>{label}</span>
      <Input
        type="number"
        placeholder="mín."
        value={t.min?.[k] ?? ""}
        onChange={(e) => onChange({ min: setField(t.min, k, numOrNull(e.target.value)) })}
      />
      <Input
        type="number"
        placeholder="máx."
        value={t.max?.[k] ?? ""}
        onChange={(e) => onChange({ max: setField(t.max, k, numOrNull(e.target.value)) })}
      />
    </div>
  );
  return (
    <div className={cx("box f-box")}>
      <h4>
        Filtros de status{" "}
        <span className={cx("muted small")}>builds fora destes limites são descartadas (status finais, com sets e bônus)</span>
        {n > 0 && (
          <Button size="icon" className={cx("f-clear")} onClick={() => onChange({ min: {}, max: {} })}>
            Limpar {n} filtro(s)
          </Button>
        )}
      </h4>
      <div className={cx("f-cols")}>
        <div className={cx("f-col")}>
          <div className={cx("f-row f-head")}>
            <span>Status</span>
            <span>Mínimo</span>
            <span>Máximo</span>
          </div>
          {STATS.map((s) => row(s, `${STAT_PT[s]}${isPctStat(s) ? " %" : ""}`))}
        </div>
        <div className={cx("f-col")}>
          <div className={cx("f-row f-head")}>
            <span>Métrica</span>
            <span>Mínimo</span>
            <span>Máximo</span>
          </div>
          {Object.entries(DERIVED_PT).map(([k, label]) => row(k, label, DERIVED_HINT[k]))}
          <p className={cx("muted small f-tip")}>
            Ex.: velocidade mínima 200 e chance crítica mínima 100 para um DPS, ou EHP mínimo 40.000 para um tanque.
          </p>
        </div>
      </div>
    </div>
  );
}
