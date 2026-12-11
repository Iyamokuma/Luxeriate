import Image from "next/image";
import { Check } from "lucide-react";
import { AccountCard } from "@/components/onboarding/account-card";
import { FOOD, PANTRY, type FoodPhoto } from "@/lib/food-photos";
import { naira } from "@/lib/format";
import { cn } from "@/lib/utils";

/** A rounded photo with an optional caption chip in the corner. */
export function Photo({
  photo,
  className,
  sizes,
  caption,
  priority,
  position,
  captionTop,
}: {
  photo: FoodPhoto;
  className?: string;
  sizes: string;
  caption?: string;
  priority?: boolean;
  position?: string;
  captionTop?: boolean;
}) {
  return (
    <figure className={cn("relative isolate overflow-hidden rounded-[1.75rem] bg-sand", className)} style={photo.bg ? { backgroundColor: photo.bg } : undefined}>
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes={sizes}
        priority={priority}
        placeholder="blur"
        className="-z-10 object-cover transition-transform duration-[1.2s] ease-[var(--ease-out-soft)] group-hover:scale-[1.04]"
        style={position ? { objectPosition: position } : undefined}
      />
      {caption && (
        <figcaption className={cn("absolute left-3 rounded-full", captionTop ? "left-auto right-3 top-3 hidden sm:block" : "bottom-3", "bg-white/85 px-3 py-1 text-[0.75rem] font-semibold text-ink-900 shadow-[0_4px_14px_-6px_rgb(0_0_0/0.35)] backdrop-blur")}>
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

/**
 * Homepage hero: three of Luxuriate's real photos in a bento, with the savings
 * card in its own cell and a year tracker beside it. Nothing overlaps, so no
 * photo or card is ever covered, on a phone or a desktop.
 */
export function HeroCollage({
  packageName,
  year,
  monthlyKobo,
  readyMonth,
  months,
  firstMonth,
}: {
  packageName: string;
  year: number;
  monthlyKobo: number;
  readyMonth?: string;
  /** Short names of the contribution months, e.g. ["Jan", …, "Dec"]. */
  months: string[];
  /** The first month in full, e.g. "January". */
  firstMonth: string;
}) {
  return (
    <div className="mx-auto w-full max-w-[38rem] lg:mx-0 lg:flex lg:h-full lg:max-w-none lg:items-center lg:py-12 lg:pl-[6%] lg:pr-0">
      <div className="grid w-full grid-cols-[1.08fr_1fr] grid-rows-[8.75rem_8.75rem_auto_auto] gap-3 sm:grid-rows-[11.5rem_11.5rem_auto] sm:gap-4 lg:grid-rows-[12.25rem_12.25rem_auto]">
        <Photo
          photo={FOOD.luxDistribution}
          caption="Distribution day"
          priority
          position="50% 36%"
          sizes="(min-width: 1024px) 20rem, 50vw"
          className="row-span-2 animate-fade-up shadow-[0_40px_80px_-40px_rgb(60_30_10/0.55)]"
        />
        <Photo
          photo={FOOD.luxRiceProvisions}
          caption="Rice & provisions"
          priority
          position="50% 42%"
          sizes="(min-width: 1024px) 18rem, 45vw"
          className="animate-fade-up [animation-delay:90ms]"
        />
        <Photo
          photo={FOOD.luxOilRows}
          caption="Palm oil"
          position="30% 72%"
          sizes="(min-width: 1024px) 18rem, 45vw"
          className="animate-fade-up [animation-delay:180ms]"
        />

        {/* the card, in a cell of its own */}
        <div className="col-span-2 animate-rise [animation-delay:300ms] sm:col-span-1">
          <div className="transition-transform duration-500 ease-[var(--ease-out-soft)] hover:-translate-y-1 hover:-rotate-[1.5deg] [&_.animate-sheen]:[animation-delay:900ms]">
            <AccountCard packageName={packageName} year={year} holder="Adaeze Okafor" code={`LUX-${year}-000184`} readyMonth={readyMonth} sheen={0} compact className="lg:hidden" />
            <AccountCard packageName={packageName} year={year} holder="Adaeze Okafor" code={`LUX-${year}-000184`} readyMonth={readyMonth} sheen={0} className="hidden lg:block" />
          </div>
        </div>
        <SavingsTracker monthlyKobo={monthlyKobo} months={months} firstMonth={firstMonth} className="col-span-2 animate-fade-up [animation-delay:420ms] sm:col-span-1" />
      </div>
    </div>
  );
}

/** The year at a glance: the first month paid, the rest still to come. */
function SavingsTracker({ monthlyKobo, months, firstMonth, className }: { monthlyKobo: number; months: string[]; firstMonth: string; className?: string }) {
  const total = months.length;
  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-4 rounded-[1.75rem] bg-white p-4 shadow-[0_24px_48px_-28px_rgb(30_20_10/0.45)] ring-1 ring-ink-900/[0.06] sm:p-5",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.16em] text-ink-400">{firstMonth} saved</p>
          <p className="tnum mt-1 text-[1.375rem] font-bold leading-none tracking-[-0.03em] text-ink-950 sm:text-[1.625rem]">{naira(monthlyKobo)}</p>
          <p className="mt-2 text-[0.75rem] leading-snug text-ink-500">Paid with Paystack · receipt emailed</p>
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest-700 text-cream">
          <Check className="size-4" strokeWidth={3} />
        </span>
      </div>
      <div>
        <ol aria-label={`1 of ${total} monthly payments made`} className="grid gap-1" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
          {months.map((m, i) => (
            <li
              key={`${m}-${i}`}
              title={m}
              className={cn(
                "h-2 rounded-full",
                i === 0 ? "bg-forest-600" : i === 1 ? "animate-pulse bg-honey-300 motion-reduce:animate-none" : "bg-ink-900/[0.08]",
              )}
            />
          ))}
        </ol>
        <p className="mt-2 flex justify-between gap-2 text-[0.6875rem] text-ink-500">
          <span>1 of {total} paid</span>
          <span>Box ready {months[total - 1]}</span>
        </p>
      </div>
    </div>
  );
}

/**
 * An endless, slow strip of photos. Each half must be wider than the widest
 * screen (2560px, about nine frames) for the loop to show no gap, so a short
 * list is repeated inside each half.
 */
export function PantryStrip() {
  const tiles = PANTRY.length >= 9 ? PANTRY : [...PANTRY, ...PANTRY];
  const set = (hidden?: boolean) => (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 gap-4 pr-4">
      {tiles.map((p, i) => {
        const repeat = hidden || i >= PANTRY.length;
        return (
          <li
            key={`${p.label}-${i}`}
            aria-hidden={(!hidden && repeat) || undefined}
            className="group relative size-60 shrink-0 overflow-hidden rounded-[1.75rem] sm:size-72"
            style={p.bg ? { backgroundColor: p.bg } : undefined}
          >
            <Image
              src={p.src}
              alt={repeat ? "" : p.alt}
              fill
              sizes="18rem"
              placeholder="blur"
              className="object-cover transition-transform duration-700 group-hover:scale-105"
              style={p.position ? { objectPosition: p.position } : undefined}
            />
            <span className="absolute bottom-3 left-3 rounded-full bg-white/85 px-3 py-1 text-[0.75rem] font-semibold text-ink-900 shadow-[0_4px_14px_-6px_rgb(0_0_0/0.35)] backdrop-blur">
              {p.label}
            </span>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_5%,black_95%,transparent)]">
      {/* the same steady pace whatever the number of frames */}
      <div
        className="flex w-max animate-marquee hover:[animation-play-state:paused] motion-reduce:animate-none"
        style={{ animationDuration: `${tiles.length * 8.75}s` }}
      >
        {set()}
        {set(true)}
      </div>
    </div>
  );
}

/** Who we are: what a Luxuriate package looks like, in the business's own photos. */
export function MarketBand() {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
      <div className="group col-span-2 lg:col-span-1">
        <Photo photo={FOOD.luxBox} caption="Packed for you" sizes="(min-width: 1024px) 26rem, 100vw" className="aspect-square" />
      </div>
      <div className="group">
        <Photo photo={FOOD.luxYams} caption="Yam" sizes="(min-width: 1024px) 26rem, 50vw" className="aspect-square" />
      </div>
      <div className="group">
        <Photo photo={FOOD.luxPalmOil} caption="Palm oil" sizes="(min-width: 1024px) 26rem, 50vw" className="aspect-square" />
      </div>
    </div>
  );
}

/** About page: three tall frames from market to plate. */
export function PhotoTrio() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      <div className="group">
        <Photo photo={FOOD.marketStall} caption="The market" sizes="(min-width: 640px) 33vw, 50vw" className="h-64 sm:h-[26rem]" />
      </div>
      <div className="group sm:translate-y-10">
        <Photo photo={FOOD.tubers} caption="The staples" sizes="(min-width: 640px) 33vw, 50vw" className="h-64 sm:h-[26rem]" />
      </div>
      <div className="group col-span-2 sm:col-span-1">
        <Photo photo={FOOD.riceStew} caption="Your table" sizes="(min-width: 640px) 33vw, 100vw" className="h-64 sm:h-[26rem]" position="50% 60%" />
      </div>
    </div>
  );
}
