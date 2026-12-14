import { useRef, useState } from "react";
import { SET_PT, SLOT_PT, api } from "../constants";

export default function GearUpload({ gear, onLoaded }: any) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [status, setStatus] = useState("");
  const [hist, setHist] = useState(null); // resultado do histórico do último envio

  async function upload(file) {
    if (!file) return;
    setStatus("loading");
    try {
      const g = await api("/api/gear", {
        method: "POST",
        body: await file.arrayBuffer(),
        headers: { "X-File-Name": encodeURIComponent(file.name), "Content-Type": "application/octet-stream" },
      });
      onLoaded(g);
      setStatus("");
      setHist(g.history || null);
    } catch (e) {
      setStatus(e.message);
    }
  }

  const sets = Object.entries<number>(gear?.bySet || {}).sort((a, b) => b[1] - a[1]);

  return (
    <>
      <div
        className={`drop ${over ? "over" : ""}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files[0]); }}
      >
        Arraste aqui o <b>gear.txt</b> do Fribbels/scanner ou clique para escolher
        <input ref={input} type="file" accept=".txt,.json" hidden onChange={(e) => upload(e.target.files[0])} />
      </div>
      <div className="chips">
        {status === "loading" && <span className="muted small"><span className="spinner" /> Lendo arquivo...</span>}
        {status && status !== "loading" && <span className="err">{status}</span>}
        {!status && !gear?.total && <span className="muted small">Nenhum arquivo carregado.</span>}
        {!status && gear?.total > 0 && (
          <>
            {hist?.saved && <span className="chip hist-ok">✓ Guardado no histórico</span>}
            {hist?.duplicate && <span className="chip">Igual a uma importação do histórico</span>}
            <span className="chip">Arquivo <b>{gear.file}</b></span>
            <span className="chip">Itens <b>{gear.total}</b></span>
            <span className="chip">+15 <b>{gear.plus15}</b></span>
            <span className="chip">Equipados <b>{gear.equipped}</b></span>
            {gear.owned?.length > 0 && <span className="chip">Heróis na conta <b>{gear.owned.length}</b></span>}
            {gear.skipped > 0 && <span className="chip">Ignorados <b>{gear.skipped}</b></span>}
            {Object.entries<number>(gear.bySlot).map(([s, n]) => <span key={s} className="chip">{SLOT_PT[s]} <b>{n}</b></span>)}
            {sets.map(([s, n]) => <span key={s} className="chip">{SET_PT[s] || s} <b>{n}</b></span>)}
          </>
        )}
      </div>
    </>
  );
}
