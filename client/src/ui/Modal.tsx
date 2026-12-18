import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import clsx from "clsx";
import styles from "./Modal.module.css";

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Texto curto abaixo do título (também lido por leitores de tela). */
  description?: ReactNode;
  children: ReactNode;
  /** Botões do rodapé. */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/** Janela modal (Radix Dialog): prende o foco, fecha com Esc e com clique fora. */
export function Modal({ open, onOpenChange, title, description, children, footer, size = "md", className }: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          className={clsx(styles.content, styles[size], className)}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <header className={styles.head}>
            <Dialog.Title className={styles.title}>{title}</Dialog.Title>
            <Dialog.Close className={styles.close} aria-label="Fechar">
              ×
            </Dialog.Close>
          </header>
          {description && <Dialog.Description className={styles.desc}>{description}</Dialog.Description>}
          <div className={styles.body}>{children}</div>
          {footer && <footer className={styles.foot}>{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
