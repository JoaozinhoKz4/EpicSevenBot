import SpineStage from "../SpineStage";
import { SetsInUse, StatStrip } from "../Results";
import ExtrasEditor from "../ExtrasEditor";
import { className, elementName } from "../draft/draftLogic";
import { Button, HeroIcon, ProgressBar, bindStyles } from "../../ui";
import { level } from "./shared";
import styles from "./priority.module.css";

const cx = bindStyles(styles);

export function Bar({ label, value }: any) {
  return (
    <div className={cx("p-bar")} title={`${label}: ${value} de 100`}>
      <span className={cx("p-bar-label")}>{label}</span>
      <ProgressBar className={cx("p-bar-track")} tone={level(value)} value={value} minVisible={2} />
      <span className={cx("p-bar-n")}>{value}</span>
    </div>
  );
}

export function Stars({ n }: any) {
  return n ? (
    <span className={cx("p-stars")} title={`${n} estrelas`}>
      {"★".repeat(n)}
    </span>
  ) : null;
}

export function HeroDetail({ hero, tiers, manualTier, onMove, onExtras, stageRef, focus, focusLabel }: any) {
  if (!hero) return <div className={cx("p-detail empty muted")}>Clique num herói para ver por que ele está nessa faixa.</div>;
  const tierLabel = (k) => tiers.find((t) => t.key === k)?.label || k;
  const auto = hero.tier;
  const shown = manualTier || auto;
  return (
    <div className={cx("p-detail")}>
      <div className={cx("p-stage-wrap")} ref={stageRef}>
        <SpineStage key={hero.code} code={hero.code} className={cx("p-stage")} />
        <span className={cx(`p-stage-tier t-${shown}`)}>{tierLabel(shown)}</span>
      </div>
      <div className={cx("p-detail-head")}>
        <HeroIcon code={hero.code} size={36} />
        <div className={cx("grow")}>
          <div className={cx("p-detail-name")}>{hero.name}</div>
          <div className={cx("muted small")}>
            <Stars n={hero.rarity} />{" "}
            {hero.attribute && (
              <span className={cx("el-tag")} data-el={hero.attribute}>
                {elementName(hero.attribute)}
              </span>
            )}
            {className(hero.role) && `${hero.attribute ? " · " : ""}${className(hero.role)}`}
          </div>
        </div>
        <span className={cx(`p-score big ${level(hero.score)}`)} title={`Nota ${focus === "all" ? "geral" : `em ${focusLabel}`} (0 a 100)`}>
          {hero.score}
        </span>
      </div>
      <div className={cx(`p-bars focus-${focus}`)}>
        <Bar label="RTA" value={hero.rtaScore} />
        <Bar label="PVE" value={hero.pveScore} />
        <Bar label="GvG" value={hero.gvgScore ?? 0} />
      </div>
      {hero.why.length ? (
        <ul className={cx("p-why")}>
          {/* O modo em foco vem primeiro. */}
          {[...hero.why]
            .sort((a, b) => Number(b.kind === focus) - Number(a.kind === focus))
            .map((w, i) => (
              <li key={i} className={cx(`${w.kind} ${focus !== "all" && w.kind !== focus ? "dim" : ""}`)}>
                {w.text}
              </li>
            ))}
        </ul>
      ) : (
        <p className={cx("muted small")}>Não aparece entre os heróis usados no RTA, nos estágios de PVE nem na GvG.</p>
      )}
      {hero.build ? (
        <div className={cx("p-build")}>
          <h4>
            Status atuais{" "}
            <span className={cx("muted small")}>
              {hero.build.items.length} de 6 itens · {hero.build.extrasLabel || "sem artefato, imprint e EE"}
            </span>
          </h4>
          <StatStrip stats={hero.build.stats} />
          <div className={cx("muted small p-derived")}>
            EHP {hero.build.ehp.toLocaleString("pt-BR")} · Dano médio {hero.build.dmg.toLocaleString("pt-BR")}
          </div>
          <SetsInUse items={hero.build.items} />
        </div>
      ) : (
        <p className={cx("muted small")}>Sem equipamento no gear enviado.</p>
      )}
      <div className={cx("p-extras")}>
        <h4>
          Bônus fora do gear <span className={cx("muted small")}>entra nos status acima e na aba Builds</span>
        </h4>
        <ExtrasEditor key={hero.code} code={hero.code} onSaved={onExtras} compact />
      </div>
      <div className={cx("p-move")}>
        <span className={cx("muted small")}>Mover para{focus !== "all" ? ` (foco ${focusLabel})` : ""}</span>
        {tiers.map((t) => (
          <Button key={t.key} className={cx(shown === t.key ? "on" : "")} onClick={() => onMove(hero.code, t.key === auto ? null : t.key)}>
            {t.label}
          </Button>
        ))}
        {manualTier && (
          <Button size="icon" title="Voltar para a faixa calculada" onClick={() => onMove(hero.code, null)}>
            ↺ automático
          </Button>
        )}
      </div>
    </div>
  );
}
