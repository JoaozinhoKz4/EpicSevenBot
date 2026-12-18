// Compartilhar build (Fase 3): link público só de leitura (/?build=ID) e imagem PNG da build.
// A imagem é desenhada num <canvas> no próprio navegador: não depende de biblioteca nem do servidor.
import { useEffect, useState } from "react";
import { fmt, SET_PT, SLOT_PT, STAT_PT } from "../../constants";
import { shareApi } from "../../api";
import accountStyles from "../history/account.module.css";
import { Button, bindStyles } from "../../ui";
import shareStyles from "./share.module.css";

// Usa as classes da tela de login (cartão) e as da build compartilhada.
const cx = bindStyles({ ...accountStyles, ...shareStyles });

/** Campos da build que vão para o link (o servidor confere e corta o resto). */
const sharePayload = (hero: any, b: any) => ({
  hero: { code: hero.code, name: hero.name },
  stats: b.stats,
  sets: b.sets,
  damage: b.damage || {},
  items: b.items.map((it: any) => ({
    slot: it.slot,
    set: it.set,
    level: it.level,
    enhance: it.enhance,
    main: it.main,
    subs: it.subs,
    reforged: Boolean(it.reforged),
  })),
});

/** ?build= na URL, se houver. */
export const sharedBuildFromUrl = () => new URLSearchParams(window.location.search).get("build") || "";

/** Desenha a build num canvas e baixa como PNG. */
export function downloadBuildImage(hero: { name: string }, b: any) {
  const W = 760,
    rowH = 22;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = 150 + 3 * 150 + 40;
  const g = c.getContext("2d")!;
  g.fillStyle = "#14171f";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#e8ecf3";
  g.font = "bold 24px sans-serif";
  g.fillText(hero.name, 20, 38);
  g.font = "14px sans-serif";
  g.fillStyle = "#9aa4b5";
  g.fillText(
    b.sets?.length
      ? b.sets.map((s: any) => `${SET_PT[s.set] || s.set}${s.count > 1 ? ` ×${s.count}` : ""}`).join(" + ")
      : "sem set completo",
    20,
    62,
  );
  // Status finais em duas linhas.
  g.fillStyle = "#e8ecf3";
  const keys = ["atk", "hp", "def", "spd", "chc", "chd", "eff", "efr"];
  keys.forEach((k, i) => {
    const x = 20 + (i % 4) * 185,
      y = 92 + Math.floor(i / 4) * rowH;
    g.fillText(`${STAT_PT[k]}: ${fmt(k, b.stats?.[k] ?? 0)}`, x, y);
  });
  const dmg = Object.entries(b.damage || {})
    .map(([k, d]: [string, any]) => `${k} ${Math.round(d.expected).toLocaleString("pt-BR")}`)
    .join("   ");
  if (dmg) g.fillText(`Dano médio: ${dmg}`, 20, 92 + 2 * rowH);
  // Peças: 3 colunas x 2 linhas.
  b.items.forEach((it: any, i: number) => {
    const x = 20 + (i % 3) * 245,
      y = 160 + Math.floor(i / 3) * 210;
    g.strokeStyle = "#2c3342";
    g.strokeRect(x - 8, y - 20, 235, 195);
    g.fillStyle = "#e8ecf3";
    g.font = "bold 14px sans-serif";
    g.fillText(`${SLOT_PT[it.slot]} +${it.enhance}${it.reforged ? " (reforjar)" : ""}`, x, y);
    g.font = "13px sans-serif";
    g.fillStyle = "#9aa4b5";
    g.fillText(SET_PT[it.set] || it.set, x, y + rowH);
    g.fillStyle = "#e8ecf3";
    g.fillText(`${STAT_PT[it.main.type]} ${fmt(it.main.type, it.main.value)}`, x, y + 2 * rowH);
    Object.entries(it.subs || {}).forEach(([k, v]: [string, any], j) => g.fillText(`· ${STAT_PT[k]} ${fmt(k, v)}`, x, y + (3 + j) * rowH));
  });
  g.fillStyle = "#6b7487";
  g.font = "12px sans-serif";
  g.fillText("Planejador E7", 20, c.height - 14);
  const a = document.createElement("a");
  a.download = `build-${hero.name.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.png`;
  a.href = c.toDataURL("image/png");
  a.click();
}

