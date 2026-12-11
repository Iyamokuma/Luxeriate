import { ARCS, BRAND, L_POLY, M_POLY, MARK_SQUARE, crescentPath, polyPath } from "@/lib/brand/logo-geometry";
import { Wordmark } from "@/components/ui/logo";
import { cn } from "@/lib/utils";

const ARCS_D = ARCS.map(crescentPath).join("");
const LM_D = polyPath(L_POLY) + polyPath(M_POLY);
const VIEW = `${MARK_SQUARE.x} ${MARK_SQUARE.y} ${MARK_SQUARE.size} ${MARK_SQUARE.size}`;

/** The Luxuriate mark at work: the gold arcs circle the LM while the letters breathe. */
export function LuxMarkSpinner({ className }: { className?: string }) {
  return (
    <svg viewBox={VIEW} className={cn("size-14", className)} aria-hidden>
      <circle cx={758.5} cy={381} r={300} fill="none" stroke={BRAND.gold} strokeOpacity={0.14} strokeWidth={14} />
      <path className="lux-orbit" style={{ fill: `var(--logo-arcs, ${BRAND.gold})` }} d={ARCS_D} />
      <path className="lux-breathe" fill={BRAND.green} d={LM_D} />
    </svg>
  );
}

/** The full loader: the moving mark, the lettering and what is happening. */
export function LuxLoader({ label = "One moment…", hint, className }: { label?: string; hint?: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex w-[min(20rem,calc(100vw-3rem))] flex-col items-center rounded-[1.75rem] bg-white/95 px-8 pb-7 pt-8 text-center shadow-float ring-1 ring-ink-900/[0.06]",
        className,
      )}
    >
      <LuxMarkSpinner className="size-16" />
      <Wordmark className="mt-4 h-2.5" />
      <p className="mt-4 text-[0.9375rem] font-semibold text-ink-900">{label}</p>
      {hint && <p className="mt-1 text-[0.8125rem] leading-snug text-ink-500">{hint}</p>}
      <span aria-hidden className="mt-5 flex gap-1.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className="lux-dot size-1.5 rounded-full bg-forest-600" style={{ animationDelay: `${i * 160}ms` }} />
        ))}
      </span>
    </div>
  );
}
