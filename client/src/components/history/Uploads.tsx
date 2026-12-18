import { useRef, useState } from "react";
import { historyApi } from "../../api";
import { dateTxt } from "./historyShared";
import { cx } from "./styles";
import { Button, Input } from "../../ui";
export function Uploads({ snapshots, onChange }: any) {
  const input = useRef<any>(null);
  const [date, setDate] = useState("");
  const [file, setFile] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState<any>(null);

  function pick(f) {
    if (!f) return;
    setFile(f);
    const d = new Date(f.lastModified - new Date().getTimezoneOffset() * 60000);
    setDate(d.toISOString().slice(0, 16));
    setMsg("");
  }
  async function send() {
    setBusy(true);
    try {
      const r = await historyApi.importFile(file, new Date(date).getTime());
      setMsg(
        r.duplicate ? `Esse arquivo já está no histórico (${dateTxt(r.entry.date, true)}).` : "✓ Arquivo antigo adicionado ao histórico.",
      );
      setFile(null);
      onChange();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id) {
    await historyApi.remove(id).catch(() => {});
    setConfirm(null);
    onChange();
  }

  return (
    <section className={cx("h-uploads")}>
      <h2>
        Registros <span className={cx("muted small")}>({snapshots.length})</span>
      </h2>
      <ul className={cx("h-snaps")}>
        {snapshots.map((s, i) => (
          <li key={s.id}>
            <span className={cx("h-snap-date")}>
              {dateTxt(s.date, true)}
              {i === 0 && <span className={cx("badge")}>mais recente</span>}
            </span>
            <span className={cx("muted small")}>
              {s.kind === "manual" ? (
                <>
                  <b className={cx("h-kind")}>✎ {s.note || "Ajuste manual"}</b> ·{" "}
                </>
              ) : s.kind === "import" ? (
                "arquivo antigo · "
              ) : (
                ""
              )}
              {s.file} · {s.items} itens · {s.geared} heróis equipados
            </span>
            {confirm === s.id ? (
              <span className={cx("h-confirm")}>
                Excluir?{" "}
                <Button className={cx("linkish")} onClick={() => remove(s.id)}>
                  Sim
                </Button>{" "}
                <Button className={cx("linkish")} onClick={() => setConfirm(null)}>
                  Não
                </Button>
              </span>
            ) : (
              <Button size="icon" title="Excluir esta importação do histórico" onClick={() => setConfirm(s.id)}>
                ✕
              </Button>
            )}
          </li>
        ))}
        {!snapshots.length && <li className={cx("muted small")}>Nenhuma importação ainda. Importe o gear.txt pelo botão do cabeçalho.</li>}
      </ul>
      <details className={cx("h-old")}>
        <summary>Adicionar um gear.txt antigo</summary>
        <p className={cx("muted small")}>
          Tem exports antigos do Fribbels? Eles entram no histórico com a data que você escolher, sem trocar o gear atual.
        </p>
        <div className={cx("row")}>
          <Button onClick={() => input.current?.click()}>{file ? file.name : "Escolher arquivo"}</Button>
          <input
            ref={input}
            type="file"
            accept=".txt,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) pick(f);
              e.target.value = "";
            }}
          />
          {file && <Input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} title="Data do export" />}
          {file && (
            <Button variant="primary" disabled={busy || !date} onClick={send}>
              {busy ? "Enviando..." : "Adicionar"}
            </Button>
          )}
        </div>
        {msg && <p className={cx("small")}>{msg}</p>}
      </details>
    </section>
  );
}
