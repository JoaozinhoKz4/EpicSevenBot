// Senha: tela do link de redefinição (?reset=TOKEN) e janela "Trocar senha" para quem está logado.
import { useEffect, useState } from "react";
import { api } from "../../constants";

const post = (path: string, body: any) =>
  api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Token de redefinição na URL (?reset=...), se houver. */
export const resetTokenFromUrl = () => new URLSearchParams(window.location.search).get("reset") || "";

/** Tira o ?reset= da barra de endereço (o link é de uso único). */
export function clearResetFromUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("reset");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}

/** Tela aberta pelo link de redefinição: confere o link, pede a nova senha e já entra na conta. */
export function ResetPassword({ token, onDone, onCancel }: { token: string; onDone: (user: any) => void; onCancel: () => void }) {
  const [info, setInfo] = useState<{ name: string; expiresAt: number } | null>(null);
  const [checkError, setCheckError] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    post("/api/auth/reset/check", { token }).then(setInfo).catch((e) => setCheckError(e.message));
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== password2) return setError("As senhas não são iguais.");
    setBusy(true);
    try {
      const r = await post("/api/auth/reset", { token, password });
      clearResetFromUrl();
      onDone(r.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand"><span className="brand-mark" aria-hidden="true">◆</span>Planejador E7</div>
        <h2 className="login-title">Redefinir senha</h2>
        {!info && !checkError && <p className="muted small"><span className="spinner" /> Conferindo o link...</p>}
        {checkError && <p className="err">{checkError}</p>}
        {info && (
          <>
            <p className="muted small login-sub">
              Conta <b>{info.name}</b>. Escolha a nova senha; ao salvar, as sessões abertas em outros aparelhos são encerradas
              e você já entra. O link vale até {new Date(info.expiresAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} e só funciona uma vez.
            </p>
            <label className="login-field">
              <span>Nova senha</span>
              <input type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={4} required />
            </label>
            <label className="login-field">
              <span>Repita a nova senha</span>
              <input type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" required />
            </label>
            {error && <p className="err">{error}</p>}
            <button className="primary login-go" disabled={busy || password.length < 4}>
              {busy ? <><span className="spinner" /> Aguarde...</> : "Salvar senha e entrar"}
            </button>
          </>
        )}
        <p className="muted small login-foot">
          <button type="button" className="linkish" onClick={() => { clearResetFromUrl(); onCancel(); }}>Voltar para a entrada</button>
        </p>
      </form>
    </div>
  );
}

/** Janela "Trocar senha" (logado): pede a senha atual e a nova. */
export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | number>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== password2) return setError("As senhas novas não são iguais.");
    setBusy(true);
    try {
      const r = await post("/api/auth/password", { current, password });
      setDone(r.otherSessionsClosed || 0);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal-card pw-card" onSubmit={submit}>
        <div className="modal-head">
          <h2>Trocar senha</h2>
          <button type="button" className="icon" onClick={onClose} title="Fechar">✕</button>
        </div>
        {done != null ? (
          <>
            <p className="modal-ok">Senha trocada.</p>
            <p className="muted small">{done ? `${done} sessão(ões) em outros aparelhos foram encerradas.` : "Nenhuma outra sessão estava aberta."}</p>
            <div className="modal-foot"><button type="button" className="primary" onClick={onClose}>Fechar</button></div>
          </>
        ) : (
          <>
            <label className="login-field">
              <span>Senha atual</span>
              <input type="password" autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
            </label>
            <label className="login-field">
              <span>Nova senha</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={4} required />
            </label>
            <label className="login-field">
              <span>Repita a nova senha</span>
              <input type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" required />
            </label>
            {error && <p className="err">{error}</p>}
            <p className="muted small">As sessões abertas em outros aparelhos serão encerradas.</p>
            <div className="modal-foot">
              <button className="primary" disabled={busy || !current || password.length < 4}>{busy ? "Salvando..." : "Salvar"}</button>
              <button type="button" onClick={onClose}>Cancelar</button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
