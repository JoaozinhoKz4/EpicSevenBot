import clsx, { type ClassValue } from "clsx";

/**
 * Liga um CSS Module a um gerador de classes, como o classnames/bind:
 *   const cx = bindStyles(styles);
 *   <div className={cx("g-row", selected && "on")} />
 * Cada nome que existe no módulo vira a classe com escopo; os outros (utilitárias globais como
 * "muted" e "small", ou classes que vieram de outro componente) passam como estão.
 */
export function bindStyles(styles: Record<string, string>) {
  return (...args: ClassValue[]) =>
    clsx(...args)
      .split(" ")
      .filter(Boolean)
      .map((c) => styles[c] ?? c)
      .join(" ");
}
