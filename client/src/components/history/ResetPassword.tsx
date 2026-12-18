import { useEffect, useState } from "react";
import { authApi } from "../../api";
import { PASSWORD_MIN, clearResetFromUrl } from "./passwordShared";
import { cx } from "./styles";
import { Button, Input } from "../../ui";
/** Tela aberta pelo link de redefinição: confere o link, pede a nova senha e já entra na conta. */
export function ResetPassword({ token, onDone, onCancel }: { token: string; onDone: (user: any) => void; onCancel: () => void }) {
  const [info, setInfo] = useState<{ name: string; expiresAt: number } | null>(null);
  const [checkError, setCheckError] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    authApi
      .resetCheck(token)
      .then(setInfo)
      .catch((e: any) => setCheckError(e.message));
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== password2) return setError("As senhas não são iguais.");
    setBusy(true);
    try {
      const r = await authApi.reset(token, password);
      clearResetFromUrl();
      onDone(r.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cx("login-page")}>
      <form className={cx("login-card")} onSubmit={submit}>
        <div className={cx("login-brand")}>
          <span className={cx("brand-mark")} aria-hidden="true">
            ◆
          </span>
          Planejador E7
        </div>
        <h2 className={cx("login-title")}>Redefinir senha</h2>
        {!info && !checkError && (
          <p className={cx("muted small")}>
            <span className={cx("spinner")} /> Conferindo o link...
          </p>
        )}
        {checkError && <p className={cx("err")}>{checkError}</p>}
        {info && (
          <>
            <p className={cx("muted small login-sub")}>
              Conta <b>{info.name}</b>. Escolha a nova senha; ao salvar, as sessões abertas em outros aparelhos são encerradas e você já
              entra. O link vale até {new Date(info.expiresAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} e só
              funciona uma vez.
            </p>
            <label className={cx("login-field")}>
              <span>Nova senha</span>
              <Input
                type="password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={PASSWORD_MIN}
                required
              />
            </label>
            <label className={cx("login-field")}>
              <span>Repita a nova senha</span>
              <Input
                type="password"
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
                autoComplete="new-password"
                required
              />
            </label>
            {error && <p className={cx("err")}>{error}</p>}
            <Button type="submit" variant="primary" className={cx("login-go")} disabled={busy || password.length < PASSWORD_MIN}>
              {busy ? (
                <>
                  <span className={cx("spinner")} /> Aguarde...
                </>
              ) : (
                "Salvar senha e entrar"
              )}
            </Button>
          </>
        )}
        <p className={cx("muted small login-foot")}>
          <Button
            type="button"
            className={cx("linkish")}
            onClick={() => {
              clearResetFromUrl();
              onCancel();
            }}
          >
            Voltar para a entrada
          </Button>
        </p>
      </form>
    </div>
  );
}
