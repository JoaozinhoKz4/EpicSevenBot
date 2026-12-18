import { useState } from "react";
import { authApi } from "../../api";
import { Button, Input, Modal } from "../../ui";
import { PASSWORD_MIN } from "./passwordShared";
import { cx } from "./styles";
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
      const r = await authApi.changePassword(current, password);
      setDone(r.otherSessionsClosed || 0);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Trocar senha" size="sm">
      <form className={cx("pw-form")} onSubmit={submit}>
        {done != null ? (
          <>
            <p className={cx("modal-ok")}>Senha trocada.</p>
            <p className={cx("muted small")}>
              {done ? `${done} sessão(ões) em outros aparelhos foram encerradas.` : "Nenhuma outra sessão estava aberta."}
            </p>
            <div className={cx("modal-foot")}>
              <Button type="button" variant="primary" onClick={onClose}>
                Fechar
              </Button>
            </div>
          </>
        ) : (
          <>
            <label className={cx("login-field")}>
              <span>Senha atual</span>
              <Input
                type="password"
                autoFocus
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <label className={cx("login-field")}>
              <span>Nova senha</span>
              <Input
                type="password"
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
            <p className={cx("muted small")}>As sessões abertas em outros aparelhos serão encerradas.</p>
            <div className={cx("modal-foot")}>
              <Button type="submit" variant="primary" disabled={busy || !current || password.length < PASSWORD_MIN}>
                {busy ? "Salvando..." : "Salvar"}
              </Button>
              <Button type="button" onClick={onClose}>
                Cancelar
              </Button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
