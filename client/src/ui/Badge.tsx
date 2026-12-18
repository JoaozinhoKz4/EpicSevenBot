import type { HTMLAttributes } from "react";
import clsx from "clsx";
import styles from "./Badge.module.css";

export type BadgeTone = "neutral" | "accent" | "good" | "warn" | "bad";

/** Etiqueta pequena (ex.: "referência", "manual", "novo"). */
export function Badge({
  tone = "neutral",
  pill,
  className,
  ...rest
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone; pill?: boolean }) {
  return <span className={clsx(styles.badge, styles[tone], pill && styles.pill, className)} {...rest} />;
}
