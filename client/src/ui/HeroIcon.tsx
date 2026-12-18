import { useState } from "react";
import clsx from "clsx";
import styles from "./HeroIcon.module.css";

/** Ícones servidos pelo backend (com cache local). */
export const heroIconUrl = (code: string) => `/api/icon/${encodeURIComponent(code)}`;
export const artifactIconUrl = (code: string) => `/api/artifact-icon/${encodeURIComponent(code)}`;

interface IconProps {
  code?: string | null;
  /** Lado em pixels. Vai nos atributos width/height (não é estilo inline). */
  size?: number;
  title?: string;
  className?: string;
}

/**
 * Espaço reservado quando não há imagem: um SVG com width/height como atributos, assim o tamanho
 * sai do próprio elemento, sem style.
 */
function Placeholder({ size, text, className, title }: { size: number; text: string; className?: string; title?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={title || "sem ícone"}>
      {title && <title>{title}</title>}
      {text && (
        <text x="12" y="12" textAnchor="middle" dominantBaseline="central" fontSize="10" fill="currentColor">
          {text}
        </text>
      )}
    </svg>
  );
}

/** Ícone redondo do herói. Sem código mostra o espaço vazio; se a imagem falhar, mostra "?". */
export function HeroIcon({ code, size = 36, dim = false, title, className }: IconProps & { dim?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!code || failed) {
    return <Placeholder size={size} text={code ? "?" : ""} title={title} className={clsx(styles.hero, styles.empty, className)} />;
  }
  return (
    <img
      className={clsx(styles.hero, dim && styles.dim, className)}
      src={heroIconUrl(code)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      title={title}
      onError={() => setFailed(true)}
    />
  );
}

/** Ícone quadrado do artefato; sem imagem mostra um losango. */
export function ArtifactIcon({ code, size = 18, title, className }: IconProps) {
  const [failed, setFailed] = useState(false);
  if (!code || failed) return <Placeholder size={size} text="◆" title={title} className={clsx(styles.art, styles.empty, className)} />;
  return (
    <img
      className={clsx(styles.art, className)}
      src={artifactIconUrl(code)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      title={title}
      onError={() => setFailed(true)}
    />
  );
}
