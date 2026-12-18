import { useMemo, useState } from "react";
import { ELEMENT_PT, actionFor, className, elementName, takenSet, turnText } from "./draftLogic";
import { Button, HeroIcon, Input, Select, bindStyles } from "../../ui";
import { wpClass } from "./shared";
import styles from "./draft.module.css";

const cx = bindStyles(styles);

export function HeroGrid({ list, s, ph, act, owned, onlyOwned }: any) {
  const [q, setQ] = useState("");
  const [el, setEl] = useState("");
  const [onlyMeta, setOnlyMeta] = useState(true);
  const taken = takenSet(s);
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return list.filter(
      (h) => (!query || h.name.toLowerCase().includes(query)) && (!el || h.element === el) && (!onlyMeta || query || h.known),
    );
  }, [list, q, el, onlyMeta]);
  const myTurnPick = ph.phase === "pick" && ph.turn === "me";
  // Na sua vez de escolher, com o filtro ligado, a grade mostra só os heróis do filtro.
  const hideOthers = myTurnPick && onlyOwned && owned.size > 0;
  const shown = hideOthers ? filtered.filter((h) => owned.has(h.code)) : filtered;
  return (
    <section className={cx("d-pool")}>
      <div className={cx("row")}>
        <h2 className={cx("d-pool-title")}>Heróis</h2>
        <Input className={cx("grow")} placeholder="Buscar herói (nome em inglês)" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={el} onChange={(e) => setEl(e.target.value)}>
          <option value="">Todos os elementos</option>
          {[...new Set([...Object.keys(ELEMENT_PT), ...list.map((h) => h.element).filter(Boolean)])].map((k) => (
            <option key={k} value={k}>
              {elementName(k)}
            </option>
          ))}
        </Select>
        <label>
          <input type="checkbox" checked={onlyMeta} onChange={(e) => setOnlyMeta(e.target.checked)} /> Só heróis com dados
        </label>
      </div>
      <p className={cx("muted small")}>{turnText(ph)} Clique num herói para marcar. Ordenados pela taxa de pick/ban.</p>
      <div className={cx("d-grid pane")}>
        {shown.map((h) => {
          const a = actionFor(s, ph, h.code);
          const isTaken = taken.has(h.code);
          const notMine = myTurnPick && onlyOwned && owned.size > 0 && !owned.has(h.code);
          return (
            <Button
              key={h.code}
              className={cx(`d-tile ${isTaken ? "taken" : ""} ${notMine ? "notmine" : ""}`)}
              disabled={!a}
              onClick={() => a && act(h.code)}
              title={`${h.name}${h.element ? ` · ${elementName(h.element)}` : ""}${h.cls ? ` · ${className(h.cls)}` : ""}${h.known ? `\nWR ${h.wr}% · pick/ban ${h.presence}% · pré-ban ${h.prebanRate}%` : "\nsem dados nesta temporada"}`}
            >
              <HeroIcon code={h.code} size={44} dim={isTaken} />
              <span className={cx("d-tile-name")}>{h.name}</span>
              {h.known && <span className={cx(`d-tile-wr pct ${wpClass(h.wr)}`)}>{h.wr}%</span>}
              {owned.has(h.code) && <span className={cx("tick")}>✓</span>}
            </Button>
          );
        })}
      </div>
      <p className={cx("muted small")}>
        {shown.length} herói(s){hideOthers ? " (só os do filtro, na sua vez)" : ""}. ✓ = na sua conta (ou montado, com o filtro de montados
        ligado).
      </p>
    </section>
  );
}

/* ---------------- Aba ---------------- */
