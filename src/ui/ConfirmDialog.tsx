import type { ReactNode } from "react";
import { Button } from "./Button";
import { Overlay } from "./Overlay";

/** Own confirmation dialog; never `window.confirm` (CLAUDE.md). */
export function ConfirmDialog(props: {
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Overlay label={props.title} tone="cream">
      <h2 className="mt-8 text-3xl font-bold leading-tight">{props.title}</h2>
      {props.children}
      <div className="mt-auto flex flex-col gap-3">
        <Button onClick={props.onConfirm} pending={props.pending}>
          {props.confirmLabel}
        </Button>
        <Button variant="secondary" className="border-2 border-pine/30" onClick={props.onCancel}>
          {props.cancelLabel ?? "Zurück"}
        </Button>
      </div>
    </Overlay>
  );
}
