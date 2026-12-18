// Destaque ao escolher um herói: o personagem animado abre grande no centro da tela e depois
// encolhe até o palco de destino (no canto). Um só destaque por vez; um novo substitui o anterior.
// Com as animações pausadas, não abre (o palco de destino só troca de herói).
// Clique ou Esc pulam direto para o fim.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import SpineStage, { useAnimationsPaused } from "./SpineStage";
import styles from "./Spotlight.module.css";
import { bindStyles } from "../ui";

const cx = bindStyles(styles);

const HOLD_MS = 1100; // tempo parado no centro
const FLY_MS = 650; // viagem até o palco

let current: any = null; // { id, code, name, target }
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

/**
 * Abre o destaque. `target` é o elemento do palco final (ou uma função que o devolve).
 */
export function spotlight(code: string, { name = "", target = null }: { name?: string; target?: (() => Element | null) | null } = {}) {
  if (!code) return;
  current = { id: ++seq, code, name, target };
  emit();
}

function useCurrent() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
  );
}

function resolveTarget(t) {
  const el = typeof t === "function" ? t() : t;
  return el && el.isConnected ? el : null;
}

/** Hook para os palcos: dispara o destaque quando `code` muda (não na primeira montagem). */
export function useSpotlightOnChange(code, name, targetRef, enabled = true) {
  const paused = useAnimationsPaused();
  const prev = useRef(code);
  useEffect(() => {
    if (prev.current === code) return;
    prev.current = code;
    if (enabled && code && !paused) spotlight(code, { name, target: () => targetRef.current });
  }, [code, name, targetRef, enabled, paused]);
}

export function SpotlightLayer() {
  const cur = useCurrent();
  const paused = useAnimationsPaused();
  const card = useRef<any>(null);
  const backdrop = useRef<any>(null);
  const [phase, setPhase] = useState("in"); // in | fly

  useEffect(() => {
    if (!cur) return undefined;
    if (paused) {
      current = null;
      emit();
      return undefined;
    }
    setPhase("in");
    let anim: any = null;
    let hidden: any = null;
    const finish = () => {
      if (hidden) hidden.style.visibility = "";
      if (current?.id === cur.id) {
        current = null;
        emit();
      }
    };
    const fly = () => {
      const el = card.current;
      const tgt = resolveTarget(cur.target);
      if (!el || !tgt) {
        finish();
        return;
      }
      setPhase("fly");
      const from = el.getBoundingClientRect();
      const to = tgt.getBoundingClientRect();
      const s = Math.min(to.width / from.width, to.height / from.height);
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.top + to.height / 2 - (from.top + from.height / 2);
      backdrop.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FLY_MS, fill: "forwards", easing: "ease-in" });
      anim = el.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.9 },
        ],
        { duration: FLY_MS, easing: "cubic-bezier(.55,.05,.35,1)", fill: "forwards" },
      );
      anim.onfinish = finish;
    };
    // O palco de destino fica escondido até o destaque pousar nele.
    const tgt = resolveTarget(cur.target);
    if (tgt) {
      hidden = tgt;
      tgt.style.visibility = "hidden";
    }
    const t = setTimeout(fly, HOLD_MS);
    const skip = (e) => {
      if (e.type === "click" || e.key === "Escape") {
        clearTimeout(t);
        anim?.cancel();
        finish();
      }
    };
    window.addEventListener("keydown", skip);
    const bd = backdrop.current;
    bd?.addEventListener("click", skip);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", skip);
      bd?.removeEventListener("click", skip);
      anim?.cancel();
      if (hidden) hidden.style.visibility = "";
    };
  }, [cur, paused]);

  if (!cur || paused) return null;
  return (
    <div className={cx("spot")} aria-hidden="true">
      <div ref={backdrop} className={cx("spot-backdrop")} />
      <div
        ref={card}
        className={cx(`spot-card ${phase}`)}
        onClick={() => {
          current = null;
          emit();
        }}
      >
        <SpineStage key={cur.id} code={cur.code} className={cx("spot-stage")} />
        {cur.name && <span className={cx("spot-name")}>{cur.name}</span>}
      </div>
    </div>
  );
}
