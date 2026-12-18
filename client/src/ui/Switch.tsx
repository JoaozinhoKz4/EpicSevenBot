import { Switch as RadixSwitch } from "radix-ui";
import type { ReactNode } from "react";
import clsx from "clsx";
import styles from "./Switch.module.css";

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
  className?: string;
  title?: string;
}

/** Chave liga/desliga (Radix Switch): teclado e ARIA já resolvidos. */
export function Switch({ checked, onCheckedChange, label, disabled, className, title }: SwitchProps) {
  return (
    <label className={clsx(styles.wrap, disabled && styles.disabled, className)} title={title}>
      <RadixSwitch.Root className={styles.track} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled}>
        <RadixSwitch.Thumb className={styles.knob} />
      </RadixSwitch.Root>
      {label && <span>{label}</span>}
    </label>
  );
}
