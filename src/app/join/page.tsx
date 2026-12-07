import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinFlow, JoinSkeleton } from "./join-flow";

export const metadata: Metadata = {
  title: "Join us",
  description: "Open your Luxuriate account: a one-time registration fee, with a foodstuff package added now or later.",
  robots: { index: false },
};

/** Every "Join us" button lands here: registration, with a package as an optional add-on. */
export default function JoinUsPage() {
  return (
    <Suspense fallback={<JoinSkeleton />}>
      <JoinFlow />
    </Suspense>
  );
}
