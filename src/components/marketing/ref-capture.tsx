"use client";

import { useEffect } from "react";

/** Remembers a referral code from a shared link (?ref=CODE) until sign-up. */
export function RefCapture() {
  useEffect(() => {
    try {
      const code = new URLSearchParams(window.location.search).get("ref")?.trim().toUpperCase();
      if (code && /^[A-Z0-9-]{4,20}$/.test(code)) localStorage.setItem("lux:ref", code);
    } catch {}
  }, []);
  return null;
}
