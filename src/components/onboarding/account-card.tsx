import Image from "next/image";
import { LogoMark, Wordmark } from "@/components/ui/logo";
import { FOOD } from "@/lib/food-photos";
import { cn } from "@/lib/utils";

/**
 * The customer's foodstuff savings account, drawn as a bank card: a harvest
 * photo under deep green, a chip, and "box ready" where a card's expiry
 * would be. During sign-up it fills in as they type; after the first payment
 * it carries their account number.
 */
export function AccountCard({
  packageName,
  year,
  holder,
  code,
  readyMonth,
  place,
  sheen,
  compact,
  priority,
  className,
}: {
  packageName: string;
  year: number;
  holder?: string;
  code?: string | null;
  /** The final contribution month (ISO date); shown as MM/YY. */
  readyMonth?: string;
  /** Where the package goes, e.g. "Collect at Port Harcourt" or "Delivery to Lagos". */
  place?: string | null;
  /** Change this to run the light sweep across the card. */
  sheen?: number | string;
  /** Tighter type for narrow spots such as dialogs. */
  compact?: boolean;
  priority?: boolean;
  className?: string;
}) {
  const ready = readyMonth ? `${readyMonth.slice(5, 7)}/${readyMonth.slice(2, 4)}` : null;
  return (
    <div
      className={cn(
        "relative isolate aspect-[1.586/1] w-full overflow-hidden rounded-[1.375rem] bg-night text-cream shadow-[0_30px_60px_-30px_rgb(8_24_16/0.75),0_10px_24px_-12px_rgb(8_24_16/0.5)]",
        compact ? "p-4" : "p-5 sm:p-6",
        className,
      )}
    >
      {/* the harvest, under deep green so the type stays crisp */}
      <Image
        src={FOOD.tubers.src}
        alt=""
        fill
        priority={priority}
        sizes="(min-width: 1024px) 24rem, 90vw"
        placeholder="blur"
        className="-z-20 object-cover object-[70%_50%]"
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgb(9_22_16/0.97)_0%,rgb(9_22_16/0.9)_38%,rgb(12_40_26/0.55)_70%,rgb(12_40_26/0.25)_100%)]"
      />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-gradient-to-t from-[rgb(9_22_16/0.85)] to-transparent" />
      <div aria-hidden className="absolute -left-16 -top-20 -z-10 size-56 rounded-full bg-leaf-300/15 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/10" />
      {sheen !== undefined && (
        <span
          key={sheen}
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-1/3 animate-sheen bg-gradient-to-r from-transparent via-white/20 to-transparent"
        />
      )}

      <div className="flex h-full flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Wordmark tone="light" className={compact ? "h-2.5" : "h-3"} />
            <p className={cn("mt-1.5 whitespace-nowrap font-medium uppercase text-leaf-200/80", compact ? "text-[0.5rem] tracking-[0.16em]" : "text-[0.5625rem] tracking-[0.22em]")}>
              Foodstuff savings
            </p>
          </div>
          <p
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full bg-white/10 font-semibold uppercase ring-1 ring-inset ring-white/15 backdrop-blur-sm",
              compact ? "px-2 py-0.5 text-[0.5625rem] tracking-[0.1em]" : "px-2.5 py-1 text-[0.625rem] tracking-[0.14em]",
            )}
          >
            {packageName} · {year}
          </p>
        </div>

        <div>
          <div className="flex items-center gap-2.5">
            <Chip className={compact ? "h-5" : "h-7"} />
            <Contactless className={cn("text-cream/70", compact ? "h-4" : "h-5")} />
          </div>
          <p
            className={cn(
              "font-mono tracking-[0.14em] [text-shadow:0_1px_2px_rgb(0_0_0/0.4)]",
              compact ? "mt-2 text-[0.9375rem]" : "mt-3 text-[1.0625rem] sm:text-lg",
            )}
            aria-label={code ? `Account number ${code}` : "Account number issued on payment"}
          >
            {code ? (
              code
            ) : (
              <>
                LUX-{year}-<span className="text-ink-400">••••••</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className={cn("truncate font-semibold uppercase tracking-[0.1em]", compact ? "text-[0.8125rem]" : "text-sm", !holder && "text-ink-400")}>
              {holder || "Your name here"}
            </p>
            <p className="mt-0.5 truncate text-[0.625rem] text-ink-300">{place || "Account holder"}</p>
          </div>
          <div className="flex shrink-0 items-end gap-2">
            {ready && (
              <>
                <p className="text-right text-[0.4375rem] font-medium uppercase leading-[1.15] tracking-[0.16em] text-ink-300">
                  Box
                  <br />
                  ready
                </p>
                <p className="font-mono text-sm leading-none tracking-wider">{ready}</p>
              </>
            )}
            <LogoMark tone="light" className={compact ? "ml-2 h-6" : "ml-2 h-8"} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Chip({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 40 30" className={cn("w-auto drop-shadow-[0_1px_1px_rgb(0_0_0/0.35)]", className)}>
      <rect x="0.5" y="0.5" width="39" height="29" rx="6" fill="#a6d645" />
      <rect x="0.5" y="0.5" width="39" height="14" rx="6" fill="#ffffff" fillOpacity="0.28" />
      <path d="M0 10h12M0 20h12M28 10h12M28 20h12M12 0v30M28 0v30M12 15h16" stroke="#0c1a14" strokeOpacity="0.28" strokeWidth="1" fill="none" />
    </svg>
  );
}

function Contactless({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 20 24" className={cn("w-auto", className)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 7.5a6.5 6.5 0 0 1 0 9" />
      <path d="M8.5 4.5a11 11 0 0 1 0 15" />
      <path d="M13 1.5a15.5 15.5 0 0 1 0 21" />
    </svg>
  );
}
