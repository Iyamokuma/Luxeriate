import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ForgotPanel } from "../auth-form";

export const metadata: Metadata = { title: "Reset your password" };

/** Password reset for every account: customers from /login, the owner and staff from /admin (?door=team). */
export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<Skeleton className="h-80 rounded-3xl" />}>
      <ForgotPanel />
    </Suspense>
  );
}
