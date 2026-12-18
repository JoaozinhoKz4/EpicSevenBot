import { useRef, useState } from "react";
import { SET_PT, SLOT_PT } from "../constants";
import { gearApi } from "../api";
import styles from "./GearUpload.module.css";
import { bindStyles } from "../ui";

const cx = bindStyles(styles);

export default function GearUpload({ gear, onLoaded }: any) {
  const input = useRef<any>(null);
  const [over, setOver] = useState(false);
  const [status, setStatus] = useState("");
  const [hist, setHist] = useState<any>(null); // resultado do histórico do último envio

  async function upload(file) {
    if (!file) return;
    setStatus("loading");
    try {
      const g = await gearApi.upload(file);
      onLoaded(g);
      setStatus("");
      setHist(g.history || null);
    } catch (e: any) {
      setStatus(e.message);
    }
  }

  const sets = Object.entries<number>(gear?.bySet || {}).sort((a, b) => b[1] - a[1]);

  return (
    <>
      <div
        className={cx(`drop ${over ? "over" : ""}`)}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          upload(e.dataTransfer.files[0]);
        }}
      >
        Arraste aqui o <b>gear.txt</b> do Fribbels/scanner ou clique para escolher
        <input ref={input} type="file" accept=".txt,.json" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </div>
      <div className={cx("chips")}>
        {status === "loading" && (
          <span className={cx("muted small")}>
            <span className={cx("spinner")} /> Lendo arquivo...
          </span>
        )}
        {status && status !== "loading" && <span className={cx("err")}>{status}</span>}
        {!status && !gear?.total && <span className={cx("muted small")}>Nenhum arquivo carregado.</span>}
        {!status && gear?.total > 0 && (
          <>
            {hist?.saved && <span className={cx("chip hist-ok")}>✓ Guardado no histórico</span>}
            {hist?.duplicate && <span className={cx("chip")}>Igual a uma importação do histórico</span>}
            <span className={cx("chip")}>
              Arquivo <b>{gear.file}</b>
            </span>
            <span className={cx("chip")}>
              Itens <b>{gear.total}</b>
            </span>
            <span className={cx("chip")}>
              +15 <b>{gear.plus15}</b>
            </span>
            <span className={cx("chip")}>
              Equipados <b>{gear.equipped}</b>
            </span>
            {gear.owned?.length > 0 && (
              <span className={cx("chip")}>
                Heróis na conta <b>{gear.owned.length}</b>
              </span>
            )}
            {gear.skipped > 0 && (
              <span className={cx("chip")}>
                Ignorados <b>{gear.skipped}</b>
              </span>
            )}
            {Object.entries<number>(gear.bySlot).map(([s, n]) => (
              <span key={s} className={cx("chip")}>
                {SLOT_PT[s]} <b>{n}</b>
              </span>
            ))}
            {sets.map(([s, n]) => (
              <span key={s} className={cx("chip")}>
                {SET_PT[s] || s} <b>{n}</b>
              </span>
            ))}
          </>
        )}
      </div>
    </>
  );
}
