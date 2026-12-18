import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type ReactNode } from "react";
import clsx from "clsx";
import styles from "./Field.module.css";

/** Campo de texto/número padrão. `grow` faz o campo ocupar o espaço livre da linha. */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { grow?: boolean }>(function Input(
  { className, grow, ...rest },
  ref,
) {
  return (
    <input ref={ref} className={clsx(styles.control, grow && styles.grow, rest.type === "number" && styles.number, className)} {...rest} />
  );
});

export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

/**
 * Seleção padrão. É o <select> nativo de propósito: no celular abre o seletor do sistema, que é mais
 * cômodo que uma lista desenhada. Aceita `options` ou <option> como filhos.
 */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { options?: SelectOption[]; grow?: boolean }>(
  function Select({ className, options, children, grow, ...rest }, ref) {
    return (
      <select ref={ref} className={clsx(styles.control, grow && styles.grow, className)} {...rest}>
        {options?.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
        {children}
      </select>
    );
  },
);

/** Caixa de marcar com o texto ao lado, clicável inteira. */
export function Checkbox({ label, className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode }) {
  return (
    <label className={clsx(styles.check, className)}>
      <input type="checkbox" {...rest} />
      <span>{label}</span>
    </label>
  );
}
