import { WhatsAppGlyph } from "@/components/ui/whatsapp-glyph";
import { getPublicSettings } from "@/lib/data/catalog";
import { whatsappLink } from "@/lib/format";
import { cn } from "@/lib/utils";

export const WHATSAPP_HELLO = "Hello Luxuriate, I'd like to ask about your foodstuff packages.";

/**
 * A WhatsApp button that stays in the bottom-right corner. It moves up over
 * any bar fixed to the bottom of the screen (marked `data-bottom-bar`; see
 * globals.css).
 */
export async function WhatsAppButton({ className }: { className?: string }) {
  const s = await getPublicSettings();
  if (!s.whatsapp_number) return null;
  return (
    <a
      href={whatsappLink(s.whatsapp_number, WHATSAPP_HELLO)}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat with us on WhatsApp"
      className={cn(
        "wa-fab group fixed right-4 z-40 flex items-center gap-2.5 rounded-full bg-[#25d366] p-3.5 text-white shadow-[0_12px_30px_-8px_rgb(18_140_70/0.6),0_2px_6px_rgb(0_0_0/0.15)] ring-1 ring-black/5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_38px_-10px_rgb(18_140_70/0.7),0_2px_6px_rgb(0_0_0/0.15)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#25d366]/40 sm:right-6 md:py-3 md:pl-3.5 md:pr-5 print:hidden",
        className,
      )}
    >
      <span aria-hidden className="absolute inset-0 -z-10 rounded-full bg-[#25d366] motion-safe:animate-[wa-ping_2.4s_ease-out_1.2s_2]" />
      <WhatsAppGlyph className="size-7 md:size-6" />
      <span className="hidden text-[0.9375rem] font-semibold tracking-[-0.01em] md:inline">Chat with us</span>
    </a>
  );
}
