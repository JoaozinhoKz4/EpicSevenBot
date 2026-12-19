import { DropdownMenu } from "radix-ui";
import type { ReactNode } from "react";
import styles from "./Menu.module.css";

interface MenuProps {
  /** Um único elemento que aceite ref (normalmente um <button>): abre o menu ao clicar ou com Enter/Espaço. */
  trigger: ReactNode;
  children: ReactNode;
  align?: "start" | "center" | "end";
  /** Rótulo para leitores de tela do conteúdo do menu. */
  label?: string;
}

/** Menu suspenso (Radix DropdownMenu): navegação por teclado, foco e fechamento com Esc já resolvidos. */
export function Menu({ trigger, children, align = "end", label }: MenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={styles.content} align={align} sideOffset={6} aria-label={label}>
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

interface MenuItemProps {
  children: ReactNode;
  onSelect: () => void;
  /** Ícone ou símbolo à esquerda do texto. */
  icon?: ReactNode;
  /** Texto menor embaixo do rótulo. */
  hint?: string;
  tone?: "default" | "danger";
}

export function MenuItem({ children, onSelect, icon, hint, tone = "default" }: MenuItemProps) {
  return (
    <DropdownMenu.Item className={tone === "danger" ? `${styles.item} ${styles.danger}` : styles.item} onSelect={onSelect}>
      {icon != null && (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      )}
      <span className={styles.text}>
        {children}
        {hint && <span className={styles.hint}>{hint}</span>}
      </span>
    </DropdownMenu.Item>
  );
}

export const MenuSeparator = () => <DropdownMenu.Separator className={styles.separator} />;

/** Cabeçalho do menu (não clicável). */
export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <DropdownMenu.Label className={styles.label}>{children}</DropdownMenu.Label>
);
