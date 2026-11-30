import { LogoMark } from "@/components/ui/logo";
import { naira } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The customer's savings account, drawn as a bank card. During sign-up it
 * fills in as they type; after the first payment it carries their number.
 */
export function AccountCard({
  packageName,
  year,
  holder,
  code,
  monthlyKobo,
  collectAt,
  sheen,
  compact,
  className,
}: {
  packageName: string;
  year: number;
  holder?: string;
  code?: string | null;
  monthlyKobo: number;
  collectAt?: string | null;
  /** Change this to run the light sweep across the card. */
  sheen?: number | string;
  /** Tighter type for narrow spots such as dialogs. */
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative isolate aspect-[1.586/1] w-full overflow-hidden rounded-[1.375rem] bg-night text-cream shadow-[0_30px_60px_-30px_rgb(8_24_16/0.7),0_10px_24px_-12px_rgb(8_24_16/0.5)]",
        compact ? "p-4" : "p-5 sm:p-6",
        className,
      )}
    >
      {/* light and line work */}
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 -z-10 size-64 rounded-full bg-leaf-300/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-28 -left-16 -z-10 size-64 rounded-full bg-forest-500/35 blur-3xl" />
      <svg aria-hidden viewBox="0 0 200 200" className="pointer-events-none absolute -right-14 top-1/2 -z-10 h-[150%] -translate-y-1/2 text-white/[0.06]">
        {[30, 48, 66, 84, 100].map((r) => (
          <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="currentColor" strokeWidth="1" />
        ))}
      </svg>
      {sheen !== undefined && (
        <span
          key={sheen}
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-1/3 animate-sheen bg-gradient-to-r from-transparent via-white/15 to-transparent"
        />
      )}

      <div className="flex h-full flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <LogoMark tone="light" className={compact ? "h-6" : "h-8"} />
          <div className="min-w-0 text-right">
            <p className="text-[0.625rem] font-medium uppercase tracking-[0.18em] text-ink-400">Savings account</p>
            <p className="truncate text-sm font-semibold">
              {packageName} · {year}
            </p>
          </div>
        </div>

        <div>
          <Chip className={compact ? "h-5" : "h-7"} />
          <p className={cn("font-mono tracking-[0.14em]", compact ? "mt-2 text-[0.9375rem]" : "mt-3 text-[1.0625rem] sm:text-lg")} aria-label={code ? `Account number ${code}` : "Account number issued on payment"}>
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
            <p className="text-[0.5625rem] font-medium uppercase tracking-[0.18em] text-ink-400">Account holder</p>
            <p className={cn("mt-0.5 truncate text-sm font-semibold uppercase tracking-[0.1em]", !holder && "text-ink-500")}>
              {holder || "Your name here"}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[0.5625rem] font-medium uppercase tracking-[0.18em] text-ink-400">{collectAt ? "Collect at" : "Monthly"}</p>
            <p className="tnum mt-0.5 max-w-[9rem] truncate text-sm font-semibold">{collectAt ?? naira(monthlyKobo)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Chip({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 40 30" className={cn("w-auto", className)}>
      <rect x="0.5" y="0.5" width="39" height="29" rx="6" fill="#a6d645" />
      <rect x="0.5" y="0.5" width="39" height="14" rx="6" fill="#ffffff" fillOpacity="0.28" />
      <path d="M0 10h12M0 20h12M28 10h12M28 20h12M12 0v30M28 0v30M12 15h16" stroke="#0c1a14" strokeOpacity="0.28" strokeWidth="1" fill="none" />
    </svg>
  );
}