/** Botões "Compartilhar" (copia o link) e "Imagem" no cartão da build. */
export function ShareActions({ hero, b }: { hero: any; b: any }) {
  const [msg, setMsg] = useState("");
  async function share(e: React.MouseEvent) {
    e.stopPropagation();
    setMsg("");
    try {
      const r = await shareApi.create(sharePayload(hero, b));
      const url = `${window.location.origin}${r.path}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      setMsg(`Link copiado: ${url}`);
    } catch (err: any) {
      setMsg(err.message);
    }
  }
  return (
    <div className={cx("share-actions")} onClick={(e) => e.stopPropagation()}>
      <Button className={cx("linkish")} onClick={share} title="Cria um link público, só de leitura, com esta build">
        🔗 Compartilhar
      </Button>
      <Button className={cx("linkish")} onClick={() => downloadBuildImage(hero, b)} title="Baixa uma imagem PNG da build">
        🖼 Imagem
      </Button>
      {msg && <span className={cx("muted small")}>{msg}</span>}
    </div>
  );
}

/** Página pública de uma build compartilhada (/?build=ID): não precisa de login. */
export function SharedBuildPage({ id, onClose }: { id: string; onClose: () => void }) {
  const [b, setB] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    shareApi
      .get(id)
      .then(setB)
      .catch((e: any) => setError(e.message));
  }, [id]);
  const close = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("build");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    onClose();
  };
  return (
    <div className={cx("login-page")}>
      <div className={cx("login-card shared-build")}>
        <div className={cx("login-brand")}>
          <span className={cx("brand-mark")} aria-hidden="true">
            ◆
          </span>
          Planejador E7
        </div>
        {error ? (
          <p className={cx("err")}>{error}</p>
        ) : !b ? (
          <p>
            <span className={cx("spinner")} />
          </p>
        ) : (
          <>
            <h2 className={cx("login-title")}>{b.hero.name}</h2>
            <p className={cx("muted small")}>
              Build compartilhada por {b.by} em {new Date(b.sharedAt).toLocaleDateString("pt-BR")}
              {b.sets?.length ? ` · ${b.sets.map((s: any) => SET_PT[s.set] || s.set).join(" + ")}` : ""}
            </p>
            <div className={cx("shared-stats")}>
              {Object.entries(b.stats).map(([k, v]: [string, any]) => (
                <span key={k}>
                  <b>{STAT_PT[k]}</b> {fmt(k, v ?? 0)}
                </span>
              ))}
            </div>
            {Object.keys(b.damage || {}).length > 0 && (
              <p className={cx("small")}>
                Dano médio:{" "}
                {Object.entries(b.damage)
                  .map(([k, d]: [string, any]) => `${k} ${Number(d.expected).toLocaleString("pt-BR")}`)
                  .join(" · ")}
              </p>
            )}
            <div className={cx("shared-items")}>
              {b.items.map((it: any, i: number) => (
                <div key={i} className={cx("item")}>
                  <div className={cx("slot")}>
                    {SLOT_PT[it.slot]}{" "}
                    <span className={cx("muted small")}>
                      +{it.enhance} · nv {it.level}
                      {it.reforged ? " · reforjar" : ""}
                    </span>
                  </div>
                  <div className={cx("set")}>{SET_PT[it.set] || it.set}</div>
                  <div className={cx("main")}>
                    {STAT_PT[it.main.type]} {fmt(it.main.type, it.main.value)}
                  </div>
                  <ul className={cx("subs")}>
                    {Object.entries(it.subs).map(([k, v]: [string, any]) => (
                      <li key={k}>
                        {STAT_PT[k]} {fmt(k, v)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <Button className={cx("linkish")} onClick={() => downloadBuildImage(b.hero, b)}>
              🖼 Baixar imagem
            </Button>
          </>
        )}
        <Button variant="primary" className={cx("login-go")} onClick={close}>
          Abrir o Planejador
        </Button>
      </div>
    </div>
  );
}
