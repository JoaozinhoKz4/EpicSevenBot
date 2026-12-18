import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PHASES, actionFor, deriveState, phaseOf, turnText } from "./draftLogic";
import DraftHistory from "./DraftHistory";
import { DraftResult } from "./HistoryParts";
import { rtaApi } from "../../api";
import { SAVE_KEY, loadSaved } from "./shared";
import { DataBar } from "./DataBar";
import { TeamColumn, WinBar } from "./Board";
import { Advice } from "./Advice";
import { HeroGrid } from "./HeroGrid";
import styles from "./draft.module.css";
import { Button, Select, bindStyles } from "../../ui";

const cx = bindStyles(styles);

export default function DraftTab({ owned: ownedList, built: builtList = [] }: any) {
  const saved = useRef(loadSaved()).current;
  const [setup, setSetup] = useState(saved.setup);
  const [actions, setActions] = useState(saved.actions);
  const [season, setSeason] = useState(saved.season || "");
  const [onlyOwned, setOnlyOwned] = useState(saved.onlyOwned);
  const [onlyBuilt, setOnlyBuilt] = useState(Boolean(saved.onlyBuilt));
  const [status, setStatus] = useState<any>(null);
  const [catalog, setCatalog] = useState<any>(null);
  const [rec, setRec] = useState<any>(null);
  const [error, setError] = useState("");
  const ownedAll = useMemo(() => new Set(ownedList), [ownedList]);
  const built = useMemo(() => new Set(builtList), [builtList]);
  const useBuilt = onlyBuilt && built.size > 0;
  // Conjunto que marca (✓) e filtra as sugestões: montados quando o filtro deles está ligado.
  const owned = useBuilt ? built : ownedAll;

  const s = useMemo(() => deriveState(setup, actions), [setup, actions]);
  const ph = useMemo(() => phaseOf(s), [s]);
  const heroes = useMemo(() => new Map((catalog?.heroes || []).map((h) => [h.code, h])), [catalog]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ setup, actions, season, onlyOwned, onlyBuilt }));
    } catch {
      /* armazenamento indisponível */
    }
  }, [setup, actions, season, onlyOwned, onlyBuilt]);

  // Status do download (consulta a cada 1,5 s enquanto baixa).
  const refreshStatus = useCallback(
    () =>
      rtaApi
        .status()
        .then(setStatus)
        .catch((e: any) => setError(e.message)),
    [],
  );
  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);
  const running = status?.job?.running;
  const lastFinished = status?.job?.running === false ? status?.cached?.map((c) => c.fetchedAt).join() : "";
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(refreshStatus, 1500);
    return () => clearInterval(t);
  }, [running, refreshStatus]);

  // Catálogo de heróis da temporada escolhida.
  useEffect(() => {
    rtaApi
      .heroes(season)
      .then((c) => {
        setCatalog(c);
        setError("");
      })
      .catch((e: any) => {
        setCatalog(null);
        setError(e.message);
      });
  }, [season, lastFinished]);

  // Recomendações a cada mudança.
  useEffect(() => {
    if (!catalog) return undefined;
    let alive = true;
    setRec(null);
    rtaApi
      .recommend({ season: catalog.season, state: s, onlyOwned: onlyOwned && ownedAll.size > 0, onlyBuilt: useBuilt })
      .then((r) => alive && setRec(r))
      .catch((e: any) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [catalog, s, onlyOwned, useBuilt, ownedAll.size]);

  const act = (code) => {
    const a = actionFor(s, ph, code);
    if (a) setActions((xs) => [...xs, a]);
  };
  // Remover um herói desfaz essa ação e tudo o que veio depois (a ordem do draft depende disso).
  const removeFrom = (target) => {
    setActions((xs) => {
      const i = xs.findIndex((a) => a.type === target.type && a.side === target.side && a.code === target.code);
      return i < 0 ? xs : xs.slice(0, i);
    });
  };
  const undo = () => setActions((xs) => xs.slice(0, -1));
  const reset = () => setActions([]);
  const changeSetup = (patch) => {
    setSetup((x) => ({ ...x, ...patch }));
    setActions([]);
  };
  const update = (seasonCode) =>
    rtaApi
      .update(seasonCode)
      .then((r) => setStatus(r.status))
      .catch((e: any) => setError(e.message));

  const hasCache = (status?.cached || []).length > 0;
  const winLabel = ph.phase === "result" ? "resultado final (4 x 4)" : "chance estimada agora";

  return (
    <main className={cx("draft")}>
      <DataBar status={status} info={catalog} season={season} setSeason={setSeason} onUpdate={update} />

      {!catalog && (
        <section>
          {running ? (
            <p>
              <span className={cx("spinner")} /> Baixando as estatísticas de RTA pela primeira vez. Leva cerca de 1 minuto...
            </p>
          ) : (
            <p className={cx("err")}>
              {error || "Carregando..."}
              {!hasCache && !running && " Clique em Baixar dados."}
            </p>
          )}
        </section>
      )}

      {catalog && (
        <div className={cx(`d-work ${ph.phase === "result" ? "solo" : ""}`)}>
          <div className={cx("d-main pane")}>
            <section>
              <div className={cx("row")}>
                <label>
                  Primeiro pick{" "}
                  <Select value={setup.first} onChange={(e) => changeSetup({ first: e.target.value })}>
                    <option value="me">Eu</option>
                    <option value="opp">Oponente</option>
                  </Select>
                </label>
                <label>
                  Pré-bans por jogador{" "}
                  <Select value={setup.prebanCount} onChange={(e) => changeSetup({ prebanCount: +e.target.value })}>
                    {[0, 1, 2].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </Select>
                </label>
                <label title="Herói nessa posição não pode levar pós-ban">
                  Pick protegido{" "}
                  <Select value={setup.protectedSlot} onChange={(e) => changeSetup({ protectedSlot: +e.target.value })}>
                    <option value={0}>nenhum</option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}º pick de cada time
                      </option>
                    ))}
                  </Select>
                </label>
                <label title={ownedAll.size ? "" : "Importe o gear.txt (botão no cabeçalho) para saber seus heróis"}>
                  <input
                    type="checkbox"
                    disabled={!ownedAll.size || useBuilt}
                    checked={(onlyOwned || useBuilt) && ownedAll.size > 0}
                    onChange={(e) => setOnlyOwned(e.target.checked)}
                  />{" "}
                  Sugerir só heróis da minha conta{ownedAll.size ? ` (${ownedAll.size})` : ""}
                </label>
                <label title="Heróis com pelo menos 4 peças equipadas no seu gear atual (inclui o gear manual)">
                  <input type="checkbox" disabled={!built.size} checked={useBuilt} onChange={(e) => setOnlyBuilt(e.target.checked)} /> Só
                  heróis montados{built.size ? ` (${built.size})` : ""}
                </label>
                <span className={cx("grow")} />
                <Button disabled={!actions.length} onClick={undo}>
                  Desfazer
                </Button>
                <Button disabled={!actions.length} onClick={reset}>
                  Recomeçar
                </Button>
              </div>
              {!owned.size && (
                <p className={cx("muted small")}>
                  Para sugerir só heróis da sua conta, importe o gear.txt pelo botão no cabeçalho uma vez. Ele fica salvo, mesmo reiniciando
                  o bot.
                </p>
              )}
              {(onlyOwned || useBuilt) && owned.size > 0 && (
                <p className={cx("muted small")}>
                  {useBuilt ? "Sugerindo só heróis montados (✓). " : ""}Filtro ativo nas sugestões dos seus picks. Pré-bans e picks do
                  oponente continuam considerando todos os heróis.
                </p>
              )}
              <div className={cx("d-steps")}>
                {PHASES.map(([k, label]) => (
                  <span
                    key={k}
                    className={cx(
                      `d-step ${ph.phase === k ? "on" : ""} ${PHASES.findIndex((p) => p[0] === ph.phase) > PHASES.findIndex((p) => p[0] === k) ? "done" : ""}`,
                    )}
                  >
                    {label}
                  </span>
                ))}
                <b className={cx(`d-turn ${ph.turn || ""}`)}>{turnText(ph)}</b>
              </div>
              <WinBar p={rec?.winProb} label={winLabel} />
              {ph.phase === "result" && (
                <DraftResult draft={rec?.savedDraft} onChange={(d) => setRec((x) => (x ? { ...x, savedDraft: d } : x))} />
              )}
              <div className={cx("d-board")}>
                <TeamColumn side="me" s={s} ph={ph} heroes={heroes} removeFrom={removeFrom} contrib={rec?.contrib?.me} />
                <div className={cx("d-advice")}>
                  <Advice
                    rec={rec}
                    ph={ph}
                    s={s}
                    act={act}
                    owned={owned}
                    heroes={heroes}
                    filterLabel={useBuilt ? "Só heróis montados" : onlyOwned && ownedAll.size ? "Sugerir só heróis da minha conta" : ""}
                  />
                </div>
                <TeamColumn side="opp" s={s} ph={ph} heroes={heroes} removeFrom={removeFrom} contrib={rec?.contrib?.opp} />
              </div>
              {error && <p className={cx("err")}>{error}</p>}
              <p className={cx("muted small")}>
                Como funciona: a chance de vitória soma a força de cada herói (win rate suavizado), a sinergia entre os parceiros e os
                confrontos contra o time inimigo, tudo a partir de partidas de RTA no rank Champion ou acima. É uma estimativa, não uma
                garantia.
              </p>
            </section>
          </div>
          {ph.phase !== "result" && (
            <HeroGrid list={catalog.heroes} s={s} ph={ph} act={act} owned={owned} onlyOwned={onlyOwned || useBuilt} />
          )}
        </div>
      )}
      <DraftHistory heroes={heroes} refreshKey={`${rec?.savedDraft?.id || ""}:${rec?.savedDraft?.result || ""}`} />
    </main>
  );
}
