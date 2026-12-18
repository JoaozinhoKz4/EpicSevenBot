import { useEffect, useState } from "react";
import { Button, Input, ProgressBar, bindStyles } from "../../ui";
import { adminApi } from "../../api";
import { LISTS, PERIODS } from "./shared";
import styles from "./admin.module.css";

const cx = bindStyles(styles);

export function TopList({ title, hint, list, field }: any) {
  const max = Math.max(1, ...list.map((h) => h[field]));
  return (
    <section className={cx("adm-card")}>
      <h2 title={hint}>{title}</h2>
      <p className={cx("muted small adm-hint")}>{hint}</p>
      {!list.length && <p className={cx("muted small")}>Sem dados no período.</p>}
      <ol className={cx("adm-top")}>
        {list.map((h) => (
          <li key={h.code}>
            <img src={`/api/icon/${h.code}`} alt="" loading="lazy" />
            <span className={cx("adm-name")} title={h.code}>
              {h.name}
            </span>
            <ProgressBar className={cx("adm-bar")} value={max ? (h[field] / max) * 100 : 0} label={h.name} />
            <b>{h[field]}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Metrics() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");

  useEffect(() => {
    setError("");
    adminApi
      .metrics(days)
      .then(setData)
      .catch((e: any) => setError(e.message));
  }, [days]);

  const rows = (data?.heroes || []).filter((h) => !filter || h.name.toLowerCase().includes(filter.toLowerCase()));
  return (
    <>
      <div className={cx("row adm-bar-top")}>
        <h2 className={cx("grow")}>Métricas de heróis</h2>
        {PERIODS.map((p) => (
          <Button key={p.days} className={cx(days === p.days ? "on" : "")} onClick={() => setDays(p.days)}>
            {p.label}
          </Button>
        ))}
      </div>
      {error && <p className={cx("err")}>{error}</p>}
      {data && (
        <>
          <div className={cx("adm-tiles")}>
            <div>
              <b>{data.totals.events}</b>
              <span>eventos no período</span>
            </div>
            <div>
              <b>{data.totals.users}</b>
              <span>contas ativas no período</span>
            </div>
            <div>
              <b>{data.totals.accounts}</b>
              <span>contas com heróis cadastrados</span>
            </div>
            <div>
              <b>{data.totals.heroes}</b>
              <span>heróis com algum dado</span>
            </div>
          </div>
          <div className={cx("adm-grid")}>
            {LISTS.map((l) => (
              <TopList key={l.key} title={l.title} hint={l.hint} field={l.key} list={data.top[l.key]} />
            ))}
          </div>
          <section className={cx("adm-card")}>
            <div className={cx("row")}>
              <h2 className={cx("grow")}>Todos os heróis</h2>
              <Input placeholder="Filtrar por nome" value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div>
            <div className={cx("adm-table-wrap")}>
              <table className={cx("adm-table")}>
                <thead>
                  <tr>
                    <th>Herói</th>
                    <th>Usos</th>
                    <th>Picks RTA</th>
                    <th>Builds geradas</th>
                    <th>Ataques</th>
                    <th>Defesas GvG</th>
                    <th>Contas com build</th>
                    <th>Contas com o herói</th>
                    <th>Contas que usaram</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((h) => (
                    <tr key={h.code}>
                      <td>
                        <img src={`/api/icon/${h.code}`} alt="" loading="lazy" />
                        {h.name}
                      </td>
                      <td>{h.uses}</td>
                      <td>{h.pick}</td>
                      <td>{h.build}</td>
                      <td>{h.team}</td>
                      <td>{h.defense}</td>
                      <td>{h.accountsBuilt}</td>
                      <td>{h.accountsOwned}</td>
                      <td>{h.users}</td>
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
