import { useEffect, useRef, useState } from "react";
import { revealInPane } from "../../constants";
import SpineStage, { useAnimationsPaused } from "../SpineStage";
import { spotlight } from "../Spotlight";
import { Button, HeroIcon, ProgressBar, bindStyles } from "../../ui";
import styles from "./draft.module.css";

const cx = bindStyles(styles);

export function Slot({ code, hero, label, tag, banned, onRemove, active, focused, onFocus }: any) {
  return (
    <div
      className={cx(`d-slot ${code ? "filled" : ""} ${active ? "active" : ""} ${banned ? "banned" : ""} ${focused ? "focused" : ""}`)}
      onClick={code ? onFocus : undefined}
    >
      <span className={cx("d-slot-n")}>{label}</span>
      <HeroIcon code={code} size={40} dim={banned} />
      <div className={cx("d-slot-txt")}>
        <div className={cx("d-slot-name")}>{code ? hero?.name || code : active ? "Escolhendo..." : "–"}</div>
        {tag && <div className={cx("d-slot-tag")}>{tag}</div>}
      </div>
      {code && onRemove && (
        <Button
          size="icon"
          title="Remover (e tudo depois dele)"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          ×
        </Button>
      )}
    </div>
  );
}

export function TeamColumn({ side, s, ph, heroes, removeFrom, contrib }: any) {
  const mine = side === "me";
  const picks = s.picks[side];
  const prebans = s.prebans[side];
  const bannedHere = mine ? s.postban.opp : s.postban.me; // herói deste time que levou pós-ban
  const order: any[] = [];
  // posição de cada pick deste lado na ordem geral (1..10)
  const first = s.first === side;
  const pos = first ? [1, 4, 5, 8, 9] : [2, 3, 6, 7, 10];
  for (let i = 0; i < 5; i++) order.push(pos[i]);
  const nextIdx = ph.phase === "pick" && ph.turn === side ? picks.length : -1;
  // Palco animado: o herói clicado, ou o último escolhido.
  const [focus, setFocus] = useState<any>(null);
  const shown = picks.includes(focus) ? focus : picks[picks.length - 1] || null;
  // Destaque animado: ao entrar um pick novo ou ao clicar num pick, o herói abre no centro e vai para o palco.
  const stageRef = useRef<any>(null);
  const paused = useAnimationsPaused();
  const lastLen = useRef(picks.length);
  const showOff = (code) => {
    // Garante o palco visível no painel do tabuleiro antes do herói "voar" até ele.
    if (code) revealInPane(stageRef.current);
    if (code && !paused) spotlight(code, { name: heroes.get(code)?.name || code, target: () => stageRef.current });
  };
  useEffect(() => {
    if (picks.length > lastLen.current) showOff(picks[picks.length - 1]);
    lastLen.current = picks.length;
  }, [picks.length]);
  const c = new Map<string, number>((contrib || []).map((x) => [x.code, x.pp]));
  return (
    <div className={cx(`d-team ${mine ? "me" : "opp"}`)}>
      <h3>
        {mine ? "Meu time" : "Oponente"} {first && <span className={cx("badge")}>1º pick</span>}
      </h3>
      <div className={cx("d-stage-wrap")} ref={stageRef}>
        {shown ? (
          <SpineStage key={shown} code={shown} className={cx("d-stage")} />
        ) : (
          <div className={cx("d-stage empty")}>{mine ? "Seus picks aparecem aqui" : "Picks do oponente"}</div>
        )}
        {shown && <span className={cx("d-stage-name")}>{heroes.get(shown)?.name || shown}</span>}
      </div>
      <div className={cx("d-prebans")}>
        <span className={cx("muted small")}>Pré-bans</span>
        {Array.from({ length: s.prebanCount }, (_, i) => (
          <span
            key={i}
            title={prebans[i] ? heroes.get(prebans[i])?.name || prebans[i] : "Pré-ban"}
            className={cx(`d-preban ${ph.phase === "preban" && ph.turn === side && i === prebans.length ? "active" : ""}`)}
          >
            <HeroIcon code={prebans[i]} size={30} dim />
            {prebans[i] && (
              <Button
                size="icon"
                className={cx("tiny")}
                title="Remover"
                onClick={() => removeFrom({ type: "preban", side, code: prebans[i] })}
              >
                ×
              </Button>
            )}
          </span>
        ))}
      </div>
      {Array.from({ length: 5 }, (_, i) => {
        const code = picks[i];
        const prot = s.protectedSlot === i + 1;
        const banned = code && code === bannedHere;
        const tags: any[] = [];
        if (prot) tags.push("🛡 protegido");
        if (banned) tags.push("banido no pós-ban");
        else if (code && c.has(code)) tags.push(`${(c.get(code) ?? 0) >= 0 ? "+" : ""}${c.get(code)} pp no time`);
        return (
          <Slot
            key={i}
            code={code}
            hero={heroes.get(code)}
            label={order[i]}
            tag={tags.join(" · ")}
            banned={banned}
            active={i === nextIdx}
            onRemove={code ? () => removeFrom({ type: "pick", side, code }) : null}
            focused={code && code === shown}
            onFocus={() => {
              if (code !== shown) showOff(code);
              setFocus(code);
            }}
          />
        );
      })}
    </div>
  );
}

export function WinBar({ p, label }: any) {
  if (p == null) return null;
  return (
    <ProgressBar
      className={cx("d-winbar")}
      fillClassName={cx("d-winbar-me")}
      size="lg"
      value={p}
      label="Chance de vitória"
      title="Chance estimada pelo modelo com as estatísticas de RTA"
    >
      <b>{p.toFixed(1)}%</b>
      <span className={cx("d-winbar-label")}>{label}</span>
      <b>{(100 - p).toFixed(1)}%</b>
    </ProgressBar>
  );
}

/* ---------------- Sugestões ---------------- */
