// Personagem animado (Spine 3.8), como nas fichas do Takinha Flix.
// O runtime oficial fica em /spine (client/public/spine) e só é baixado quando o primeiro
// palco aparece. Os arquivos de cada herói vêm do backend local (/api/spine/...), que guarda cache.
// Cada palco usa um contexto WebGL: só existe enquanto está visível na tela, e há um teto.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { catalogApi } from "../api";
import styles from "./SpineStage.module.css";
import { Button, bindStyles } from "../ui";

const cx = bindStyles(styles);

const MAX_LIVE = 8;
const PAUSE_KEY = "e7anim-pausadas";
const live = new Set<any>(); // players montados

let runtimeLoad: any = null;
let manifestLoad: any = null;

function loadRuntime() {
  if (window.spine?.SpinePlayer) return Promise.resolve(true);
  if (runtimeLoad) return runtimeLoad;
  runtimeLoad = new Promise((resolve) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/spine/spine-player.css";
    document.head.append(css);
    const s = document.createElement("script");
    s.src = "/spine/spine-player.js";
    s.onload = () => resolve(Boolean(window.spine?.SpinePlayer));
    s.onerror = () => {
      runtimeLoad = null;
      resolve(false);
    };
    document.head.append(s);
  });
  return runtimeLoad;
}

function loadManifest() {
  if (!manifestLoad) {
    manifestLoad = catalogApi
      .spineManifest()
      .catch(() => ({}))
      .then((m) => {
        if (!Object.keys(m).length)
          setTimeout(() => {
            manifestLoad = null;
          }, 30000); // tenta de novo depois
        return m;
      });
  }
  return manifestLoad;
}

/* ---- pausa global (fica salva no navegador) ---- */
const listeners = new Set<() => void>();
function readPaused() {
  try {
    const v = localStorage.getItem(PAUSE_KEY);
    if (v === "1" || v === "0") return v === "1";
  } catch {
    /* sem armazenamento */
  }
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}
let paused = readPaused();
export function setAnimationsPaused(v) {
  paused = v;
  try {
    localStorage.setItem(PAUSE_KEY, v ? "1" : "0");
  } catch {
    /* sem armazenamento */
  }
  for (const p of live) p.paused = v;
  for (const fn of listeners) fn();
}
export function useAnimationsPaused() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => paused,
  );
}

export function PauseAnimationsButton() {
  const p = useAnimationsPaused();
  return (
    <Button
      className={cx("anim-toggle")}
      onClick={() => setAnimationsPaused(!p)}
      title="Vale para todos os personagens e fica salvo neste navegador."
    >
      {p ? "▶ Retomar animações" : "❚❚ Pausar animações"}
    </Button>
  );
}

function dispose(player, host) {
  if (!player) return;
  live.delete(player);
  try {
    player.stopRendering();
  } catch {
    /* já parado */
  }
  try {
    const canvas = host?.querySelector("canvas");
    const gl = canvas?.getContext("webgl") || canvas?.getContext("experimental-webgl");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    /* nada a liberar */
  }
}

/**
 * Palco com o herói animado. Sem animação disponível (herói sem rig, sem rede, teto de palcos),
 * mostra o ícone parado.
 */
/** A altura do palco vem do CSS: a classe passada em className (ex.: .d-stage) define o tamanho. */
export default function SpineStage({ code, className = "" }: any) {
  const box = useRef<any>(null);
  const [visible, setVisible] = useState(false);
  const [state, setState] = useState("loading"); // loading | ok | none

  useEffect(() => {
    const el = box.current;
    if (!el || !("IntersectionObserver" in window)) {
      setVisible(true);
      return undefined;
    }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "150px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !code) return undefined;
    let alive = true;
    let player: any = null;
    const host = document.createElement("div");
    host.className = "spine-host";
    setState("loading");
    Promise.all([loadManifest(), loadRuntime()]).then(([m, ok]) => {
      const info = m[code];
      if (!alive) return;
      if (!ok || !info?.animation || live.size >= MAX_LIVE) {
        setState("none");
        return;
      }
      box.current?.append(host);
      const base = `/api/spine/rig/${encodeURIComponent(info.rig)}/${encodeURIComponent(info.rig)}`;
      const v = info.v ? `?v=${encodeURIComponent(info.v)}` : "";
      try {
        player = new window.spine.SpinePlayer(host, {
          jsonUrl: `${base}.json${v}`,
          atlasUrl: `${base}.atlas${v}`,
          animation: info.animation,
          skin: info.skin,
          alpha: true,
          backgroundColor: "#00000000",
          premultipliedAlpha: true,
          showControls: false,
          viewport: { padLeft: "4%", padRight: "4%", padTop: "4%", padBottom: "2%", debugRender: false, transitionTime: 0 },
          success: (p) => {
            if (!alive) {
              dispose(p, host);
              return;
            }
            p.paused = paused;
            if (paused) p.animationState?.apply?.(p.skeleton);
            setState("ok");
          },
          error: () => {
            if (alive) {
              host.remove();
              setState("none");
            }
          },
        });
        live.add(player);
      } catch {
        setState("none");
      }
    });
    return () => {
      alive = false;
      dispose(player, host);
      host.remove();
    };
  }, [visible, code]);

  return (
    <div ref={box} className={cx(`spine-stage ${state} ${className}`)}>
      {state !== "ok" && code && (
        <img className={cx("spine-fallback")} src={`/api/icon/${encodeURIComponent(code)}`} alt="" loading="lazy" />
      )}
    </div>
  );
}
