import { fmtInt, haveCount, pct, plural } from "./shared";
import { Have, Team } from "./TeamParts";
import styles from "./gvg.module.css";
import { Button, bindStyles } from "../../ui";

const cx = bindStyles(styles);

export function DefenseRow({ d, owned, selected, onSelect, extra, noteCount }: any) {
  const sols = d.counters.length + d.community.length + d.reports.length;
  return (
    <Button className={cx(`g-row ${selected ? "on" : ""}`)} onClick={() => onSelect(d.id)}>
      <span className={cx("g-rank")}>{d.rank ? `#${d.rank}` : "–"}</span>
      <Team team={d.heroes} owned={extra === "mine" ? owned : null} size={32} />
      <span className={cx("g-row-nums")}>
        {d.battles ? (
          <>
            <span title="Batalhas contra essa defesa no relatório">{fmtInt(d.battles)} lutas</span>
            <span className={cx(`g-hold ${d.holdRate >= 0.09 ? "hi" : ""}`)} title="Quantas vezes a defesa segurou o ataque">
              segura {pct(d.holdRate)}
            </span>
          </>
        ) : (
          <span className={cx("muted")}>fora do top 50{d.teams ? ` · ${plural(d.teams, "time", "times")} no E7GW` : ""}</span>
        )}
      </span>
      <span className={cx("g-row-tags")}>
        {d.counters.length > 0 && (
          <span className={cx("g-tag")} title="Times com placar registrado">
            {plural(d.counters.length, "ataque", "ataques")}
          </span>
        )}
        {d.community.length > 0 && (
          <span className={cx("g-tag com")} title="Soluções explicadas pela comunidade">
            {plural(d.community.length, "dica", "dicas")}
          </span>
        )}
        {d.reports.length > 0 && (
          <span className={cx("g-tag rep")} title="Relatos do EpicSevenBuilds">
            {plural(d.reports.length, "relato", "relatos")}
          </span>
        )}
        {noteCount > 0 && (
          <span className={cx("g-tag note")} title="Suas notas">
            📝 {noteCount}
          </span>
        )}
        {!sols && !d.fetched && (
          <span className={cx("g-tag muted")} title="Abra e clique em Buscar no E7GW">
            sem dados
          </span>
        )}
        {extra === "enemy" && owned.size > 0 && d.counters.some((c) => haveCount(c.heroes, owned) === 3) && (
          <span className={cx("g-tag ok")} title="Você tem os 3 heróis de algum time que derruba essa defesa">
            dá pra atacar
          </span>
        )}
        {extra === "mine" && <Have team={d.heroes} owned={owned} />}
      </span>
    </Button>
  );
}
