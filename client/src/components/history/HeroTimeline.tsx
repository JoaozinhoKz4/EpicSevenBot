import { useEffect, useState } from "react";
import { openManualGear } from "../ManualGear";
import { historyApi } from "../../api";
import { dateTxt } from "./historyShared";
import { Period } from "./Period";
import { cx } from "./styles";
import { Button } from "../../ui";
export function HeroTimeline({ id, refreshKey, onChanged }: any) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!id) return;
    let alive = true;
    setError("");
    historyApi
      .hero(id)
      .then((d) => alive && setData(d))
      .catch((e: any) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [id, refreshKey]);
  if (!id) return <p className={cx("muted")}>Escolha um herói na lista para ver as builds dele ao longo do tempo.</p>;
  if (error) return <p className={cx("err")}>{error}</p>;
  if (!data || data.hero.id !== id)
    return (
      <p className={cx("muted small")}>
        <span className={cx("spinner")} /> Carregando...
      </p>
    );
  const cur = data.periods.find((p) => p.current);
  const now = cur?.stats;
  const nowSlots = new Set((cur?.items || []).map((it) => it.slot));
  const withGear = data.periods.filter((p) => p.items.length);
  return (
    <>
      <div className={cx("h-hero-head")}>
        {data.hero.icon && <img src={data.hero.icon} alt="" width={56} height={56} className={cx("h-hero-ico")} />}
        <div>
          <h2>
            {data.hero.name}
            {data.hero.stars ? <span className={cx("muted small")}> · {data.hero.stars}★</span> : null}
          </h2>
          <p className={cx("muted small")}>
            {withGear.length} {withGear.length === 1 ? "build registrada" : "builds registradas"} · último registro em{" "}
            {dateTxt(data.latestDate, true)}
          </p>
        </div>
        <span className={cx("grow")} />
        {data.hero.code && (
          <Button
            onClick={() => openManualGear(data.hero.code)}
            title="Cadastrar ou mudar à mão a build atual deste herói (fica registrada no histórico)"
          >
            ✎ Gear manual
          </Button>
        )}
      </div>
      <p className={cx("muted small h-help")}>
        Para voltar uma build antiga no jogo, abra a build e procure cada peça pelo set, status principal e substatus. A etiqueta embaixo de
        cada peça diz onde ela está hoje. Peça com “⚠ conferir” veio incompleta do gear.txt: use “Ajustar peça” na build atual para
        corrigir; o ajuste vale daqui para frente e no histórico. Os status somam o gear com{" "}
        {data.extrasLabel ? <b>{data.extrasLabel}</b> : "a base do herói"} (artefato e imprint não vêm no gear.txt).
      </p>
      <div className={cx("h-timeline")}>
        {data.periods.map((p) => (
          <Period key={`${p.from}-${p.current}`} p={p} now={now} nowSlots={nowSlots} code={data.hero.code} onChanged={onChanged} />
        ))}
      </div>
    </>
  );
}
