"use client";

import { useSyncExternalStore } from "react";
import { Eye, EyeOff } from "lucide-react";

/** "Hide my balance", remembered on this device, like a banking app. */
const KEY = "lux:hide-balance";
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function useHidden() {
  return useSyncExternalStore(subscribe, read, () => false);
}

export function HideBalanceButton() {
  const hidden = useHidden();
  return (
    <button
      type="button"
      onClick={() => {
        try {
          if (hidden) localStorage.removeItem(KEY);
          else localStorage.setItem(KEY, "1");
        } catch {}
        listeners.forEach((l) => l());
      }}
      aria-label={hidden ? "Show my balance" : "Hide my balance"}
      aria-pressed={hidden}
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-cream/80 outline-none transition hover:bg-white/[0.14] hover:text-cream focus-visible:ring-2 focus-visible:ring-leaf-300 [&_svg]:size-[1.125rem]"
    >
      {hidden ? <EyeOff /> : <Eye />}
    </button>
  );
}

/** An amount that turns into dots while the balance is hidden. */
export function Private({ children }: { children: string }) {
  const hidden = useHidden();
  return hidden ? (
    <span>
      <span aria-hidden>₦••••••</span>
      <span className="sr-only">Hidden</span>
    </span>
  ) : (
    <>{children}</>
  );
}
