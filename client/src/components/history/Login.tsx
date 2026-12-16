// Tela de entrada: login e criação de conta (as contas ficam no banco do servidor).
import { useState } from "react";
import { api } from "../../constants";

export default function Login({ hasUsers, onDone, onForgot }: any) {
  const [mode, setMode] = useState(hasUsers ? "login" : "register");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reg = mode === "register";

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (reg && password !== password2) return setError("As senhas não são iguais.");
    setBusy(true);
    try {
      const r = await api(`/api/auth/${reg ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, password }),
      });
      onDone(r.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand"><span className="brand-mark" aria-hidden="true">◆</span>Planejador E7</div>
        <div className="login-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!reg} className={reg ? "" : "on"} onClick={() => { setMode("login"); setError(""); }}>Entrar</button>
          <button type="button" role="tab" aria-selected={reg} className={reg ? "on" : ""} onClick={() => { setMode("register"); setError(""); }}>Criar conta</button>
        </div>
        <p className="muted small login-sub">
          {reg
            ? "Com uma conta, cada gear.txt que você importar fica guardado com a data, e você acompanha a build de cada herói ao longo do tempo."
            : "Entre para continuar. Seus gear.txt ficam guardados no histórico da sua conta."}
        </p>
        <label className="login-field">
          <span>Nome</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" maxLength={30} required />
        </label>
        <label className="login-field">
          <span>Senha</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={reg ? "new-password" : "current-password"} required />
        </label>
        {reg && (
          <label className="login-field">
            <span>Repita a senha</span>
            <input type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" required />
          </label>
        )}
        {error && <p className="err">{error}</p>}
        <button className="primary login-go" disabled={busy || !name.trim() || !password}>
          {busy ? <><span className="spinner" /> Aguarde...</> : reg ? "Criar conta e entrar" : "Entrar"}
        </button>
        {!reg && (
          <p className="muted small login-foot">
            <button type="button" className="linkish" onClick={() => onForgot?.(name)}>Esqueci minha senha</button>
          </p>
        )}
        <p className="muted small login-foot">Sua conta e o histórico de gear ficam guardados no servidor do bot.</p>
      </form>
    </div>
  );
}
