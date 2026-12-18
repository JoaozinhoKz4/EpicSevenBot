import { ArtifactOptions } from "../gvg/ArtifactOptions";
import { Matchup } from "../gvg/MatchupView";
import { RateBar, Team } from "../gvg/TeamParts";
import { Button } from "../../ui";
import { cx, fmtInt, fmtWhen, pct } from "./shared";

export function Have({ codes, owned }: any) {
  if (!owned.size) return null;
  const n = codes.filter((c) => owned.has(c)).length;
  const full = n === codes.length;
  return (
    <span className={cx(`g-have ${full ? "full" : n === codes.length - 1 ? "two" : ""}`)} title="Heróis desse time que estão na sua conta">
      {n}/{codes.length}
    </span>
  );
}

export function KitTag({ kit }: any) {
  if (!kit) return null;
  return (
    <span className={cx("g-tag mu")} title={`Pelo kit: ${kit.counters} counter(s) do seu time, ${kit.threats} ameaça(s) da defesa`}>
      <span className={cx("good")}>✔{kit.counters}</span> <span className={cx("bad")}>⚠{kit.threats}</span>
    </span>
  );
}

export function AttackRow({ a, i, def, owned, arts, kits, open, onToggle, onQuick, onDelete }: any) {
  const g = a.guide;
  return (
    <div className={cx(`g-counter-wrap ${open ? "open" : ""}`)}>
      <Button className={cx(`g-counter a-attack ${owned.size && a.codes.every((c) => owned.has(c)) ? "can" : ""}`)} onClick={onToggle}>
        <span className={cx("g-rank a-rank")}>{i + 1}</span>
        <Team team={a.team} owned={owned} size={36} names arts={arts} />
        <span className={cx("a-src")}>
          {g ? (
            <span className={cx("a-guide")} title={`Guia de Estratégia do jogo, anotado em ${fmtWhen(g.at)}`}>
              <RateBar rate={g.rate} battles={g.battles ?? 0} />
              <span className={cx("muted small")}>{g.battles ? `${fmtInt(g.battles)} lutas` : "lutas ?"} · jogo</span>
            </span>
          ) : (
            <span className={cx("muted small")}>sem dado do jogo</span>
          )}
          {a.wins + a.losses > 0 && (
            <span className={cx("a-mine small")} title="Suas lutas">
              você: <b className={cx("good")}>{a.wins}V</b> <b className={cx("bad")}>{a.losses}D</b>
            </span>
          )}
        </span>
        <span className={cx("g-counter-side")}>
          <Have codes={a.codes} owned={owned} />
          <KitTag kit={a.kit} />
          <span
            className={cx("a-score")}
            title="Nota do ranking: chance de vitória com margem de segurança (mais lutas = mais confiança), ajustada pelo kit"
          >
            {Math.round(a.score)}
          </span>
          <span className={cx("g-caret")}>{open ? "▴" : "▾"}</span>
        </span>
      </Button>
      {open && (
        <div className={cx("g-counter-more")}>
          <div className={cx("row")}>
            <span className={cx("muted small grow")}>Lutou com esse time agora?</span>
            <Button className={cx("g-resbtn")} onClick={() => onQuick(a.codes, "win")}>
              ✓ Venci
            </Button>
            <Button className={cx("g-resbtn")} onClick={() => onQuick(a.codes, "loss")}>
              ✗ Perdi
            </Button>
          </div>
          <h4>Quem countera quem</h4>
          <Matchup attack={a.team} defense={def.team} kits={kits} />
          <h4>Artefatos</h4>
          <ArtifactOptions team={a.team} arts={arts} />
          <h4>Registros</h4>
          <div className={cx("g-tips")}>
            {a.records.map((r) => (
              <div key={r.id} className={cx(`g-tip g-note-card ${r.result || ""}`)}>
                <div className={cx("row")}>
                  {r.kind === "guia" ? (
                    <span className={cx("g-tag com")}>
                      📋 Guia do jogo: {pct(r.rate)}
                      {r.battles ? ` · ${fmtInt(r.battles)} lutas` : ""}
                    </span>
                  ) : r.result === "win" ? (
                    <span className={cx("g-res win")}>✓ Venci</span>
                  ) : (
                    <span className={cx("g-res loss")}>✗ Perdi</span>
                  )}
                  <span className={cx("grow")} />
                  <span className={cx("muted small")}>{fmtWhen(r.at)}</span>
                  <Button className={cx("g-x")} onClick={() => onDelete(r.id)} title="Apagar registro">
                    ×
                  </Button>
                </div>
                {r.text && <p>{r.text}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
