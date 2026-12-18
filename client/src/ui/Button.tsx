import { forwardRef, type ButtonHTMLAttributes } from "react";
import clsx from "clsx";
import styles from "./Button.module.css";

export type ButtonVariant = "default" | "primary" | "ghost" | "danger";
export type ButtonSize = "md" | "sm" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Botão de alternância ligado (ex.: filtro ativo). Também marca aria-pressed. */
  active?: boolean;
}

/** Botão padrão do app. Sempre type="button", a não ser que se peça "submit". */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "default", size = "md", active, className, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-pressed={active}
      className={clsx(styles.btn, styles[variant], styles[size], active && styles.active, className)}
      {...rest}
    />
  );
});

/** Botão só com ícone: exige um rótulo para leitores de tela. */
export const IconButton = forwardRef<HTMLButtonElement, Omit<ButtonProps, "size"> & { label: string }>(function IconButton(
  { label, title, ...rest },
  ref,
) {
  return <Button ref={ref} size="icon" aria-label={label} title={title ?? label} {...rest} />;
});
