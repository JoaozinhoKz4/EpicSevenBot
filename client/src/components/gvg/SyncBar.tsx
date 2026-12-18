import { elementName } from "../draft/draftLogic";
import { Button, ProgressBar, bindStyles } from "../../ui";
import { fmtDay, fmtWhen } from "./shared";
import styles from "./gvg.module.css";

const cx = bindStyles(styles);

/** Barra de dados + botão Sync (E7GW e EpicSevenBuilds), com progresso. */
export function SyncBar({ data, sync, onSync }: any) {
  const running = sync?.running;
  const pctDone = sync?.total ? Math.round((sync.done / sync.total) * 100) : 0;
  return (
    <div className={cx("g-syncbar")}>
      <span className={cx("g-sync-info small")}>
        {data.fromSync ? (
          <>
            Relatório do e7bot de <b>{fmtDay(data.report)}</b> · sincronizado em {fmtWhen(data.syncedAt)}
          </>
        ) : (
          <>Cópia que veio com o bot (relatório de {fmtDay(data.report)}). Clique em Sync para baixar o mais novo.</>
        )}
      </span>
      <span className={cx("grow")} />
      {running && (
        <span className={cx("g-sync-prog small")} title={sync.step}>
          <ProgressBar className={cx("g-sync-track")} size="xs" value={pctDone} label="Progresso do Sync" />
          {sync.done}/{sync.total || "?"} · {sync.step}
        </span>
      )}
      {!running && sync?.error && (
        <span className={cx("err small")} title={sync.error}>
          Sync falhou: {sync.error}
        </span>
      )}
      {!running && !sync?.error && sync?.warnings?.length > 0 && <span className={cx("warn small")}>{sync.warnings.join(" · ")}</span>}
      {!running && (sync?.heroes?.added?.length > 0 || sync?.heroes?.elements?.length > 0) && (
        <span className={cx("small text-good")} title="A lista de heróis e tipos foi atualizada no Sync">
          {sync.heroes.added.length > 0 && <>Heróis novos: {sync.heroes.added.join(", ")}. </>}
          {sync.heroes.elements.length > 0 && <>Tipo novo: {sync.heroes.elements.map(elementName).join(", ")}.</>}
        </span>
      )}
      <Button
        variant="primary"
        className={cx("g-syncbtn")}
        disabled={running}
        onClick={onSync}
        title="Atualiza a lista de heróis e tipos (Fribbels, EpicSevenBuilds e E7GW) e baixa de novo as defesas e ataques do E7GW e os relatos do EpicSevenBuilds (leva cerca de 1 minuto)"
      >
        {running ? (
          <>
            <span className={cx("spinner")} /> Sincronizando...
          </>
        ) : (
          "⟳ Sync"
        )}
      </Button>
    </div>
  );
}
