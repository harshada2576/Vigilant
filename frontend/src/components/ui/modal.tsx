"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

/** Native <dialog>: focus trapping, Escape and focus restore come from the browser. */
export function Modal({ isOpen, onClose, title, children, footer, className }: ModalProps) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();

  React.useEffect(() => {
    const dialog = ref.current;
    if (!isOpen || !dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "sheet w-[min(28rem,calc(100vw-1.5rem))] max-h-[min(40rem,calc(100dvh-1.5rem))] overflow-hidden rounded-3xl border p-0",
        className,
      )}
    >
      <div className="flex max-h-[min(40rem,calc(100dvh-1.5rem))] flex-col">
        <div className="flex items-center justify-between gap-3 px-6 pb-2 pt-5">
          <h2 id={titleId} className="text-xl font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="icon-btn -mr-2" aria-label="Close">
            <X className="size-4.5" />
          </button>
        </div>
        <div className="scroller flex-1 overflow-y-auto px-6 py-3 text-sm">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-6 py-4">{footer}</div>}
      </div>
    </dialog>
  );
}
export default Modal;
