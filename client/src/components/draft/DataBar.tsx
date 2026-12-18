import { Button, ProgressBar, Select, bindStyles } from "../../ui";
import { fmtDate, fmtInt } from "./shared";
import styles from "./draft.module.css";

const cx = bindStyles(styles);

export function DataBar({ status, info, season, setSeason, onUpdate }: any) {
  const job = status?.job;
  const cached = new Set((status?.cached || []).map((c) => c.code));
  const seasons = status?.siteSeasons?.length ? status.siteSeasons : status?.cached || [];
  const selected = season || info?.season || "";
  return (
    <section className={cx("d-databar")}>
      <div className={cx("row")}>
        <label>
          Temporada{" "}
          <Select value={selected} onChange={(e) => setSeason(e.target.value)}>
            {!seasons.length && <option value="">(nenhuma baixada)</option>}
            {seasons.slice(0, 8).map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
                {cached.has(s.code) ? "" : " (não baixada)"}
              </option>
            ))}
          </Select>
        </label>
        {info && (
          <span className={cx("muted small")}>
            {fmtInt(info.gamesCount)} partidas Champion+ · atualizado em {fmtDate(info.fetchedAt)}
          </span>
        )}
        <span className={cx("grow")} />
        <Button disabled={job?.running} onClick={() => onUpdate(selected || null)}>
          {job?.running ? "Baixando..." : cached.has(selected) ? "Atualizar dados" : "Baixar dados"}
        </Button>
      </div>
      {job?.running && (
        <ProgressBar
          className={cx("d-progress")}
          size="lg"
          tone="info"
          value={job.total ? (100 * job.done) / job.total : 0}
          minVisible={3}
          label="Download dos dados de RTA"
        >
          {job.total ? `Baixando heróis ${job.done}/${job.total}${job.current ? ` · ${job.current}` : ""}` : "Lendo a lista de heróis..."}
        </ProgressBar>
      )}
      {!job?.running && job?.error && <p className={cx("warn")}>Último download: {job.error}</p>}
    </section>
  );
}

/* ---------------- Tabuleiro ---------------- */
