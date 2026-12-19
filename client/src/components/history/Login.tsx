// Tela de entrada: login e criação de conta (as contas ficam no banco do servidor).
import { useState } from "react";
import { authApi } from "../../api";
import { cx } from "./styles";
import { Button, Input } from "../../ui";
export default function Login({ hasUsers, onDone, onForgot }: any) {
  const [mode, setMode] = useState(hasUsers ? "login" : "register");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reg = mode === "register";
  // Mesma regra do servidor (ACCOUNT_NAME_RE). Só no cadastro: contas antigas com acento continuam entrando.
  const nameBad = reg && name.trim() !== "" && !/^[A-Za-z0-9]+$/.test(name.trim());

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (reg && password !== password2) return setError("As senhas não são iguais.");
    setBusy(true);
    try {
      const r = await (reg ? authApi.register(name, password) : authApi.login(name, password));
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
        <div className={cx("login-tabs")} role="tablist">
          <Button
            type="button"
            role="tab"
            aria-selected={!reg}
            className={cx(reg ? "" : "on")}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Entrar
          </Button>
          <Button
            type="button"
            role="tab"
            aria-selected={reg}
            className={cx(reg ? "on" : "")}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Criar conta
          </Button>
        </div>
        <p className={cx("muted small login-sub")}>
          {reg
            ? "Com uma conta, cada gear.txt que você importar fica guardado com a data, e você acompanha a build de cada herói ao longo do tempo."
            : "Entre para continuar. Seus gear.txt ficam guardados no histórico da sua conta."}
        </p>
        <label className={cx("login-field")}>
          <span>Nome</span>
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="username"
            maxLength={30}
            aria-invalid={nameBad || undefined}
            required
          />
          {reg && <small className={cx(nameBad ? "err" : "muted")}>Só letras sem acento e números, sem espaços (ex.: Joao123).</small>}
        </label>
        <label className={cx("login-field")}>
          <span>Senha</span>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={reg ? "new-password" : "current-password"}
            required
          />
        </label>
        {reg && (
          <label className={cx("login-field")}>
            <span>Repita a senha</span>
            <Input type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" required />
          </label>
        )}
        {error && <p className={cx("err")}>{error}</p>}
        <Button type="submit" variant="primary" className={cx("login-go")} disabled={busy || !name.trim() || !password || nameBad}>
          {busy ? (
            <>
              <span className={cx("spinner")} /> Aguarde...
            </>
          ) : reg ? (
            "Criar conta e entrar"
          ) : (
            "Entrar"
          )}
        </Button>
        {!reg && (
          <p className={cx("muted small login-foot")}>
            <Button type="button" className={cx("linkish")} onClick={() => onForgot?.(name)}>
              Esqueci minha senha
            </Button>
          </p>
        )}
        <p className={cx("muted small login-foot")}>Sua conta e o histórico de gear ficam guardados no servidor do bot.</p>
      </form>
    </div>
  );
}
