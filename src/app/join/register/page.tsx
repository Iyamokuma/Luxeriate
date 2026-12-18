import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinFlow, JoinSkeleton } from "../join-flow";

export const metadata: Metadata = {
  title: "Register",
  description: "Open your Luxuriate account with the one-time registration fee, and join a foodstuff package later from your dashboard.",
  robots: { index: false },
};

/** Join us with "Register only" already chosen. It can still be changed. */
export default function RegisterPage() {
  return (
    <Suspense fallback={<JoinSkeleton />}>
      <JoinFlow start="register" />
    </Suspense>
  );
}
