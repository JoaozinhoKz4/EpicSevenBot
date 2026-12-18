import { useMemo, useState } from "react";
import { Button, ProgressBar, Select, bindStyles } from "../../ui";
import { pct } from "./historyShared";
import { Mini } from "./HistoryParts";
import styles from "./draft.module.css";

const cx = bindStyles(styles);

/** Tabela de win rate por herói: os seus picks ou os heróis do oponente que você enfrentou. */
export function HeroTable({ stats, heroes }: any) {
  const [mode, setMode] = useState("mine");
  const [min, setMin] = useState(1);
  const [sort, setSort] = useState("games");
  const rows = useMemo(() => {
    const decided = (h) => h.wins + h.losses;
    const list = (mode === "mine" ? stats.heroes : stats.against) || [];
    return list
      .filter((h) => (min <= 1 ? true : decided(h) >= min))
      .sort((a, b) => {
        if (sort === "wr") return (b.winRate ?? -1) - (a.winRate ?? -1) || decided(b) - decided(a);
        if (sort === "wrAsc") return (a.winRate ?? 2) - (b.winRate ?? 2) || decided(b) - decided(a);
        return b.games - a.games || b.wins - a.wins;
      });
  }, [stats, mode, min, sort]);

  return (
    <div className={cx("dh-table-wrap")}>
      <div className={cx("row")}>
        <div className={cx("seg")}>
          <Button className={cx(mode === "mine" ? "on" : "")} onClick={() => setMode("mine")}>
            Meus heróis
          </Button>
          <Button className={cx(mode === "against" ? "on" : "")} onClick={() => setMode("against")}>
            Contra (heróis do oponente)
          </Button>
        </div>
        <label className={cx("small")}>
          Mínimo de partidas com resultado
          <Select value={min} onChange={(e) => setMin(Number(e.target.value))}>
            {[1, 3, 5, 10].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </label>
        <label className={cx("small")}>
          Ordem
          <Select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="games">Mais jogados</option>
            <option value="wr">Maior win rate</option>
            <option value="wrAsc">Menor win rate</option>
          </Select>
        </label>
      </div>
      <p className={cx("muted small")}>
        {mode === "mine"
          ? "Seu win rate com cada herói que você pickou. Herói que levou pós-ban não jogou, então conta só na coluna de pós-bans."
          : "Seu win rate nas partidas em que o oponente tinha o herói em campo (depois do seu pós-ban)."}
      </p>
      {!rows.length ? (
        <p className={cx("muted small")}>Nada com esse filtro ainda.</p>
      ) : (
        <table className={cx("dh-table")}>
          <thead>
            <tr>
              <th>Herói</th>
              <th>Jogos</th>
              <th>V</th>
              <th>D</th>
              <th>Sem resultado</th>
              {mode === "mine" && <th>Pós-ban</th>}
              <th>Win rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((h) => (
              <tr key={h.code}>
                <td>
                  <span className={cx("dh-hero")}>
                    <Mini code={h.code} heroes={heroes} /> {heroes.get(h.code)?.name || h.name || h.code}
                  </span>
                </td>
                <td>{h.games}</td>
                <td className={cx("good")}>{h.wins}</td>
                <td className={cx("bad")}>{h.losses}</td>
                <td className={cx("muted")}>{h.pending || ""}</td>
                {mode === "mine" && <td className={cx("muted")}>{h.postbanned || ""}</td>}
                <td>
                  <ProgressBar
                    className={cx("dh-bar")}
                    size="xs"
                    tone={h.winRate >= 0.5 ? "good" : "bad"}
                    value={(h.winRate ?? 0) * 100}
                    label="Taxa de vitória"
                  />
                  <b>{pct(h.winRate)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
