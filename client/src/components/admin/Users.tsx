import { useCallback, useEffect, useState } from "react";
import { adminApi } from "../../api";
import { fmtDate } from "./shared";
import styles from "./admin.module.css";
import { Button, Input, Select, bindStyles } from "../../ui";

const cx = bindStyles(styles);

export function Users({ me }: any) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      adminApi
        .users()
        .then(setData)
        .catch((e: any) => setError(e.message)),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const change = async (key, body) => {
    setError("");
    try {
      await adminApi.updateUser(key, body);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const logoutAll = async (key) => {
    setError("");
    try {
      await adminApi.logoutUser(key);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const [link, setLink] = useState<any>(null); // { name, url, expiresAt, hours }
  const [copied, setCopied] = useState(false);
  const resetLink = async (u) => {
    if (!window.confirm(`Gerar um link de redefinição de senha para "${u.name}"? Um link anterior que ainda não foi usado deixa de valer.`))
      return;
    setError("");
    setCopied(false);
    try {
      const r = await adminApi.resetLink(u.key);
      setLink({ ...r, url: `${window.location.origin}${r.path}` });
    } catch (e: any) {
      setError(e.message);
    }
  };
  const copy = () =>
    navigator.clipboard
      ?.writeText(link.url)
      .then(() => setCopied(true))
      .catch(() => {});

  return (
    <section className={cx("adm-card")}>
      <h2>Contas e acessos</h2>
      <p className={cx("muted small adm-hint")}>
        Admins veem esta aba. Bloquear encerra as sessões da conta e impede novos logins. "Link de senha" gera um link de uso único para
        quem esqueceu a senha.
        {" Cada conta tem o próprio gear, heróis, histórico, drafts e registros de GvG e Arena."}
      </p>
      {error && <p className={cx("err")}>{error}</p>}
      {link && (
        <div className={cx("adm-reset")}>
          <p className={cx("small")}>
            Link de redefinição para <b>{link.name}</b>. Mande para a pessoa: ele vale {link.hours} h (até{" "}
            {new Date(link.expiresAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}) e funciona uma vez só.
          </p>
          <div className={cx("reset-link")}>
            <Input readOnly value={link.url} onFocus={(e) => e.target.select()} />
            <Button onClick={copy}>{copied ? "Copiado ✓" : "Copiar"}</Button>
            <Button onClick={() => setLink(null)}>Fechar</Button>
          </div>
        </div>
      )}
      <div className={cx("adm-table-wrap")}>
        <table className={cx("adm-table")}>
          <thead>
            <tr>
              <th>Conta</th>
              <th>Perfil</th>
              <th>Situação</th>
              <th>Criada</th>
              <th>Último login</th>
              <th>Sessões</th>
              <th>Gear</th>
              <th>Heróis</th>
              <th>Fotos</th>
              <th>Drafts</th>
              <th>GvG (atq/def)</th>
              <th>Arena</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(data?.users || []).map((u) => {
              const self = u.name === me.name;
              return (
                <tr key={u.key} className={cx(u.disabled ? "adm-off" : "")}>
                  <td>
                    <b>{u.name}</b>
                    {self && <span className={cx("muted small")}> (você)</span>}
                  </td>
                  <td>
                    <Select
                      value={u.role}
                      disabled={self || u.roleFromEnv}
                      title={u.roleFromEnv ? "Admin pelo ADMIN_USERS do servidor" : ""}
                      onChange={(e) => change(u.key, { role: e.target.value })}
                    >
                      <option value="user">Usuário</option>
                      <option value="admin">Admin</option>
                    </Select>
                  </td>
                  <td>{u.disabled ? <span className={cx("err")}>Bloqueada</span> : "Ativa"}</td>
                  <td>{fmtDate(u.createdAt)}</td>
                  <td>{fmtDate(u.lastLoginAt)}</td>
                  <td>{u.sessions}</td>
                  <td title={u.gearFile || ""}>{u.gearAt ? fmtDate(u.gearAt) : "—"}</td>
                  <td>{u.heroes}</td>
                  <td>{u.snapshots}</td>
                  <td>{u.drafts}</td>
                  <td>
                    {u.gvgAttacks}/{u.gvgDefenses}
                  </td>
                  <td>{u.arenaDefenses}</td>
                  <td className={cx("adm-actions")}>
                    {!self && (
                      <Button onClick={() => change(u.key, { disabled: !u.disabled })}>{u.disabled ? "Desbloquear" : "Bloquear"}</Button>
                    )}
                    {!self && u.sessions > 0 && <Button onClick={() => logoutAll(u.key)}>Encerrar sessões</Button>}
                    {!u.disabled && (
                      <Button onClick={() => resetLink(u)} title="Gera um link de uso único para a pessoa criar uma nova senha">
                        Link de senha
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
