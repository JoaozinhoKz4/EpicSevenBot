import { Button, HeroIcon, bindStyles } from "../../ui";
import { level } from "./shared";
import styles from "./priority.module.css";

const cx = bindStyles(styles);

export function Tile({ hero, manual, selected, onSelect, focus }: any) {
  return (
    <Button
      className={cx(`p-tile ${selected ? "sel" : ""}`)}
      onClick={() => onSelect(hero.code)}
      title={hero.why.map((w) => w.text).join("\n") || "Sem uso registrado"}
    >
      <HeroIcon code={hero.code} size={44} />
      <span className={cx("p-tile-name")}>{hero.name}</span>
      <span className={cx("p-tile-nums")}>
        <span className={cx(`p-chip rta ${focus === "rta" ? "on" : ""}`)} title="Nota no RTA">
          R {hero.rtaScore}
        </span>
        <span className={cx(`p-chip pve ${focus === "pve" ? "on" : ""}`)} title="Nota em PVE">
          P {hero.pveScore}
        </span>
        <span className={cx(`p-chip gvg ${focus === "gvg" ? "on" : ""}`)} title="Nota na GvG">
          G {hero.gvgScore ?? 0}
        </span>
      </span>
      <span className={cx(`p-score ${level(hero.score)}`)}>{hero.score}</span>
      {hero.geared >= 4 && (
        <span className={cx("p-geared")} title={`${hero.geared} itens equipados`}>
          ✓
        </span>
      )}
      {manual && (
        <span className={cx("p-manual")} title="Movido por você">
          ✎
        </span>
      )}
    </Button>
  );
}
