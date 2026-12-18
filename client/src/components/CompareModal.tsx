// Comparar builds (Fase 3): a build atual do herói contra a referência do Samuh e contra a build anterior
// do histórico, peça a peça (set, principal e diferença de cada sub) e nos status finais.
import { useEffect, useState } from "react";
import { fmt, SET_PT, SLOT_PT, STAT_PT } from "../constants";
import { gearApi } from "../api";
import { Modal, Spinner, bindStyles } from "../ui";
import styles from "./CompareModal.module.css";

const cx = bindStyles(styles);

const sign = (k: string, d: number) => `${d > 0 ? "+" : "−"}${fmt(k, Math.abs(d))}`;

function Side({ title, data }: { title: string; data: any }) {
  if (!data) return null;
  return (
    <section className={cx("cmp-side")}>
      <h3>{title}</h3>
      <div className={cx("cmp-stats")}>
        {Object.entries(data.statDiff || {}).map(([k, d]: [string, any]) => (
          <span key={k} className={cx(d > 0 ? "up" : d < 0 ? "down" : "")}>
            {STAT_PT[k]} {Math.abs(d) < 0.5 ? "=" : sign(k, d)}
          </span>
        ))}
      </div>
      <table className={cx("cmp-table")}>
        <thead>
          <tr>
            <th>Peça</th>
            <th>Atual</th>
            <th>{title}</th>
            <th>Diferença nos subs</th>
          </tr>
        </thead>
        <tbody>
          {data.pieces.map((p: any) => (
            <tr key={p.slot} className={cx(p.sameItem ? "same" : "")}>
              <td>{SLOT_PT[p.slot]}</td>
              <td>{p.mine ? `${SET_PT[p.mine.set] || p.mine.set} · ${STAT_PT[p.mine.main.type]}` : "—"}</td>
              <td className={cx(p.sameSet && p.sameMain ? "" : "diff-cell")}>
                {p.other ? `${SET_PT[p.other.set] || p.other.set} · ${STAT_PT[p.other.main.type]}` : "—"}
              </td>
              <td>
                {p.sameItem ? (
                  <span className={cx("muted")}>mesma peça</span>
                ) : (
                  Object.entries(p.subs).map(([k, d]: [string, any]) => (
                    <span key={k} className={cx(`cmp-sub ${d > 0 ? "up" : "down"}`)}>
                      {STAT_PT[k]} {sign(k, d)}
                    </span>
                  ))
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function CompareModal({ code, name, onClose }: { code: string; name: string; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    gearApi
      .compare(code)
      .then(setData)
      .catch((e: any) => setError(e.message));
  }, [code]);
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={`Comparar: ${name}`} size="lg" className={cx("cmp-card")}>
      {error ? (
        <p className={cx("err")}>{error}</p>
      ) : !data ? (
        <Spinner />
      ) : (
        <>
          <p className={cx("muted small")}>
            Diferenças da build atual (positivo = a atual tem mais). Peças iguais às da outra build aparecem como "mesma peça".
          </p>
          {!data.current.pieces.length && <p className={cx("warn")}>Este herói está sem gear no gear.txt importado.</p>}
          <Side title="Referência do Samuh" data={data.reference} />
          <Side
            title={data.previous ? `Build anterior (${new Date(data.previous.from).toLocaleDateString("pt-BR")})` : "Build anterior"}
            data={data.previous}
          />
          {!data.reference && !data.previous && (
            <p className={cx("muted")}>Sem referência do Samuh nem build anterior no histórico para comparar.</p>
          )}
        </>
      )}
    </Modal>
  );
}
