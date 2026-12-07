"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

/** One-off confirmations that arrive in the back office by URL, e.g. after a password reset. */
export function AdminNotices() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const password = params.get("password");

  useEffect(() => {
    if (password !== "updated") return;
    toast.success("Your password has been updated.", { description: "Use it the next time you sign in to the back office." });
    const next = new URLSearchParams(params);
    next.delete("password");
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
    // run once per arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [password]);

  return null;
}
