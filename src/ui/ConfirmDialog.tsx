import type { ReactNode } from "react";
import { Button } from "./Button";
import { Sheet } from "./Overlay";

/** Own confirmation dialog as a bottom sheet; never `window.confirm` (CLAUDE.md). */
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
    <Sheet label={props.title}>
      <h2 className="text-[1.65rem] font-extrabold leading-tight tracking-tight">{props.title}</h2>
      {props.children && <div className="flex flex-col gap-2 text-lg leading-snug">{props.children}</div>}
      <div className="mt-2 flex flex-col gap-3">
        <Button onClick={props.onConfirm} pending={props.pending}>
          {props.confirmLabel}
        </Button>
        <button
          onClick={props.onCancel}
          className="font-display min-h-14 w-full rounded-xl text-xl font-bold text-pine-deep ring-1 ring-inset ring-pine/25"
        >
          {props.cancelLabel ?? "Zurück"}
        </button>
      </div>
    </Sheet>
  );
}
