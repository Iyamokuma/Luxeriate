import type { Metadata } from "next";
import { Mail, MapPin, Phone, Truck } from "lucide-react";
import { WHATSAPP_HELLO } from "@/components/marketing/whatsapp";
import { WhatsAppGlyph } from "@/components/ui/whatsapp-glyph";
import { getCollectionPoints, getPublicSettings, splitPoints } from "@/lib/data/catalog";
import { whatsappLink } from "@/lib/format";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Questions about a package, a payment or delivery? Send Luxuriate Foodstuff a message, call us or chat on WhatsApp.",
};

export default async function ContactPage() {
  const [s, points] = await Promise.all([getPublicSettings(), getCollectionPoints()]);
  const { hubs, delivery } = splitPoints(points);
  const phones = [...new Set([s.support_phone, s.whatsapp_number].filter(Boolean) as string[])];

  return (
    <div className="relative isolate overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-[radial-gradient(60%_70%_at_15%_0%,rgb(233_199_107/0.22),transparent_70%)]" />
      <div className="mx-auto max-w-[77.5rem] px-4 pb-24 pt-14 sm:px-6 sm:pt-20 lg:px-8">
        <p className="inline-flex items-center gap-2 rounded-full border border-ink-900/[0.07] bg-white/75 px-3 py-1.5 font-mono text-[0.65rem] font-medium uppercase tracking-[0.14em] text-ink-600 backdrop-blur">
          <span className="size-1.5 rounded-full bg-honey-500" /> Contact us
        </p>
        <h1 className="mt-6 max-w-3xl text-[clamp(2.4rem,5vw,3.75rem)] font-extrabold leading-[1.02] tracking-[-0.045em] text-ink-950">
          We&apos;d love to hear from you<span className="text-honey-500">.</span>
        </h1>
        <p className="mt-5 max-w-xl text-[1.0625rem] leading-[1.7] text-ink-600">
          Questions about a package, a payment, collection or delivery? Send us a message below, or reach us directly. A real person reads every one.
        </p>

        <div className="mt-12 grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-10">
          {/* Ways to reach us */}
          <div className="space-y-4">
            {s.whatsapp_number && (
              <a
                href={whatsappLink(s.whatsapp_number, WHATSAPP_HELLO)}
                target="_blank"
                rel="noreferrer"
                className="group relative flex items-center gap-4 overflow-hidden rounded-[1.5rem] bg-[#0f5132] p-5 text-cream shadow-[0_24px_48px_-28px_rgb(15_81_50/0.8)] transition-transform hover:-translate-y-0.5 sm:p-6"
              >
                <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-[#25d366]/25 blur-2xl" />
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#25d366] text-white shadow-[0_8px_20px_-8px_rgb(37_211_102/0.8)]">
                  <WhatsAppGlyph className="size-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[1.0625rem] font-bold tracking-[-0.01em]">Chat on WhatsApp</span>
                  <span className="mt-0.5 block text-sm text-[#cdebd9]">{s.whatsapp_number} · tap to start a chat</span>
                </span>
              </a>
            )}

            <div className="divide-y divide-line rounded-[1.5rem] border border-line bg-white shadow-[0_20px_40px_-32px_rgb(60_40_10/0.35)]">
              {phones.length > 0 && (
                <ContactRow icon={Phone} label="Call us">
                  <span className="flex flex-wrap gap-x-4 gap-y-1">
                    {phones.map((p) => (
                      <a key={p} href={`tel:${p.replace(/\s/g, "")}`} className="font-semibold text-ink-900 hover:text-forest-700">
                        {p}
                      </a>
                    ))}
                  </span>
                </ContactRow>
              )}
              {s.support_email && (
                <ContactRow icon={Mail} label="Email">
                  <a href={`mailto:${s.support_email}`} className="break-all font-semibold text-ink-900 hover:text-forest-700">
                    {s.support_email}
                  </a>
                </ContactRow>
              )}
              {hubs.map((h) => (
                <ContactRow key={h.id} icon={MapPin} label={h.name}>
                  <span className="text-ink-700">
                    {h.address}
                    {h.state ? `, ${h.state}` : ""}
                  </span>
                </ContactRow>
              ))}
              {delivery && (
                <ContactRow icon={Truck} label="Nationwide delivery">
                  <span className="text-ink-700">We deliver packages to any state in Nigeria. Pick your state when you join. You can join from any country.</span>
                </ContactRow>
              )}
              {s.office_address && (
                <ContactRow icon={MapPin} label="Office">
                  <span className="text-ink-700">{s.office_address}</span>
                </ContactRow>
              )}
            </div>
          </div>

          {/* The form */}
          <div className="rounded-[1.75rem] border border-line bg-white p-5 shadow-[0_30px_60px_-40px_rgb(60_40_10/0.45)] sm:p-8">
            <h2 className="text-[1.375rem] font-bold tracking-[-0.025em] text-ink-950 sm:text-[1.5rem]">Send us a message</h2>
            <p className="mt-1 text-[0.9375rem] text-ink-500">We&apos;ll reply by email, or call you if you leave a number.</p>
            <ContactForm />
          </div>
        </div>
      </div>
    </div>
  );
}

function ContactRow({ icon: Icon, label, children }: { icon: React.ComponentType<{ className?: string }>; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3.5 px-5 py-4 sm:px-6">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-sand text-forest-700">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 text-[0.9375rem] leading-relaxed">
        <p className="text-[0.75rem] font-semibold uppercase tracking-[0.12em] text-ink-400">{label}</p>
        <div className="mt-0.5">{children}</div>
      </div>
    </div>
  );
}
