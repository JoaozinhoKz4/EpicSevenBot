import { useState } from "react";
import { PCT_STATS, SET_PT, SLOT_PT, STATS, STAT_PT, fmt } from "../../constants";
import { SetIcon, SlotIcon, StatIcon } from "../Icons";
import { openManualGear } from "../ManualGear";
import PieceFix from "./PieceFix";
import { STATUS, activeSets, dateTxt, periodTitle, val } from "./historyShared";
import { cx } from "./styles";
import { Button } from "../../ui";
export function Delta({ k, now, then }: any) {
  if (now == null || then == null) return null;
  const d = Math.round(then) - Math.round(now);
  if (!d) return null;
  return (
    <span className={cx(`h-delta ${d > 0 ? "up" : "down"}`)} title={`Comparado com a build atual (${fmt(k, now)})`}>
      {d > 0 ? "+" : ""}
      {d}
      {PCT_STATS.has(k) ? "%" : ""}
    </span>
  );
}

/** Etiquetas de origem da peça: corrigida na leitura, ajustada por você ou do gear manual. */
export function PieceFlags({ it }: any) {
  const out: any[] = [];
  if (it.manual)
    out.push(
      <span key="m" className={cx("h-flag man")} title="Peça digitada no gear manual">
        gear manual
      </span>,
    );
  else if (it.fixed)
    out.push(
      <span key="f" className={cx("h-flag fix")} title="Você ajustou esta peça">
        ✎ ajustada
      </span>,
    );
  else if (it.noLevel || it.autoFix?.length) {
    const what = [
      it.noLevel && "nível 0",
      it.autoFix?.includes("main") && "principal zerado",
      it.autoFix?.includes("slot") && "sem slot",
      it.autoFix?.includes("set") && "set novo",
    ]
      .filter(Boolean)
      .join(", ");
    out.push(
      <span
        key="a"
        className={cx("h-flag warn")}
        title={`O gear.txt trouxe esta peça com ${what}. O bot corrigiu o que deu; confira no jogo e ajuste se precisar.`}
      >
        ⚠ conferir
      </span>,
    );
  }
  return out;
}

export function Period({ p, now, nowSlots, code, onChanged }: any) {
  const [open, setOpen] = useState(p.current);
  const [fixing, setFixing] = useState<any>(null);
  const sets = activeSets(p.items);
  const toSwap = p.items.filter((it) => !it.sameAsNow);
  const gone = p.items.filter((it) => it.status === "gone").length;
  // Slots vazios nesta build que hoje têm peça: é preciso tirar a peça atual.
  const toRemove = p.missing.filter((s) => nowSlots.has(s)).length;
  const changes = toSwap.length + toRemove;
  return (
    <div className={cx(`h-period ${p.current ? "current" : ""} ${open ? "open" : ""}`)}>
      <Button className={cx("h-period-head")} onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className={cx("h-dot")} aria-hidden="true" />
        <span className={cx("h-period-title")}>
          <b>{periodTitle(p)}</b>
          <span className={cx("muted small")}>
            {p.current ? `desde ${dateTxt(p.from)}` : `${p.snaps} ${p.snaps === 1 ? "registro" : "registros"}`}
            {" · "}
            {p.items.length}/6 peças
            {p.manual ? " · com ajuste manual" : ""}
          </span>
        </span>
        <span className={cx("set-chips")}>
          {sets.length ? (
            sets.map((s) => (
              <span key={s.set} className={cx("set-chip")} title={SET_PT[s.set]}>
                <SetIcon set={s.set} size={20} />
                {SET_PT[s.set] || s.set}
                {s.times > 1 ? ` ×${s.times}` : ""}
              </span>
            ))
          ) : (
            <span className={cx("muted small")}>{p.items.length ? "sem set completo" : "sem equipamento"}</span>
          )}
        </span>
        <span className={cx("grow")} />
        {!p.current && p.items.length > 0 && (
          <span className={cx(`h-restore ${gone ? "bad" : toSwap.length ? "" : "ok"}`)}>
            {changes ? `${changes} ${changes === 1 ? "troca" : "trocas"}${gone ? ` · ${gone} não existe mais` : ""}` : "igual à atual"}
          </span>
        )}
        <span className={cx("h-caret")} aria-hidden="true">
          {open ? "▾" : "▸"}
        </span>
      </Button>
      {p.stats && (
        <div className={cx("h-stats")}>
          {STATS.map((s) => (
            <span key={s} className={cx("stat-pill")} title={STAT_PT[s]}>
              <StatIcon stat={s} size={14} />
              {fmt(s, p.stats[s])}
              {!p.current && <Delta k={s} now={now?.[s]} then={p.stats[s]} />}
            </span>
          ))}
        </div>
      )}
      {open && (
        <div className={cx("h-items")}>
          {p.items.map((it) => {
            const st = STATUS[it.status];
            return (
              <div key={it.id} className={cx(`item h-item ${it.changed ? "changed" : ""} ${p.current ? "" : `st-${st.cls}`}`)}>
                <div className={cx("slot")}>
                  <SlotIcon slot={it.slot} />
                  {SLOT_PT[it.slot]}
                  <span className={cx("muted small")}>
                    +{it.enhance} · nv {it.level || "?"}
                  </span>
                  {it.changed && (
                    <span className={cx("h-new")} title="Peça diferente da build anterior">
                      trocou
                    </span>
                  )}
                </div>
                <div className={cx("h-flags")}>
                  <PieceFlags it={it} />
                </div>
                <div className={cx("set")}>
                  <SetIcon set={it.set} size={18} />
                  {SET_PT[it.set] || it.set}
                  {it.rank ? <span className={cx("muted small")}> · {it.rank}</span> : null}
                </div>
                <div className={cx("main")}>
                  <StatIcon stat={it.main.type} />
                  {STAT_PT[it.main.type]} {val(it.main.type, it.main.value)}
                </div>
                <ul className={cx("subs")}>
                  {Object.entries(it.subs).map(([k, v]) => (
                    <li key={k}>
                      <StatIcon stat={k} size={14} />
                      {STAT_PT[k]} {val(k, v)}
                    </li>
                  ))}
                </ul>
                {p.current &&
                  (it.manual ? (
                    <Button className={cx("linkish small h-adjust")} onClick={() => openManualGear(code)}>
                      Editar no gear manual
                    </Button>
                  ) : (
                    <Button className={cx("linkish small h-adjust")} onClick={() => setFixing(it.id)}>
                      {it.fixed ? "Mudar ajuste" : "Ajustar peça"}
                    </Button>
                  ))}
                {!p.current && (
                  <div className={cx(`h-status ${st.cls}`)}>
                    {st.txt(it)}
                    {it.nowEnhance != null && <span className={cx("muted")}> · hoje +{it.nowEnhance}</span>}
                  </div>
                )}
              </div>
            );
          })}
          {fixing && (
            <PieceFix
              id={fixing}
              onCancel={() => setFixing(null)}
              onDone={(g) => {
                setFixing(null);
                onChanged(g);
              }}
            />
          )}
          {p.missing.map((s) => (
            <div key={s} className={cx("item h-item empty")}>
              <div className={cx("slot")}>
                <SlotIcon slot={s} />
                {SLOT_PT[s]}
              </div>
              <div className={cx("muted small")}>{!p.current && nowSlots.has(s) ? "vazio nesta build: tire a peça atual" : "vazio"}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
