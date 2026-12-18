// Sugestão de upgrade de gear (Fase 3): o que aprimorar, reforjar e vender pensando nos heróis prioritários.
// O cálculo roda o otimizador para vários heróis, então só acontece quando a pessoa pede (botão).
import { useState } from "react";
import { fmt, SET_PT, SLOT_PT, STAT_PT } from "../../constants";
import { gearApi } from "../../api";
import styles from "./priority.module.css";
import { Button, bindStyles } from "../../ui";

const cx = bindStyles(styles);

function PieceLine({ p, extra }: { p: any; extra?: string }) {
  return (
    <li className={cx("up-piece")}>
      <b>{SLOT_PT[p.slot]}</b> {SET_PT[p.set] || p.set} · {STAT_PT[p.main.type]} · +{p.enhance} nv {p.level}
      <span className={cx("muted small")}>
        {" "}
        —{" "}
        {Object.entries(p.subs)
          .map(([k, v]: [string, any]) => `${STAT_PT[k]} ${fmt(k, v)}`)
          .join(", ")}
      </span>
      <span className={cx("muted small")}>
        {" "}
        · nota {p.gearScore}
        {p.equippedBy ? ` · em ${p.equippedBy}` : ""}
        {extra ? ` · ${extra}` : ""}
      </span>
    </li>
  );
}

export function UpgradePanel() {
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    try {
      setData(await gearApi.upgrade());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const LIMIT = 15;
  return (
    <section className={cx("upgrade-panel")}>
      <h2>Sugestão de upgrade de gear</h2>
      <p className={cx("muted small")}>
        Roda o otimizador para os 5 heróis de maior nota (aceitando peças de qualquer aprimoramento e com reforja) e mostra as peças que
        mais aparecem nas melhores builds deles, além das que não servem para nenhum.
      </p>
      <Button variant="primary" onClick={run} disabled={busy}>
        {busy ? (
          <>
            <span className={cx("spinner")} /> Calculando...
          </>
        ) : data ? (
          "Calcular de novo"
        ) : (
          "Calcular"
        )}
      </Button>
      {error && <p className={cx("err")}>{error}</p>}
      {data && (
        <>
          <p className={cx("small")}>Heróis considerados: {data.heroes.map((h: any) => h.name).join(", ") || "nenhum"}</p>
          <h3>Aprimorar ({data.enhance.length})</h3>
          {data.enhance.length ? (
            <ul>
              {data.enhance.slice(0, LIMIT).map((p: any) => (
                <PieceLine key={p.id} p={p} extra={`serve para ${p.heroes.join(", ")}`} />
              ))}
            </ul>
          ) : (
            <p className={cx("muted small")}>Nenhuma peça abaixo de +15 entrou nas melhores builds.</p>
          )}
          <h3>Reforjar ({data.reforge.length})</h3>
          {data.reforge.length ? (
            <ul>
              {data.reforge.slice(0, LIMIT).map((p: any) => (
                <PieceLine key={p.id} p={p} extra={`serve para ${p.heroes.join(", ")}`} />
              ))}
            </ul>
          ) : (
            <p className={cx("muted small")}>Nenhuma peça lv85 das melhores builds precisa de reforja.</p>
          )}
          <h3>Pode vender ({data.sell.length})</h3>
          <p className={cx("muted small")}>
            Peças +15 livres, sem cadeado, fora de todas as builds acima e com nota de subs abaixo de {data.sellBelow}. Confira antes: a
            nota não sabe de heróis fora da lista.
          </p>
          {data.sell.length ? (
            <ul>
              {data.sell.slice(0, LIMIT).map((p: any) => (
                <PieceLine key={p.id} p={p} />
              ))}
            </ul>
          ) : (
            <p className={cx("muted small")}>Nada para vender.</p>
          )}
        </>
      )}
    </section>
  );
}
