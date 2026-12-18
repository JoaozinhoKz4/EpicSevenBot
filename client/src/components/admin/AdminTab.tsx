import { useCallback, useEffect, useState } from "react";
import { api } from "../../constants";
import { ProgressBar } from "../../ui";

const PERIODS = [
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
  { days: 0, label: "Tudo" },
];

const LISTS = [
  { key: "uses", title: "Mais usados", hint: "Soma de builds geradas, picks em drafts concluídos, ataques (Arena e GvG) e defesas de GvG registrados." },
  { key: "pick", title: "Mais pickados", hint: "Heróis do seu lado em drafts concluídos no simulador de RTA." },
  { key: "build", title: "Mais buildados", hint: "Builds geradas no otimizador da aba Builds." },
  { key: "accountsBuilt", title: "Mais montados nas contas", hint: "Contas em que o herói tem 4 ou mais peças no gear atual." },
];

const fmtDate = (ms) => (ms ? new Date(ms).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

function TopList({ title, hint, list, field }: any) {
  const max = Math.max(1, ...list.map((h) => h[field]));
  return (
    <section className="adm-card">
      <h2 title={hint}>{title}</h2>
      <p className="muted small adm-hint">{hint}</p>
      {!list.length && <p className="muted small">Sem dados no período.</p>}
      <ol className="adm-top">
        {list.map((h) => (
          <li key={h.code}>
            <img src={`/api/icon/${h.code}`} alt="" loading="lazy" />
            <span className="adm-name" title={h.code}>{h.name}</span>
            <ProgressBar className="adm-bar" value={max ? (h[field] / max) * 100 : 0} label={h.name} />
            <b>{h[field]}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Metrics() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");

  useEffect(() => {
    setError("");
    api(`/api/admin/metrics?days=${days}`).then(setData).catch((e) => setError(e.message));
  }, [days]);

  const rows = (data?.heroes || []).filter((h) => !filter || h.name.toLowerCase().includes(filter.toLowerCase()));
  return (
    <>
      <div className="row adm-bar-top">
        <h2 className="grow">Métricas de heróis</h2>
        {PERIODS.map((p) => (
          <button key={p.days} className={days === p.days ? "on" : ""} onClick={() => setDays(p.days)}>{p.label}</button>
        ))}
      </div>
      {error && <p className="err">{error}</p>}
      {data && (
        <>
          <div className="adm-tiles">
            <div><b>{data.totals.events}</b><span>eventos no período</span></div>
            <div><b>{data.totals.users}</b><span>contas ativas no período</span></div>
            <div><b>{data.totals.accounts}</b><span>contas com heróis cadastrados</span></div>
            <div><b>{data.totals.heroes}</b><span>heróis com algum dado</span></div>
          </div>
          <div className="adm-grid">
            {LISTS.map((l) => <TopList key={l.key} title={l.title} hint={l.hint} field={l.key} list={data.top[l.key]} />)}
          </div>
          <section className="adm-card">
            <div className="row">
              <h2 className="grow">Todos os heróis</h2>
              <input placeholder="Filtrar por nome" value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Herói</th><th>Usos</th><th>Picks RTA</th><th>Builds geradas</th><th>Ataques</th><th>Defesas GvG</th>
                    <th>Contas com build</th><th>Contas com o herói</th><th>Contas que usaram</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((h) => (
                    <tr key={h.code}>
                      <td><img src={`/api/icon/${h.code}`} alt="" loading="lazy" />{h.name}</td>
                      <td>{h.uses}</td><td>{h.pick}</td><td>{h.build}</td><td>{h.team}</td><td>{h.defense}</td>
                      <td>{h.accountsBuilt}</td><td>{h.accountsOwned}</td><td>{h.users}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}

function Users({ me }: any) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api("/api/admin/users").then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const change = async (key, body) => {
    setError("");
    try {
      await api(`/api/admin/users/${encodeURIComponent(key)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  const logoutAll = async (key) => {
    setError("");
    try {
      await api(`/api/admin/users/${encodeURIComponent(key)}/logout`, { method: "POST" });
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const [link, setLink] = useState(null); // { name, url, expiresAt, hours }
  const [copied, setCopied] = useState(false);
  const resetLink = async (u) => {
    if (!window.confirm(`Gerar um link de redefinição de senha para "${u.name}"? Um link anterior que ainda não foi usado deixa de valer.`)) return;
    setError("");
    setCopied(false);
    try {
      const r = await api(`/api/admin/users/${encodeURIComponent(u.key)}/reset-link`, { method: "POST" });
      setLink({ ...r, url: `${window.location.origin}${r.path}` });
    } catch (e) {
      setError(e.message);
    }
  };
  const copy = () => navigator.clipboard?.writeText(link.url).then(() => setCopied(true)).catch(() => {});

  return (
    <section className="adm-card">
      <h2>Contas e acessos</h2>
      <p className="muted small adm-hint">
        Admins veem esta aba. Bloquear encerra as sessões da conta e impede novos logins. "Link de senha" gera um link
        de uso único para quem esqueceu a senha.
        {" Cada conta tem o próprio gear, heróis, histórico, drafts e registros de GvG e Arena."}
      </p>
      {error && <p className="err">{error}</p>}
      {link && (
        <div className="adm-reset">
          <p className="small">
            Link de redefinição para <b>{link.name}</b>. Mande para a pessoa: ele vale {link.hours} h
            (até {new Date(link.expiresAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}) e funciona uma vez só.
          </p>
          <div className="reset-link">
            <input readOnly value={link.url} onFocus={(e) => e.target.select()} />
            <button onClick={copy}>{copied ? "Copiado ✓" : "Copiar"}</button>
            <button onClick={() => setLink(null)}>Fechar</button>
          </div>
        </div>
      )}
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr><th>Conta</th><th>Perfil</th><th>Situação</th><th>Criada</th><th>Último login</th><th>Sessões</th><th>Gear</th><th>Heróis</th><th>Fotos</th><th>Drafts</th><th>GvG (atq/def)</th><th>Arena</th><th /></tr>
          </thead>
          <tbody>
            {(data?.users || []).map((u) => {
              const self = u.name === me.name;
              return (
                <tr key={u.key} className={u.disabled ? "adm-off" : ""}>
                  <td><b>{u.name}</b>{self && <span className="muted small"> (você)</span>}</td>
                  <td>
                    <select value={u.role} disabled={self || u.roleFromEnv} title={u.roleFromEnv ? "Admin pelo ADMIN_USERS do servidor" : ""}
                      onChange={(e) => change(u.key, { role: e.target.value })}>
                      <option value="user">Usuário</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td>{u.disabled ? <span className="err">Bloqueada</span> : "Ativa"}</td>
                  <td>{fmtDate(u.createdAt)}</td>
                  <td>{fmtDate(u.lastLoginAt)}</td>
                  <td>{u.sessions}</td>
                  <td title={u.gearFile || ""}>{u.gearAt ? fmtDate(u.gearAt) : "—"}</td>
                  <td>{u.heroes}</td>
                  <td>{u.snapshots}</td>
                  <td>{u.drafts}</td>
                  <td>{u.gvgAttacks}/{u.gvgDefenses}</td>
                  <td>{u.arenaDefenses}</td>
                  <td className="adm-actions">
                    {!self && (
                      <button onClick={() => change(u.key, { disabled: !u.disabled })}>{u.disabled ? "Desbloquear" : "Bloquear"}</button>
                    )}
                    {!self && u.sessions > 0 && <button onClick={() => logoutAll(u.key)}>Encerrar sessões</button>}
                    {!u.disabled && <button onClick={() => resetLink(u)} title="Gera um link de uso único para a pessoa criar uma nova senha">Link de senha</button>}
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

export default function AdminTab({ active, user }: any) {
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (active) setSeen(true); }, [active]);
  if (!seen) return null; // só carrega quando a aba é aberta
  return (
    <>
      <p className="sub tab-sub">Painel de administração: uso dos heróis na plataforma e controle das contas.</p>
      <main className="adm">
        <Metrics />
        <Users me={user} />
      </main>
    </>
  );
}
