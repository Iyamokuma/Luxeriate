"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CircleCheck, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhoneInput } from "@/components/ui/country-picker";
import { Field, Input, Textarea } from "@/components/ui/input";
import { firstName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { sendContactMessage } from "./actions";
import { CONTACT_TOPICS } from "./topics";

const EMPTY = { full_name: "", email: "", phone: "", topic: "", message: "", company: "" };

export function ContactForm() {
  const [v, setV] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<{ name: string; email: string } | null>(null);
  const [pending, start] = useTransition();

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setV((p) => ({ ...p, [k]: e.target.value }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: "" }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await sendContactMessage(v).catch(() => ({ ok: false as const, error: "Please check your connection and try again." }));
      if (r.ok) {
        setSent({ name: v.full_name, email: v.email });
        setV(EMPTY);
        setErrors({});
        return;
      }
      setErrors("fieldErrors" in r && r.fieldErrors ? r.fieldErrors : {});
      toast.error(r.error);
    });
  };

  if (sent) {
    return (
      <div className="mt-6 flex flex-col items-center rounded-2xl bg-forest-50 px-6 py-10 text-center ring-1 ring-inset ring-forest-100" role="status">
        <span className="flex size-14 items-center justify-center rounded-full bg-forest-700 text-cream shadow-[0_10px_24px_-10px_rgb(1_78_34/0.7)]">
          <CircleCheck className="size-7" />
        </span>
        <p className="mt-4 text-xl font-bold tracking-[-0.02em] text-ink-950">Thanks, {firstName(sent.name) || "friend"}. Message sent.</p>
        <p className="mt-1.5 max-w-sm text-[0.9375rem] text-ink-600">
          Our team will get back to you at <span className="font-semibold text-ink-900">{sent.email}</span>. For anything urgent, WhatsApp or call us.
        </p>
        <Button variant="secondary" className="mt-6" onClick={() => setSent(null)}>
          Send another message
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="mt-6 grid gap-5 sm:grid-cols-2">
      <Field label="Your name" htmlFor="c-name" error={errors.full_name}>
        <Input id="c-name" autoComplete="name" value={v.full_name} onChange={set("full_name")} aria-invalid={!!errors.full_name} placeholder="Adaeze Okafor" className="h-12 text-base" />
      </Field>
      <Field label="Email" htmlFor="c-email" error={errors.email}>
        <Input
          id="c-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={v.email}
          onChange={set("email")}
          aria-invalid={!!errors.email}
          placeholder="you@example.com"
          className="h-12 text-base"
        />
      </Field>
      <Field label="Phone" htmlFor="c-phone" optional error={errors.phone} className="sm:col-span-2">
        <PhoneInput
          id="c-phone"
          autoComplete="tel"
          value={v.phone}
          onChange={(phone) => {
            setV((p) => ({ ...p, phone }));
            if (errors.phone) setErrors((er) => ({ ...er, phone: "" }));
          }}
          invalid={!!errors.phone}
          className="h-12 text-base"
        />
      </Field>

      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium text-ink-800">What&apos;s it about?</legend>
        <div id="c-topic" role="radiogroup" aria-label="What's it about?" className="mt-2 flex flex-wrap gap-2">
          {CONTACT_TOPICS.map((t) => {
            const active = v.topic === t.value;
            return (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setV((p) => ({ ...p, topic: t.value }));
                  setErrors((er) => ({ ...er, topic: "" }));
                }}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-semibold transition-all",
                  active
                    ? "border-forest-700 bg-forest-700 text-cream shadow-[0_6px_16px_-8px_rgb(1_78_34/0.7)]"
                    : "border-line-strong bg-white text-ink-700 hover:border-ink-300 hover:text-ink-900",
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        {errors.topic && (
          <p className="mt-1.5 text-[0.8125rem] font-medium text-danger-600" role="alert">
            {errors.topic}
          </p>
        )}
      </fieldset>

      <Field
        label="Message"
        htmlFor="c-message"
        error={errors.message}
        hint={<span className="tnum">{v.message.trim().length.toLocaleString()} / 4,000</span>}
        className="sm:col-span-2"
      >
        <Textarea
          id="c-message"
          rows={6}
          value={v.message}
          onChange={set("message")}
          aria-invalid={!!errors.message}
          maxLength={4000}
          placeholder="How can we help?"
          className="min-h-40 text-base"
        />
      </Field>

      {/* never shown: only bots fill this in */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="c-company">Company</label>
        <input id="c-company" tabIndex={-1} autoComplete="off" value={v.company} onChange={set("company")} />
      </div>

      <div className="flex flex-col-reverse items-stretch gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[0.8125rem] text-ink-400">We only use your details to reply to you.</p>
        <Button type="submit" variant="ink" size="lg" loading={pending} loadingLabel="Sending your message…" className="h-12 rounded-xl px-6">
          Send message <Send />
        </Button>
      </div>
    </form>
  );
}
