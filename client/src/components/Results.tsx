import { useState } from "react";
import SpineStage from "./SpineStage";
import { SetIcon, SlotIcon, StatIcon } from "./Icons";
import { PCT_STATS, SET_PT, SLOT_PT, STATS, STAT_PT, fmt, mainsText, setsText } from "../constants";
import { CompareModal } from "./CompareModal";
import { ShareActions } from "./share/ShareBuild";
import styles from "./Results.module.css";
import { Button, Switch, bindStyles } from "../ui";

const cx = bindStyles(styles);

const pctClass = (p) => (p == null ? "" : p >= 98 ? "good" : p >= 88 ? "mid" : "bad");
const val = (k, v) => (PCT_STATS.has(k) ? `${Math.round(v)}%` : Math.round(v));

const FOUR = new Set([
  "attack",
  "speed",
  "destruction",
  "lifesteal",
  "counter",
  "rage",
  "revenge",
  "injury",
  "protection",
  "reversal",
  "riposte",
  "warfare",
  "weakening",
]);
// Bônus que entram na conta de status (os demais sets têm efeito especial em combate).
const SET_BONUS = {
  health: "Vida +20%",
  defense: "Defesa +20%",
  attack: "Ataque +45%",
  speed: "Velocidade +25%",
  critical: "Chance crít. +12%",
  hit: "Eficácia +20%",
  destruction: "Dano crít. +60%",
  resist: "Resistência +20%",
  revenge: "Velocidade +12%",
  torrent: "Vida −10%",
  warfare: "Vida +20%",
  reversal: "Velocidade +15%",
  weakening: "Velocidade +15%",
};

/** Peças de cada set na build: ativos primeiro, depois peças soltas. */
function setPieces(items) {
  const counts: Record<string, number> = {};
  for (const it of items) counts[it.set] = (counts[it.set] || 0) + 1;
  return Object.entries(counts)
    .map(([set, n]) => {
      const need = FOUR.has(set) ? 4 : 2;
      return { set, n, need, active: Math.floor(n / need) };
    })
    .sort((a, b) => b.active - a.active || b.n - a.n);
}

export function StatStrip({ stats }: any) {
  return (
    <span className={cx("stat-strip")}>
      {STATS.map((s) => (
        <span key={s} className={cx("stat-pill")} title={STAT_PT[s]}>
          <StatIcon stat={s} size={14} />
          {fmt(s, stats[s])}
        </span>
      ))}
    </span>
  );
}

