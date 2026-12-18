import { Progress } from "radix-ui";
import type { ReactNode } from "react";
import clsx from "clsx";
import styles from "./ProgressBar.module.css";

export type ProgressTone = "accent" | "good" | "mid" | "bad" | "low" | "info";

interface ProgressBarProps {
  /** Valor de 0 a 100. */
  value: number;
  /** Largura mínima visível da barra, em %, para valores muito baixos não sumirem. */
  minVisible?: number;
  tone?: ProgressTone;
  /** xs = 6px, sm = 8px, lg = 22px com texto por cima. */
  size?: "xs" | "sm" | "lg";
  /** Listras diagonais (ex.: amostra pequena). */
  striped?: boolean;
  /** Texto por cima da barra (só no tamanho lg). */
  children?: ReactNode;
  /** Classe do trilho (largura, cor de fundo...). */
  className?: string;
  /** Classe da parte preenchida, para cores específicas de uma tela. */
  fillClassName?: string;
  label?: string;
  title?: string;
}

/**
 * Barra de progresso (Radix Progress, com role="progressbar" e aria-valuenow).
 * É o ÚNICO componente com estilo inline: a largura é calculada em tempo de execução e não existe
 * forma de passar um número arbitrário para o CSS sem ele. O lint libera só este arquivo.
 */
export function ProgressBar({
  value,
  minVisible = 0,
  tone = "accent",
  size = "sm",
  striped,
  children,
  className,
  fillClassName,
  label,
  title,
}: ProgressBarProps) {
  const v = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const shown = Math.max(minVisible, v);
  return (
    <Progress.Root className={clsx(styles.track, styles[size], className)} value={v} max={100} aria-label={label} title={title}>
      <Progress.Indicator
        className={clsx(styles.fill, styles[tone], striped && styles.striped, fillClassName)}
        style={{ width: `${shown}%` }}
      />
      {children && <span className={styles.text}>{children}</span>}
    </Progress.Root>
  );
}
