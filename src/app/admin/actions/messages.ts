"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";

/** Mark a contact message as dealt with, or open it again. */
export async function setMessageHandled(id: string, handled: boolean) {
  const auth = await authorize("customers.view");
  if (!auth.ok) return auth;
  if (!z.uuid().safeParse(id).success) return { ok: false as const, error: "That message wasn't found." };
  const { data, error } = await auth.session.supabase
    .from("contact_messages")
    .update({ handled_at: handled ? new Date().toISOString() : null, handled_by: handled ? auth.session.userId : null })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { ok: false as const, error: "We couldn't update that message." };
  refresh();
  return { ok: true as const };
}
