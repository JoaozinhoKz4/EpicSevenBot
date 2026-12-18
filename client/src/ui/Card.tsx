import type { HTMLAttributes, ReactNode } from "react";
import clsx from "clsx";
import styles from "./Card.module.css";

interface CardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title?: ReactNode;
  /** Número do passo ao lado do título (como em "1 Gear"). */
  step?: number;
  /** Conteúdo à direita do título (botões, filtros). */
  actions?: ReactNode;
  /** "panel" = seção principal; "inset" = caixa dentro de outra seção. */
  variant?: "panel" | "inset";
  as?: "section" | "div" | "article";
}

/** Caixa com borda e fundo do tema, com título opcional. */
export function Card({ title, step, actions, variant = "panel", as: Tag = "section", className, children, ...rest }: CardProps) {
  return (
    <Tag className={clsx(styles.card, styles[variant], className)} {...rest}>
      {(title || actions) && (
        <div className={styles.head}>
          {title && (
            <h2 className={styles.title}>
              {step != null && <span className={styles.step}>{step}</span>}
              {title}
            </h2>
          )}
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
      )}
      {children}
    </Tag>
  );
}
