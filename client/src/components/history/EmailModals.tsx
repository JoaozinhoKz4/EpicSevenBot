import { useEffect, useState } from "react";
import { authApi } from "../../api";
import { Button, Input, Modal } from "../../ui";
import { cx } from "./styles";
/** Tela aberta pelo link do e-mail de confirmação: confirma na hora e mostra o resultado. */
export function ConfirmEmail({ token, onDone }: { token: string; onDone: () => void }) {
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    // Tira o token da barra de endereço: o link é de uso único.
    const url = new URL(window.location.href);
    url.searchParams.delete("confirm-email");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    authApi
      .confirmEmail(token)
      .then((r) =>
        setResult({ ok: true, text: `E-mail ${r.email} confirmado na conta ${r.name}. Agora dá para recuperar a senha por ele.` }),
      )
      .catch((e: any) => setResult({ ok: false, text: e.message }));
  }, [token]);
  return (
    <div className={cx("login-page")}>
      <div className={cx("login-card")}>
        <div className={cx("login-brand")}>
          <span className={cx("brand-mark")} aria-hidden="true">
            ◆
          </span>
          Planejador E7
        </div>
        <h2 className={cx("login-title")}>Confirmar e-mail</h2>
        {!result ? (
          <p>
            <span className={cx("spinner")} /> Confirmando...
          </p>
        ) : (
          <p className={cx(result.ok ? "modal-ok" : "err")}>{result.text}</p>
        )}
        <Button variant="primary" className={cx("login-go")} onClick={onDone} disabled={!result}>
          Continuar
        </Button>
      </div>
    </div>
  );
}

/** Janela "E-mail" (logado): mostra o e-mail confirmado, cadastra/troca (com confirmação) ou remove. */
export function EmailModal({ onClose }: { onClose: () => void }) {
  const [info, setInfo] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = () =>
    authApi
      .account()
      .then(setInfo)
      .catch((e: any) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function run(path: string, body: any, ok: (r: any) => string) {
    setError("");
    setMsg("");
    setBusy(true);
    try {
      const r = await authApi.post(path, body);
      setMsg(ok(r));
      setPassword("");
      setEmail("");
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run("email", { email, password }, (r) => `Mandamos um link para ${r.pendingEmail}. Abra em até ${r.hours} h para confirmar.`);
  };
  const remove = () => run("email/remove", { password }, () => "E-mail removido da conta.");

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="E-mail da conta" size="sm">
      <form className={cx("pw-form")} onSubmit={save}>
        {!info ? (
          error ? (
            <p className={cx("err")}>{error}</p>
          ) : (
            <p>
              <span className={cx("spinner")} />
            </p>
          )
        ) : (
          <>
            <p className={cx("muted small")}>
              Opcional. Com um e-mail confirmado, "Esqueci minha senha" manda um link para ele. Ele não aparece para outras pessoas.
            </p>
            <p>
              E-mail confirmado: <b>{info.email || "nenhum"}</b>
            </p>
            {info.pendingEmail && (
              <p className={cx("muted small")}>Esperando confirmação: {info.pendingEmail} (confira a caixa de entrada e o spam).</p>
            )}
            {!info.mailEnabled ? (
              <p className={cx("err")}>O envio de e-mail não está configurado neste servidor.</p>
            ) : (
              <label className={cx("login-field")}>
                <span>{info.email ? "Trocar para" : "E-mail"}</span>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} />
              </label>
            )}
            <label className={cx("login-field")}>
              <span>Senha atual</span>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </label>
            {error && <p className={cx("err")}>{error}</p>}
            {msg && <p className={cx("modal-ok")}>{msg}</p>}
            <div className={cx("modal-foot")}>
              {info.mailEnabled && (
                <Button type="submit" variant="primary" disabled={busy || !email.trim() || !password}>
                  {busy ? "Enviando..." : "Enviar confirmação"}
                </Button>
              )}
              {(info.email || info.pendingEmail) && (
                <Button type="button" onClick={remove} disabled={busy || !password}>
                  Remover e-mail
                </Button>
              )}
              <Button type="button" onClick={onClose}>
                Fechar
              </Button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
