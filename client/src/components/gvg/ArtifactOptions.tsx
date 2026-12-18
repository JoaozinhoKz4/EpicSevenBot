import { ArtifactIcon, Button, HeroIcon, bindStyles } from "../../ui";
import { uniqSets } from "./shared";
import styles from "./gvg.module.css";

const cx = bindStyles(styles);

/** Opções de artefato por herói de um ataque. */
export function ArtifactOptions({ team, arts, chosen, setChosen }: any) {
  return (
    <div className={cx("g-artopts")}>
      {team.map((h, i) => {
        const opts = arts[h.code] || [];
        return (
          <div key={`${h.name}-${i}`} className={cx("g-artopt")}>
            <div className={cx("g-artopt-head")}>
              <HeroIcon code={h.code} size={26} /> <b>{h.name}</b>
            </div>
            {opts.length ? (
              <div className={cx("g-artopt-list")}>
                {opts.map((o) => {
                  const on = chosen?.[h.code] === o.name;
                  const ex = o.examples?.find((e) => e.spd || e.sets?.length);
                  return (
                    <Button
                      key={o.name}
                      className={cx(`g-artopt-item ${on ? "on" : ""}`)}
                      onClick={() => setChosen?.({ ...chosen, [h.code]: on ? undefined : o.name })}
                      title={setChosen ? (on ? "Tirar da nota" : "Usar esse na nota") : ""}
                    >
                      <ArtifactIcon code={o.code} size={22} />
                      <span className={cx("grow")}>
                        <span className={cx("g-artopt-name")}>{o.name}</span>
                        <span className={cx("muted small")}>
                          {[o.gvg ? `GvG ×${o.gvg}` : null, o.samuh ? `Samuh ×${o.samuh}` : null, o.mine ? "★ seu" : null]
                            .filter(Boolean)
                            .join(" · ")}
                          {ex ? ` · ex.: ${ex.spd ? `${ex.spd} vel.` : ""}${ex.sets?.length ? ` ${uniqSets(ex.sets)}` : ""}` : ""}
                        </span>
                      </span>
                    </Button>
                  );
                })}
              </div>
            ) : (
              <p className={cx("muted small")}>Sem artefato registrado para esse herói.</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
