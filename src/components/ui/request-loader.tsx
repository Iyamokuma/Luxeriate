"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { LuxLoader } from "@/components/ui/lux-loader";

/**
 * One Luxuriate loader for the whole app. Anything waiting on the server
 * (a Button with `loading`, a payment being confirmed) mounts a
 * <RequestSignal>; while at least one is mounted, <RequestLoader> covers the
 * page with the animated mark. It fades in after a short delay, so requests
 * that finish quickly never flash it.
 */

type Signal = { label?: string; hint?: string };

let signals: Signal[] = [];
const NONE: Signal[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Shows the loader for as long as this is mounted. */
export function RequestSignal({ label, hint }: Signal) {
  useEffect(() => {
    const s: Signal = { label, hint };
    signals = [...signals, s];
    emit();
    return () => {
      signals = signals.filter((x) => x !== s);
      emit();
    };
  }, [label, hint]);
  return null;
}

/** Mounted once, in the root layout. */
export function RequestLoader() {
  const active = useSyncExternalStore(subscribe, () => signals, () => NONE);
  if (active.length === 0) return null;
  const latest = active[active.length - 1];
  // Portalled to the end of <body> so it sits above dialogs and isn't hidden
  // from screen readers by an open dialog.
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="lux-veil pointer-events-auto fixed inset-0 z-[95] flex items-center justify-center bg-paper/75 px-6 backdrop-blur-[3px]"
    >
      <LuxLoader label={latest.label} hint={latest.hint} className="lux-veil-card" />
    </div>,
    document.body,
  );
}
