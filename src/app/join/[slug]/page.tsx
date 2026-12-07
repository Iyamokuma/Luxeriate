import type { Metadata } from "next";
import { Suspense } from "react";
import { getCatalog } from "@/lib/data/catalog";
import { JoinFlow, JoinSkeleton } from "../join-flow";

export const metadata: Metadata = { title: "Join us", robots: { index: false } };

export async function generateStaticParams() {
  const { packages } = await getCatalog();
  return packages.length ? packages.map((p) => ({ slug: p.slug })) : [{ slug: "__placeholder__" }];
}

/** Join us with a package already chosen (from its page). It can still be changed. */
export default function JoinPackagePage({ params }: PageProps<"/join/[slug]">) {
  return (
    <Suspense fallback={<JoinSkeleton />}>
      <JoinWithPackage params={params} />
    </Suspense>
  );
}

async function JoinWithPackage({ params }: { params: PageProps<"/join/[slug]">["params"] }) {
  const { slug } = await params;
  return <JoinFlow slug={slug} />;
}
