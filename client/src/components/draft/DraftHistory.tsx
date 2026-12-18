import { useCallback, useEffect, useState } from "react";
import { rtaApi } from "../../api";
import { fmt, pct } from "./historyShared";
import { Mini } from "./HistoryParts";
import { MatchForm } from "./MatchForm";
import { HeroTable } from "./HeroTable";
import styles from "./draft.module.css";
import { Button, Select, bindStyles } from "../../ui";

const cx = bindStyles(styles);

/** Histórico de partidas de RTA da conta: resultado de cada uma, win rate geral e por herói. */
export default function DraftHistory({ heroes, refreshKey }: any) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState("all");
  const [season, setSeason] = useState("");
  const [view, setView] = useState("list");

  const load = useCallback(() => {
    return rtaApi
      .drafts(season)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e: any) => setError(e.message));
  }, [season]);
  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const patch = (id, body) =>
    rtaApi
      .patchDraft(id, body)
      .then(load)
      .catch((e: any) => setError(e.message));
  const remove = (id) => {
    if (!window.confirm("Apagar esta partida do histórico?")) return;
    rtaApi
      .removeDraft(id)
      .then(load)
      .catch((e: any) => setError(e.message));
  };
  const editNote = (d) => {
    const note = window.prompt("Nota da partida:", d.note || "");
    if (note !== null) patch(d.id, { note });
  };

  const st = data?.stats;
  const drafts = (data?.drafts || []).filter((d) => filter === "all" || (filter === "pending" ? !d.result : d.result === filter));

  return (
    <section className={cx("dh")}>
      <div className={cx("row")}>
        <h2 className={cx("grow")}>Minhas partidas {st ? <span className={cx("muted small")}>({st.total})</span> : null}</h2>
        {st?.decided > 0 && (
          <span className={cx("small")}>
            <b className={cx("good")}>{st.wins}V</b> <b className={cx("bad")}>{st.losses}D</b> · win rate <b>{pct(st.winRate)}</b>
          </span>
        )}
        <Button
          onClick={() => {
            setAdding((x) => !x);
            setOpen(true);
          }}
        >
          {adding ? "Fechar" : "+ Registrar partida"}
        </Button>
        <Button onClick={() => setOpen((x) => !x)}>{open ? "Esconder" : "Mostrar"}</Button>
      </div>
      <p className={cx("muted small")}>
        Cada draft que chega no resultado entra aqui sozinho, e você também pode registrar uma partida jogada fora do simulador. Marque
        venci ou perdi quando a partida acabar (ou depois) para ver o seu win rate geral e com cada herói.
      </p>
      {st?.pending > 0 && (
        <p className={cx("dh-pending small")}>
          {st.pending === 1 ? "1 partida está sem resultado." : `${st.pending} partidas estão sem resultado.`}{" "}
          <Button
            className={cx("linkish")}
            onClick={() => {
              setOpen(true);
              setView("list");
              setFilter("pending");
            }}
          >
            Marcar agora
          </Button>
        </p>
      )}
      {error && <p className={cx("err")}>{error}</p>}
      {adding && (
        <MatchForm
          heroes={heroes}
          onCancel={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            load();
          }}
        />
      )}
      {open && (
        <>
          <div className={cx("row")}>
            <div className={cx("seg")}>
              <Button className={cx(view === "list" ? "on" : "")} onClick={() => setView("list")}>
                Partidas
              </Button>
              <Button className={cx(view === "heroes" ? "on" : "")} onClick={() => setView("heroes")}>
                Win rate por herói
              </Button>
            </div>
            {data?.seasons?.length > 1 && (
              <label className={cx("small")}>
                Temporada
                <Select value={season} onChange={(e) => setSeason(e.target.value)}>
                  <option value="">Todas</option>
                  {data.seasons.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {st?.calibration && (
              <span
                className={cx("muted small grow")}
                title="Média da chance prevista pelo simulador no fim do draft, comparada com o seu resultado real nessas partidas"
              >
                Previsto pelo simulador: {pct(st.calibration.predicted)} · real: {pct(st.calibration.actual)} ({st.calibration.games}{" "}
                partidas)
              </span>
            )}
          </div>

          {view === "heroes" && st && <HeroTable stats={st} heroes={heroes} />}

          {view === "list" && (
            <>
              <div className={cx("seg small")}>
                {[
                  ["all", "Todas"],
                  ["pending", "Sem resultado"],
                  ["win", "Vitórias"],
                  ["loss", "Derrotas"],
                ].map(([k, label]) => (
                  <Button key={k} className={cx(filter === k ? "on" : "")} onClick={() => setFilter(k)}>
                    {label}
                  </Button>
                ))}
              </div>
              {!drafts.length && (
                <p className={cx("muted small")}>
                  {filter === "all" ? "Nenhuma partida registrada ainda." : "Nenhuma partida com esse filtro."}
                </p>
              )}
              <div className={cx("dh-list")}>
                {drafts.map((d) => (
                  <div key={d.id} className={cx(`dh-row ${d.result || "pending"}`)}>
                    <span className={cx("dh-date small muted")}>
                      {fmt(d.createdAt)}
                      <br />
                      {d.first === "me" ? "1º pick: eu" : "1º pick: oponente"}
                    </span>
                    <span className={cx("dh-team")}>
                      {d.picks.me.map((c) => (
                        <Mini key={c} code={c} heroes={heroes} banned={d.postban?.opp === c} />
                      ))}
                    </span>
                    <span className={cx("dh-vs muted")}>vs</span>
                    <span className={cx("dh-team")}>
                      {d.picks.opp.map((c) => (
                        <Mini key={c} code={c} heroes={heroes} banned={d.postban?.me === c} />
                      ))}
                    </span>
                    <span className={cx("dh-prob small")} title="Chance estimada pelo simulador no fim do draft">
                      {d.winProb != null ? `${Math.round(d.winProb)}%` : ""}
                    </span>
                    <span className={cx("dh-actions")}>
                      <Button
                        className={cx(d.result === "win" ? "on win" : "")}
                        onClick={() => patch(d.id, { result: d.result === "win" ? null : "win" })}
                        title="Venci"
                      >
                        ✓
                      </Button>
                      <Button
                        className={cx(d.result === "loss" ? "on loss" : "")}
                        onClick={() => patch(d.id, { result: d.result === "loss" ? null : "loss" })}
                        title="Perdi"
                      >
                        ✗
                      </Button>
                      <Button onClick={() => editNote(d)} title={d.note ? `Nota: ${d.note}` : "Escrever nota"}>
                        📝
                      </Button>
                      <Button onClick={() => remove(d.id)} title="Apagar do histórico">
                        🗑
                      </Button>
                    </span>
                    {d.note && <span className={cx("dh-note small muted")}>{d.note}</span>}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
