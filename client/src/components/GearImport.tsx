// Importação do gear.txt: botão com o resumo no cabeçalho e um modal com a área de envio.
// Qualquer parte do app pode abrir o modal com openGearImport().
import { useEffect, useRef, useState } from "react";
import GearUpload from "./GearUpload";
import { openManualGear } from "./ManualGear";

const OPEN_EVENT = "e7-open-gear-import";
export const openGearImport = () => window.dispatchEvent(new Event(OPEN_EVENT));

/** Botão do cabeçalho: mostra o arquivo atual e abre o modal. */
export function GearHeader({ gear, loaded }: any) {
  const has = gear?.total > 0;
  return (
    <button className={`gear-head ${has ? "ok" : "missing"} ${loaded ? "" : "loading"}`} onClick={openGearImport}
      title={has ? "Trocar o arquivo de gear" : "Importar o gear.txt do Fribbels"}>
      <span className="gear-head-ico" aria-hidden="true">{has ? "▣" : "⇪"}</span>
      {has ? (
        <span className="gear-head-txt">
          <b>{gear.file}</b>
          <span className="muted">{gear.total} itens · {gear.owned?.length || 0} heróis{gear.manual?.length > 0 ? ` · ${gear.manual.length} manual` : ""}</span>
        </span>
      ) : (
        <span className="gear-head-txt"><b>Importar gear.txt</b></span>
      )}
    </button>
  );
}

/**
 * Modal de importação. Abre sozinho ao entrar numa aba (não na inicial) quando ainda não há gear,
 * uma vez por sessão do navegador. Também abre pelo botão do cabeçalho.
 */
export function GearModal({ gear, loaded, tab, onLoaded }: any) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const closeTimer = useRef(null);

  useEffect(() => {
    const fn = () => { setDone(false); setOpen(true); };
    window.addEventListener(OPEN_EVENT, fn);
    return () => window.removeEventListener(OPEN_EVENT, fn);
  }, []);

  useEffect(() => {
    if (!loaded || tab === "home" || gear?.total > 0) return;
    let asked = false;
    try { asked = sessionStorage.getItem("e7gear-asked") === "1"; } catch { /* sem armazenamento */ }
    if (asked) return;
    try { sessionStorage.setItem("e7gear-asked", "1"); } catch { /* sem armazenamento */ }
    setDone(false);
    setOpen(true);
  }, [loaded, tab, gear?.total]);

  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  if (!open) return null;
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="gear-modal-title" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="modal-card">
        <div className="modal-head">
          <h2 id="gear-modal-title">Importar gear</h2>
          <button className="icon" onClick={() => setOpen(false)} title="Fechar (Esc)">✕</button>
        </div>
        <p className="muted small modal-sub">
          Use o <b>gear.txt</b> exportado pelo Fribbels Optimizer (ou pelo scanner). Com ele o bot sabe seus itens e
          seus heróis, e o arquivo fica salvo mesmo reiniciando o bot.
        </p>
        <GearUpload
          gear={gear}
          onLoaded={(g) => {
            onLoaded(g);
            setDone(true);
            clearTimeout(closeTimer.current);
            closeTimer.current = setTimeout(() => setOpen(false), g?.manualPruned?.removed?.length || g?.manualPruned?.trimmed?.length ? 6000 : 1400);
          }}
        />
        {done && <p className="modal-ok">✓ Gear importado. Já vale em todas as abas.</p>}
        {done && (gear?.manualPruned?.removed?.length > 0 || gear?.manualPruned?.trimmed?.length > 0) && (
          <p className="muted small">
            Gear manual: {gear.manualPruned.removed.length > 0 && <>o arquivo já traz {gear.manualPruned.removed.join(", ")}, cadastro apagado. </>}
            {gear.manualPruned.trimmed.filter((n) => !gear.manualPruned.removed.includes(n)).length > 0 && <>ficaram só as peças que não estão no arquivo de {gear.manualPruned.trimmed.filter((n) => !gear.manualPruned.removed.includes(n)).join(", ")}.</>}
          </p>
        )}
        <div className="modal-foot">
          <span className="muted small">{gear?.total > 0 ? "Enviar outro arquivo substitui o atual." : "Dá para importar depois pelo botão no cabeçalho."}</span>
          <span className="grow" />
          <button onClick={() => { setOpen(false); openManualGear(); }}
            title="Para herói que o gear.txt ainda não traz (ex.: lançado hoje): cadastre as peças dele aqui no site">✎ Gear manual</button>
          <button onClick={() => setOpen(false)}>{gear?.total > 0 ? "Fechar" : "Agora não"}</button>
        </div>
      </div>
    </div>
  );
}
