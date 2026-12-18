import { Tabs as RadixTabs } from "radix-ui";
import type { ReactNode } from "react";
import clsx from "clsx";
import styles from "./Tabs.module.css";

export interface TabItem {
  value: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

interface TabsProps {
  items: TabItem[];
  value: string;
  onValueChange: (value: string) => void;
  /** Rótulo da lista de abas para leitores de tela. */
  label: string;
  className?: string;
  listClassName?: string;
}

/** Abas (Radix Tabs): setas do teclado trocam de aba. O conteúdo das abas inativas não é montado. */
export function Tabs({ items, value, onValueChange, label, className, listClassName }: TabsProps) {
  return (
    <RadixTabs.Root className={clsx(styles.root, className)} value={value} onValueChange={onValueChange}>
      <RadixTabs.List className={clsx(styles.list, listClassName)} aria-label={label}>
        {items.map((t) => (
          <RadixTabs.Trigger key={t.value} value={t.value} disabled={t.disabled} className={styles.trigger}>
            {t.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {items.map((t) => (
        <RadixTabs.Content key={t.value} value={t.value} className={styles.content}>
          {t.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}