export function SetsInUse({ items }: any) {
  const pieces = setPieces(items);
  return (
    <div className={cx("box")}>
      <h4>Sets em uso</h4>
      <div className={cx("sets-use")}>
        {pieces.map((p) => (
          <div key={p.set} className={cx(`set-row ${p.active ? "" : "inactive"}`)}>
            <SetIcon set={p.set} size={28} />
            <div>
              <div className={cx("set-name")}>
                {SET_PT[p.set] || p.set}
                {p.active > 1 ? ` ×${p.active}` : ""}
              </div>
              <div className={cx("muted small")}>
                {p.n} {p.n === 1 ? "peça" : "peças"}
                {p.active
                  ? SET_BONUS[p.set]
                    ? ` · ${SET_BONUS[p.set]}${p.active > 1 ? ` (×${p.active})` : ""}`
                    : " · efeito especial"
                  : ` · incompleto (${p.need} para ativar)`}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Results({ results }: any) {
  return (
    <div id="results" className={cx("results")}>
      {results.map((h) => (
        <HeroResult key={h.code} h={h} />
      ))}
    </div>
  );
}

function HeroResult({ h }: any) {
  const [open, setOpen] = useState<number | string>(0);
  const [withImprint, setWithImprint] = useState(true);
  const off = !withImprint && h.noImprint;
  const ref = off ? h.noImprint.ref : h.target?.ref;
  const eq = off ? h.noImprint.equipped : h.equipped;
  const builds = off ? h.noImprint.builds : h.builds || [];
  const eqIds = new Set((eq?.items || []).map((it) => it.id));
  const EQ = "eq";
  return (
    <div className={cx("res-hero")}>
      <SpineStage code={h.code} className={cx("res-stage")} />
      <div className={cx("res-main")}>
        <h3>
          {h.name} <CompareButton code={h.code} name={h.name} />
        </h3>
        <div className={cx("muted small")}>
          Alvo: {setsText(h.target)} · {mainsText(h.target)}
          {h.combos ? ` · ${h.combos.toLocaleString("pt-BR")} combinações em ${h.seconds}s` : ""}
        </div>
        {(h.warnings || []).map((w) => (
          <div key={w} className={cx("warn")}>
            ⚠ {w}
          </div>
        ))}
        {h.reforge?.length > 0 && (
          <div className={cx("reforge-tip")}>
            🔨 Para a melhor build, reforje: {h.reforge.map((r: any) => SLOT_PT[r.slot]).join(", ")}. As peças marcadas abaixo já aparecem
            com os valores de lv90 (rolls estimados como no Fribbels).
          </div>
        )}
        {h.error && !h.builds?.length && <div className={cx("err")}>{h.error}</div>}
        <ImprintBar imp={h.imprint} canToggle={Boolean(h.noImprint)} on={withImprint} setOn={setWithImprint} />
        {eq ? (
          <BuildCard b={eq} kind="equipped" refStats={ref} hero={h} open={open === EQ} onToggle={() => setOpen(open === EQ ? -1 : EQ)} />
        ) : (
          <div className={cx("muted small eq-none")}>Sem equipamento neste herói no gear.txt importado.</div>
        )}
        {builds.map((b, i) => (
          <BuildCard
            key={i}
            b={b}
            kind={i === 0 ? "best" : "alt"}
            refStats={ref}
            eq={eq}
            eqIds={eqIds}
            hero={h}
            open={open === i}
            onToggle={() => setOpen(open === i ? -1 : i)}
          />
        ))}
      </div>
    </div>
  );
}

const impStat = (key, value) => {
  if (!key) return "";
  const pct = key.endsWith("_pct");
  const stat = pct ? key.slice(0, -4) : key;
  return `${STAT_PT[stat] || stat} +${value}${pct || PCT_STATS.has(stat) ? "%" : ""}`;
};
const MODE_PT = { proprio: "foco no herói", time: "equipe, não entra nos status dele" };

/** Imprint da build do Samuh (e o seu, se salvo no editor) com o botão de ligar/desligar. */
function ImprintBar({ imp, canToggle, on, setOn }: any) {
  if (!imp) return null;
  const { samuh, mine, usingMine } = imp;
  return (
    <div className={cx(`imprint-bar ${on ? "" : "off"}`)}>
      <div className={cx("imp-text small")}>
        {samuh && (
          <span>
            Imprint do Samuh: <b>{samuh.grade}</b>
            {samuh.key ? ` · ${impStat(samuh.key, samuh.value)}` : ""}{" "}
            <span className={cx("muted")}>({MODE_PT[samuh.mode] || "modo não informado, contado como foco no herói"})</span>
          </span>
        )}
        {usingMine && (
          <span>
            Seu imprint (editor): <b>{mine ? `${mine.grade} · ${impStat(mine.key, mine.value)}` : "nenhum"}</b>
          </span>
        )}
      </div>
      {canToggle && (
        <Switch
          checked={on}
          onCheckedChange={setOn}
          title="Desligado, o imprint sai das builds, da equipada e da referência (mesmas peças)"
          label={<span className={cx("small")}>{on ? "Com imprint" : "Sem imprint"}</span>}
        />
      )}
    </div>
  );
}

const diffClass = (d) => (Math.abs(d) < 0.5 ? "zero" : d > 0 ? "up" : "down");
function Diff({ s, a, b }: any) {
  if (a == null || b == null) return null;
  const d = a - b;
  const txt =
    Math.abs(d) < 0.5
      ? "="
      : `${d > 0 ? "+" : "−"}${PCT_STATS.has(s) ? `${Math.round(Math.abs(d))}%` : Math.round(Math.abs(d)).toLocaleString("pt-BR")}`;
  return <span className={cx(`diff ${diffClass(d)}`)}>{txt}</span>;
}

/** Uma build (sugerida ou a equipada) com a tabela Build | Equipada | Referência lado a lado. */
/** Botão "Comparar" ao lado do nome do herói: abre a comparação com a referência e com o histórico. */
function CompareButton({ code, name }: { code: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        className={cx("linkish small")}
        onClick={() => setOpen(true)}
        title="Comparar a build atual com a referência do Samuh e com a build anterior"
      >
        Comparar
      </Button>
      {open && <CompareModal code={code} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

function BuildCard({ b, kind, refStats, eq, eqIds, open, onToggle, hero }: any) {
  const isEq = kind === "equipped";
  const ref = refStats;
  const showEq = !isEq && eq;
  const swaps = showEq ? b.items.filter((it) => !eqIds.has(it.id)).length : null;
  const n = (x) => (x == null ? "–" : x.toLocaleString("pt-BR"));
  return (
    <div className={cx(`build ${open ? "open" : ""} ${isEq ? "equipped" : ""}`)}>
      <div className={cx("build-head")} onClick={onToggle}>
        <span className={cx("score")}>
          {b.score}
          {ref ? "%" : ""}
        </span>
        <span className={cx("set-chips")}>
          {b.sets.length ? (
            b.sets.map((s) => (
              <span key={s.set} className={cx("set-chip")} title={SET_PT[s.set]}>
                <SetIcon set={s.set} size={22} />
                {SET_PT[s.set] || s.set}
                {s.count > 1 ? ` ×${s.count}` : ""}
              </span>
            ))
          ) : (
            <span className={cx("muted")}>sem set completo</span>
          )}
        </span>
        <StatStrip stats={b.stats} />
        {isEq && <span className={cx("badge cur")}>Equipada agora</span>}
        {kind === "best" && <span className={cx("badge ref")}>Recomendada</span>}
        {swaps != null && (
          <span className={cx("badge swaps")} title="Peças desta build que não estão no herói hoje">
            {swaps === 0 ? "igual à equipada" : `troca ${swaps} ${swaps === 1 ? "peça" : "peças"}`}
          </span>
        )}
        {isEq && b.missing?.length > 0 && <span className={cx("badge man")}>faltam {b.missing.map((s) => SLOT_PT[s]).join(", ")}</span>}
      </div>
      {open && (
        <div className={cx("build-body")}>
          <div className={cx("grid2")}>
            <div className={cx("box")}>
              <table className={cx("cmp")}>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>{isEq ? "Equipada" : "Possível"}</th>
                    {showEq && <th>Equipada</th>}
                    {ref && (
                      <>
                        <th>Referência</th>
                        <th>%</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {STATS.map((s) => {
                    const p = b.pctOfRef?.[s];
                    return (
                      <tr key={s}>
                        <td>
                          <span className={cx("stat-name")}>
                            <StatIcon stat={s} />
                            {STAT_PT[s]}
                          </span>
                        </td>
                        <td>{fmt(s, b.stats[s])}</td>
                        {showEq && (
                          <td className={cx("muted")}>
                            {fmt(s, eq.stats[s])} <Diff s={s} a={b.stats[s]} b={eq.stats[s]} />
                          </td>
                        )}
                        {ref && (
                          <>
                            <td className={cx("muted")}>{fmt(s, ref[s])}</td>
                            <td className={cx(`pct ${pctClass(p)}`)}>{p == null ? "–" : `${Math.round(p)}%`}</td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                  {[
                    ["ehp", "EHP"],
                    ["dmg", "Dano médio"],
                  ].map(([k, label]) => (
                    <tr key={k}>
                      <td>{label}</td>
                      <td>{n(b.derived[k])}</td>
                      {showEq && (
                        <td className={cx("muted")}>
                          {n(eq.derived[k])} <Diff s={k} a={b.derived[k]} b={eq.derived[k]} />
                        </td>
                      )}
                      {ref && (
                        <>
                          <td />
                          <td />
                        </>
                      )}
                    </tr>
                  ))}
                  {/* Dano por skill (multiplicadores do Fribbels, alvo com 1500 de defesa): média com a chance de crítico. */}
                  {Object.entries(b.damage || {}).map(([sk, d]: [string, any]) => (
                    <tr
                      key={sk}
                      className={cx("dmg-row")}
                      title={`Normal ${n(d.normal)}${d.crit != null ? ` · crítico ${n(d.crit)}` : ""} · ${d.targets > 1 ? `${d.targets} alvos` : "1 alvo"}. Alvo com 1500 de defesa, sem o bônus de enhance da skill: serve para comparar builds.`}
                    >
                      <td>Dano {sk}</td>
                      <td>{n(d.expected)}</td>
                      {showEq && (
                        <td className={cx("muted")}>
                          {n(eq.damage?.[sk]?.expected)} <Diff s="dmg" a={d.expected} b={eq.damage?.[sk]?.expected} />
                        </td>
                      )}
                      {ref && (
                        <>
                          <td />
                          <td />
                        </>
                      )}
                    </tr>
                  ))}
                  {showEq && (
                    <tr className={cx("score-row")}>
                      <td>Nota</td>
                      <td>
                        {b.score}
                        {ref ? "%" : ""}
                      </td>
                      <td className={cx("muted")}>
                        {eq.score}
                        {ref ? "%" : ""} <Diff s="score" a={b.score} b={eq.score} />
                      </td>
                      {ref && (
                        <>
                          <td />
                          <td />
                        </>
                      )}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <SetsInUse items={b.items} />
            {hero && <ShareActions hero={hero} b={b} />}
          </div>
          <div className={cx("items")}>
            {b.items.map((it) => {
              const here = isEq || eqIds?.has(it.id);
              return (
                <div key={it.id} className={cx(`item ${showEq ? (here ? "same" : "swap") : ""}`)}>
                  <div className={cx("slot")}>
                    <SlotIcon slot={it.slot} />
                    {SLOT_PT[it.slot]}{" "}
                    <span className={cx("muted small")}>
                      +{it.enhance} · nv {it.level}
                    </span>
                    {it.reforged && (
                      <span className={cx("reforge-badge")} title="Valores depois de reforjar (hoje a peça é lv85)">
                        reforjar
                      </span>
                    )}
                  </div>
                  <div className={cx("set")}>
                    <SetIcon set={it.set} size={18} />
                    {SET_PT[it.set] || it.set}
                  </div>
                  <div className={cx("main")}>
                    <StatIcon stat={it.main.type} />
                    {STAT_PT[it.main.type]} {val(it.main.type, it.main.value)}
                  </div>
                  <ul className={cx("subs")}>
                    {Object.entries(it.subs).map(([k, v]) => (
                      <li key={k}>
                        <StatIcon stat={k} size={14} />
                        {STAT_PT[k]} {val(k, v)}
                        {it.reforged?.gain?.[k] ? <span className={cx("reforge-gain")}> (+{val(k, it.reforged.gain[k])})</span> : null}
                      </li>
                    ))}
                  </ul>
                  {showEq && here ? (
                    <div className={cx("eq same")}>Já está neste herói</div>
                  ) : !isEq && it.equippedBy ? (
                    <div className={cx("eq")}>Equipado em: {it.equippedBy}</div>
                  ) : !isEq && showEq ? (
                    <div className={cx("eq free")}>Peça livre</div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
