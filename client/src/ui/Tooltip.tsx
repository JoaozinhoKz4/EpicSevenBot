import { Tooltip as RadixTooltip } from "radix-ui";
import type { ReactNode } from "react";
import styles from "./Tooltip.module.css";

/** Fica no topo do app (main.tsx) para todos os Tooltip dividirem o mesmo atraso. */
export const TooltipProvider = ({ children }: { children: ReactNode }) => (
  <RadixTooltip.Provider delayDuration={300}>{children}</RadixTooltip.Provider>
);

interface TooltipProps {
  content: ReactNode;
  /** Um único elemento que aceite ref (botão, span...). */
  children: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
}

/** Dica ao passar o mouse ou focar com o teclado. Para textos simples, o atributo title continua servindo. */
export function Tooltip({ content, children, side = "top" }: TooltipProps) {
  if (!content) return <>{children}</>;
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content className={styles.content} side={side} sideOffset={6}>
          {content}
          <RadixTooltip.Arrow className={styles.arrow} />
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
}
