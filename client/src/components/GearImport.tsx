// Importação do gear.txt: botão com o resumo no cabeçalho e um modal com a área de envio.
// Qualquer parte do app pode abrir o modal com openGearImport().
import { useEffect, useRef, useState } from "react";
import GearUpload from "./GearUpload";
import { openManualGear } from "./ManualGear";
import { Button, Modal, bindStyles } from "../ui";
import styles from "./GearImport.module.css";

const cx = bindStyles(styles);

const OPEN_EVENT = "e7-open-gear-import";
export const openGearImport = () => window.dispatchEvent(new Event(OPEN_EVENT));

/** Botão do cabeçalho: mostra o arquivo atual e abre o modal. */
export function GearHeader({ gear, loaded }: any) {
  const has = gear?.total > 0;
  return (
    <Button
      className={cx(`gear-head ${has ? "ok" : "missing"} ${loaded ? "" : "loading"}`)}
      onClick={openGearImport}
      title={has ? "Trocar o arquivo de gear" : "Importar o gear.txt do Fribbels"}
    >
      <span className={cx("gear-head-ico")} aria-hidden="true">
        {has ? "▣" : "⇪"}
      </span>
      {has ? (
        <span className={cx("gear-head-txt")}>
          <b>{gear.file}</b>
          <span className={cx("muted")}>
            {gear.total} itens · {gear.owned?.length || 0} heróis{gear.manual?.length > 0 ? ` · ${gear.manual.length} manual` : ""}
          </span>
        </span>
      ) : (
        <span className={cx("gear-head-txt")}>
          <b>Importar gear.txt</b>
        </span>
      )}
    </Button>
  );
}

/**
 * Modal de importação. Abre sozinho ao entrar numa aba (não na inicial) quando ainda não há gear,
 * uma vez por sessão do navegador. Também abre pelo botão do cabeçalho.
 */
export function GearModal({ gear, loaded, tab, onLoaded }: any) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const closeTimer = useRef<any>(null);

  useEffect(() => {
    const fn = () => {
      setDone(false);
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, fn);
    return () => window.removeEventListener(OPEN_EVENT, fn);
  }, []);

  useEffect(() => {
    if (!loaded || tab === "home" || gear?.total > 0) return;
    let asked = false;
    try {
      asked = sessionStorage.getItem("e7gear-asked") === "1";
    } catch {
      /* sem armazenamento */
    }
    if (asked) return;
    try {
      sessionStorage.setItem("e7gear-asked", "1");
    } catch {
      /* sem armazenamento */
    }
    setDone(false);
    setOpen(true);
  }, [loaded, tab, gear?.total]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const footer = (
    <>
      <span className={cx("muted small")}>
        {gear?.total > 0 ? "Enviar outro arquivo substitui o atual." : "Dá para importar depois pelo botão no cabeçalho."}
      </span>
      <span className={cx("grow")} />
      <Button
        onClick={() => {
          setOpen(false);
          openManualGear();
        }}
        title="Para herói que o gear.txt ainda não traz (ex.: lançado hoje): cadastre as peças dele aqui no site"
      >
        ✎ Gear manual
      </Button>
      <Button onClick={() => setOpen(false)}>{gear?.total > 0 ? "Fechar" : "Agora não"}</Button>
    </>
  );
  // O Modal (Radix) fecha com Esc e com clique fora.
  return (
    <Modal open={open} onOpenChange={setOpen} title="Importar gear" footer={footer}>
      <p className={cx("muted small modal-sub")}>
        Use o <b>gear.txt</b> exportado pelo Fribbels Optimizer (ou pelo scanner). Com ele o bot sabe seus itens e seus heróis, e o arquivo
        fica salvo mesmo reiniciando o bot.
      </p>
      <GearUpload
        gear={gear}
        onLoaded={(g) => {
          onLoaded(g);
          setDone(true);
          clearTimeout(closeTimer.current);
          closeTimer.current = setTimeout(
            () => setOpen(false),
            g?.manualPruned?.removed?.length || g?.manualPruned?.trimmed?.length ? 6000 : 1400,
          );
        }}
      />
      {done && <p className={cx("modal-ok")}>✓ Gear importado. Já vale em todas as abas.</p>}
      {done && (gear?.manualPruned?.removed?.length > 0 || gear?.manualPruned?.trimmed?.length > 0) && (
        <p className={cx("muted small")}>
          Gear manual:{" "}
          {gear.manualPruned.removed.length > 0 && <>o arquivo já traz {gear.manualPruned.removed.join(", ")}, cadastro apagado. </>}
          {gear.manualPruned.trimmed.filter((n) => !gear.manualPruned.removed.includes(n)).length > 0 && (
            <>
              ficaram só as peças que não estão no arquivo de{" "}
              {gear.manualPruned.trimmed.filter((n) => !gear.manualPruned.removed.includes(n)).join(", ")}.
            </>
          )}
        </p>
      )}
    </Modal>
  );
}
