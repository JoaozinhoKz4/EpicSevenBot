import { useMemo, useState } from "react";
import { rtaApi } from "../../api";
import { norm } from "./historyShared";
import styles from "./draft.module.css";
import { Button, Input, bindStyles } from "../../ui";

const cx = bindStyles(styles);

export function Mini({ code, heroes, banned, onClick, title }: any) {
  const name = heroes.get(code)?.name || code;
  return (
    <img
      className={cx(`dh-ico ${banned ? "ban" : ""} ${onClick ? "click" : ""}`)}
      src={`/api/icon/${code}`}
      alt={name}
      title={title || `${name}${banned ? " (pós-ban)" : ""}`}
      loading="lazy"
      onClick={onClick}
    />
  );
}

/** Marcar o resultado do draft que acabou de terminar (fica no histórico da conta). */
export function DraftResult({ draft, onChange }: any) {
  if (!draft) return null;
  const set = (result) =>
    rtaApi
      .patchDraft(draft.id, { result: draft.result === result ? null : result })
      .then((r) => onChange?.(r.draft))
      .catch(() => {});
  return (
    <div className={cx("row dh-result")}>
      <span className={cx("muted small")}>Draft salvo no seu histórico. Como foi a partida? (dá para marcar depois em "Meus drafts")</span>
      <Button className={cx(draft.result === "win" ? "on win" : "")} onClick={() => set("win")}>
        ✓ Venci
      </Button>
      <Button className={cx(draft.result === "loss" ? "on loss" : "")} onClick={() => set("loss")}>
        ✗ Perdi
      </Button>
    </div>
  );
}

/** Busca de herói por nome: mostra até 10 opções e chama onPick com o código. */
export function HeroSearch({ heroes, onPick, exclude }: any) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = norm(q);
    if (!t) return [];
    return [...heroes.values()].filter((h) => !exclude.has(h.code) && norm(h.name).includes(t)).slice(0, 10);
  }, [q, heroes, exclude]);
  const pick = (code) => {
    onPick(code);
    setQ("");
  };
  return (
    <div className={cx("dh-search")}>
      <Input
        value={q}
        placeholder="Buscar herói pelo nome (Enter escolhe o primeiro)…"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && list[0]) pick(list[0].code);
        }}
      />
      {list.length > 0 && (
        <div className={cx("dh-suggest")}>
          {list.map((h) => (
            <Button key={h.code} type="button" onClick={() => pick(h.code)} title={h.name}>
              <img className={cx("dh-ico")} src={`/api/icon/${h.code}`} alt="" loading="lazy" /> {h.name}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
