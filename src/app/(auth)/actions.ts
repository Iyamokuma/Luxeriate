"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendAccountLink } from "@/lib/email/notify";
import { env } from "@/lib/env";
import { doorOf } from "@/lib/auth";
import type { Door } from "@/lib/supabase/doors";

export type FormState = { error?: string; ok?: boolean; message?: string } | undefined;

const safeNext = (n: unknown) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") ? n : null);

/** The customer login at /login: customer accounts only, kept in the customer session. */
export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ email: z.email(), password: z.string().min(1) })
    .safeParse({ email: String(formData.get("email") ?? "").trim().toLowerCase(), password: formData.get("password") });
  if (!parsed.success) return { error: "Enter your email and password." };

  const supabase = await createClient("customer");
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { error: "That email and password don't match our records." };

  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", data.user.id).single();
  if (doorOf(profile) === "team") {
    await supabase.auth.signOut({ scope: "local" });
    return { error: "This is the customer login. Team members sign in at /admin." };
  }
  if (profile && !profile.is_active) {
    await supabase.auth.signOut({ scope: "local" });
    return { error: "This account has been deactivated. Please contact the owner." };
  }
  const next = safeNext(formData.get("next"));
  redirect(next && !next.startsWith("/admin") && !next.startsWith("/api/admin") ? next : "/dashboard");
}

/** The back-office sign-in at /admin: team accounts only. */
export async function staffSignIn(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ email: z.email(), password: z.string().min(1) })
    .safeParse({ email: String(formData.get("email") ?? "").trim().toLowerCase(), password: formData.get("password") });
  if (!parsed.success) return { error: "Enter your email and password." };

  const supabase = await createClient("team");
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { error: "That email and password don't match our records." };

  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", data.user.id).single();
  if (doorOf(profile) !== "team") {
    await supabase.auth.signOut({ scope: "local" });
    return { error: "This sign-in is for the Luxuriate team. Customers log in at /login." };
  }
  if (!profile!.is_active) {
    await supabase.auth.signOut({ scope: "local" });
    return { error: "This account has been deactivated. Please contact the owner." };
  }
  const next = safeNext(formData.get("next"));
  redirect(next && (next.startsWith("/admin") || next.startsWith("/api/admin") || next.startsWith("/api/receipts/")) ? next : "/admin");
}

export async function requestPasswordReset(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!z.email().safeParse(email).success) return { error: "Enter a valid email address." };

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
    if (!error && data?.properties?.hashed_token) {
      const { data: profile } = await admin.from("profiles").select("full_name, role").eq("id", data.user.id).maybeSingle();
      // `door` only decides where an expired link sends people back to; a valid
      // link always signs the account in at the door its role belongs to
      const hint = doorOf(profile) === "team" ? "&door=team" : "";
      const url = `${env.siteUrl}/auth/confirm?token_hash=${data.properties.hashed_token}&type=recovery&next=/reset-password${hint}`;
      await sendAccountLink("password_reset", email, profile?.full_name ?? "", url);
    }
  } catch (err) {
    console.error("[auth] reset link failed", err);
  }
  // Same answer whether or not the account exists
  return { ok: true, message: "If an account exists for that email, a reset link is on its way. It expires in one hour." };
}

export async function updatePassword(_: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords don't match." };

  // the reset link signed them in at their own door (see /auth/confirm)
  const door: Door = formData.get("door") === "team" ? "team" : "customer";
  const supabase = await createClient(door);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your reset link has expired. Please request a new one." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message.includes("different") ? "Choose a password you haven't used before." : "We couldn't update your password. Please try again." };
  redirect(door === "team" ? "/admin?password=updated" : "/dashboard?password=updated");
}
