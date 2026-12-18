import type { ReactNode } from "react";
import clsx from "clsx";
import styles from "./Feedback.module.css";

/** Indicador de carregamento. Com `label`, o texto aparece ao lado. */
export function Spinner({ label, className }: { label?: ReactNode; className?: string }) {
  return (
    <span className={clsx(styles.wrap, className)} role="status">
      <span className={styles.spinner} aria-hidden="true" />
      {label ? <span>{label}</span> : <span className={styles.srOnly}>Carregando</span>}
    </span>
  );
}

/** Estado vazio de uma lista ou painel: título curto, explicação e ação opcional. */
export function EmptyState({
  title,
  children,
  action,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx(styles.empty, className)}>
      <p className={styles.emptyTitle}>{title}</p>
      {children && <div className={styles.emptyText}>{children}</div>}
      {action && <div>{action}</div>}
    </div>
  );
}
