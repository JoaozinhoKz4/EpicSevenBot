// Histórico de builds: cada gear.txt importado com login vira uma foto datada da conta.
// Menu de heróis à esquerda; à direita, as builds do herói ao longo do tempo, com o que fazer
// para voltar cada uma no jogo (onde cada peça está hoje).
import { useEffect, useMemo, useState } from "react";
import { historyApi } from "../../api";
import { SEL_KEY, dateTxt } from "./historyShared";
import { HeroTimeline } from "./HeroTimeline";
import { Uploads } from "./Uploads";
import { cx } from "./styles";
import { Button, Input } from "../../ui";
export default function HistoryTab({ active, gear, onGear }: any) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [sel, setSel] = useState(() => {
    try {
      return localStorage.getItem(SEL_KEY) || null;
    } catch {
      return null;
    }
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!active) return;
    historyApi
      .list()
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e: any) => setError(e.message));
  }, [active, gear, tick]);

  useEffect(() => {
    try {
      if (sel) localStorage.setItem(SEL_KEY, sel);
    } catch {
      /* sem armazenamento */
    }
  }, [sel]);

  const heroes = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.heroes || []).filter((h) => (all || h.builds > 0) && (!term || h.name.toLowerCase().includes(term)));
  }, [data, q, all]);

  useEffect(() => {
    if (data && (!sel || !data.heroes.some((h) => h.id === sel)) && heroes[0]) setSel(heroes[0].id);
  }, [data, heroes, sel]);

  if (error)
    return (
      <main className={cx("history")}>
        <p className={cx("err")}>{error}</p>
      </main>
    );
  if (!data)
    return (
      <main className={cx("history")}>
        <p className={cx("muted")}>
          <span className={cx("spinner")} /> Carregando o histórico...
        </p>
      </main>
    );

  return (
    <>
      <p className={cx("sub tab-sub")}>
        Cada gear.txt importado fica guardado com a data. Veja a build de cada herói ao longo do tempo e volte uma build antiga no jogo.
      </p>
      <main className={cx("history")}>
        <div className={cx("h-left")}>
          <section className={cx("h-menu pane")}>
            <h2>Heróis</h2>
            <Input className={cx("h-search")} placeholder="Buscar herói..." value={q} onChange={(e) => setQ(e.target.value)} />
            <label className={cx("small muted h-all")}>
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Mostrar heróis que nunca tiveram gear
            </label>
            <ul className={cx("h-list")}>
              {heroes.map((h) => (
                <li key={h.id}>
                  <Button className={cx(sel === h.id ? "on" : "")} onClick={() => setSel(h.id)}>
                    {h.icon ? <img src={h.icon} alt="" width={34} height={34} loading="lazy" /> : <span className={cx("h-noico")} />}
                    <span className={cx("h-list-txt")}>
                      <b>{h.name}</b>
                      <span className={cx("muted small")}>
                        {h.builds} {h.builds === 1 ? "build" : "builds"}
                        {h.builds > 1 ? ` · mudou em ${dateTxt(h.lastChange)}` : ""}
                        {!h.inLatest ? " · fora da última importação" : ""}
                      </span>
                    </span>
                    {h.toCheck > 0 && (
                      <span
                        className={cx("h-check")}
                        title={`${h.toCheck} peça(s) da build atual vieram incompletas do gear.txt: confira e ajuste`}
                      >
                        ⚠ {h.toCheck}
                      </span>
                    )}
                    {h.manual && (
                      <span className={cx("h-man")} title="Tem gear manual">
                        ✎
                      </span>
                    )}
                    {h.builds > 1 && (
                      <span className={cx("h-count")} title="Builds diferentes registradas">
                        {h.builds}
                      </span>
                    )}
                  </Button>
                </li>
              ))}
              {!heroes.length && (
                <li className={cx("muted small")}>
                  {data.snapshots.length ? "Nenhum herói encontrado." : "Importe um gear.txt para começar o histórico."}
                </li>
              )}
            </ul>
          </section>
          <Uploads snapshots={data.snapshots} onChange={() => setTick((t) => t + 1)} />
        </div>
        <section className={cx("h-right pane")}>
          <HeroTimeline
            id={sel}
            refreshKey={`${tick}-${data.snapshots[0]?.id}`}
            onChanged={(g) => {
              if (g) onGear?.(g);
              setTick((t) => t + 1);
            }}
          />
        </section>
      </main>
    </>
  );
}
