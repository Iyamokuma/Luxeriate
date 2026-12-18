"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession } from "@/lib/auth";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/email/send";
import { layout } from "@/lib/email/render";
import { canonicalPhone, isBlankPhone, prettyPhone } from "@/lib/phone";
import { fieldErrors } from "@/lib/validation";
import { CONTACT_TOPICS } from "./topics";

const schema = z.object({
  full_name: z.string().trim().min(2, "Tell us your name").max(120),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
  phone: z
    .string()
    .trim()
    .max(40)
    // only a country code, with no number after it, counts as empty
    .transform((v) => (isBlankPhone(v) ? "" : prettyPhone(v)))
    // a Nigerian landline is fine here too
    .refine((v) => v === "" || canonicalPhone(v) !== null || /^0\d{7,10}$/.test(v.replace(/\D/g, "")), "Enter a valid phone number, or leave it empty"),
  topic: z.enum(CONTACT_TOPICS.map((t) => t.value) as [string, ...string[]], { error: "Choose what it's about" }),
  message: z.string().trim().min(10, "Tell us a little more (at least 10 characters)").max(4000, "Keep it under 4,000 characters"),
  // a field people never see; bots fill it in
  company: z.string().max(200).optional(),
});

export type ContactResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The website's contact form: kept in Admin → Messages and emailed to the business. */
export async function sendContactMessage(input: Record<string, string>): Promise<ContactResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const d = parsed.data;
  if (d.company) return { ok: true }; // quietly drop what a bot sent

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  const senderHash = createHash("sha256").update(`contact:${ip}`).digest("hex");
  const admin = createAdminClient();

  // at most five messages an hour from one connection
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await admin.from("contact_messages").select("id", { count: "exact", head: true }).eq("sender_hash", senderHash).gte("created_at", since);
  if ((count ?? 0) >= 5) {
    return { ok: false, error: "You've sent a few messages in the last hour. Please WhatsApp or call us instead." };
  }

  const session = await getSession("customer").catch(() => null);
  const topic = CONTACT_TOPICS.find((t) => t.value === d.topic)!.label;

  const { data: saved, error: saveError } = await admin
    .from("contact_messages")
    .insert({
      full_name: d.full_name,
      email: d.email,
      phone: d.phone || null,
      topic: d.topic,
      message: d.message,
      user_id: session?.userId ?? null,
      sender_hash: senderHash,
    })
    .select("id")
    .single();
  if (saveError) console.error("[contact] message not saved", saveError.message);

  const { data: settings } = await admin.from("app_settings").select("business_name, support_email").eq("id", 1).single();
  const businessName = settings?.business_name ?? "Luxuriate Foodstuff";
  const to = settings?.support_email || env.emailReplyTo;

  let emailed = false;
  if (to) {
    const rows: [string, string][] = [
      ["Name", d.full_name],
      ["Email", d.email],
      ["Phone", d.phone || "Not given"],
      ["About", topic],
      ...(session ? ([["Account", "Signed in as a customer"]] as [string, string][]) : []),
    ];
    const html = layout({
      businessName,
      siteUrl: env.siteUrl,
      preheader: d.message.slice(0, 120),
      footerNote: "Sent from the contact form on the website. Reply to this email to answer the customer.",
      contentHtml: `
        <p style="margin:0 0 6px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#8f867b">New message</p>
        <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;color:#1e1a16">${esc(d.full_name)} wrote about ${esc(topic.toLowerCase())}</h1>
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 18px;font-size:14px">
          ${rows.map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#8f867b;white-space:nowrap">${k}</td><td style="padding:4px 0;color:#1e1a16;font-weight:600">${esc(v)}</td></tr>`).join("")}
        </table>
        <div style="padding:16px 18px;border-radius:14px;background:#f6f0e6;white-space:pre-wrap;font-size:15px;line-height:1.6;color:#3d362f">${esc(d.message)}</div>
        <p style="margin:18px 0 0;font-size:14px;color:#3d362f">See every message in <a href="${esc(env.siteUrl)}/admin/messages" style="color:#0d6236">Admin → Messages</a>.</p>`,
    });
    const text = `New message from ${d.full_name} about ${topic}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${d.message}\n\nReply to this email to answer the customer.`;
    const res = await sendEmail({ to, subject: `New message: ${topic} – ${d.full_name}`, html, text, replyTo: d.email });
    emailed = res.ok;
    if (!res.ok) console.error("[contact] email not sent", res.error);
  }

  if (saved && emailed) await admin.from("contact_messages").update({ emailed: true }).eq("id", saved.id);
  if (!saved && !emailed) {
    return { ok: false, error: "We couldn't send your message just now. Please WhatsApp or call us instead." };
  }
  return { ok: true };
}
