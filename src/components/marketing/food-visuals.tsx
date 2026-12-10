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

/** Homepage hero: Luxuriate's own photos arranged around the savings card. */
export function HeroCollage({ packageName, year, monthlyKobo, readyMonth }: { packageName: string; year: number; monthlyKobo: number; readyMonth?: string }) {
  return (
    <div className="relative mx-auto aspect-[1/1.02] w-full max-w-[38rem] lg:mx-0 lg:aspect-auto lg:h-full lg:max-w-none">
      <div className="absolute inset-0 lg:inset-y-[7%] lg:left-[6%] lg:right-[-4%]">
        <Photo
          photo={FOOD.luxDistribution}
          caption="Distribution day"
          priority
          position="50% 35%"
          sizes="(min-width: 1024px) 20rem, 50vw"
          className="absolute left-0 top-[4%] h-[60%] w-[47%] animate-fade-up shadow-[0_40px_80px_-40px_rgb(60_30_10/0.55)]"
        />
        <Photo
          photo={FOOD.luxBox}
          caption="The full box"
          priority
          position="50% 45%"
          sizes="(min-width: 1024px) 20rem, 50vw"
          className="absolute right-0 top-0 h-[38%] w-[49%] animate-fade-up [animation-delay:90ms]"
        />
        <Photo
          photo={FOOD.luxOilRows}
          caption="Palm oil"
          captionTop
          position="30% 78%"
          sizes="(min-width: 1024px) 20rem, 50vw"
          className="absolute right-[3%] top-[42%] h-[44%] w-[44%] animate-fade-up [animation-delay:180ms]"
        />
        {/* the card, as if just handed over */}
        <div className="absolute bottom-[4%] left-[-1%] w-[88%] max-w-[23rem] -rotate-[4deg] animate-rise [animation-delay:300ms] sm:bottom-[6%] sm:left-[2%] sm:w-[60%] sm:-rotate-[5deg]">
          <AccountCard packageName={packageName} year={year} holder="Adaeze Okafor" code={`LUX-${year}-000184`} readyMonth={readyMonth} compact className="sm:hidden" />
          <AccountCard packageName={packageName} year={year} holder="Adaeze Okafor" code={`LUX-${year}-000184`} readyMonth={readyMonth} className="hidden sm:block" />
        </div>

        <div className="absolute bottom-[1%] right-[2%] hidden animate-fade-up items-center sm:flex gap-2.5 rounded-2xl bg-white/95 py-2.5 pl-2.5 pr-4 shadow-[0_24px_48px_-24px_rgb(30_20_10/0.5)] ring-1 ring-ink-900/[0.06] backdrop-blur [animation-delay:420ms]">
          <span className="flex size-8 items-center justify-center rounded-xl bg-forest-700 text-cream">
            <Check className="size-4" strokeWidth={3} />
          </span>
          <span className="leading-tight">
            <span className="block text-[0.6875rem] text-ink-500">January saved</span>
            <span className="tnum block text-[0.9375rem] font-bold tracking-[-0.02em] text-ink-950">{naira(monthlyKobo)}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * An endless, slow strip of Luxuriate's own photos. The set repeats inside
 * each half so the loop never shows a gap on wide screens.
 */
export function PantryStrip() {
  const tiles = [...PANTRY, ...PANTRY];
  const set = (hidden?: boolean) => (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 gap-4 pr-4">
      {tiles.map((p, i) => (
        <li
          key={`${p.label}-${i}`}
          aria-hidden={hidden || i >= PANTRY.length || undefined}
          className="group relative size-60 shrink-0 overflow-hidden rounded-[1.75rem] sm:size-72"
          style={p.bg ? { backgroundColor: p.bg } : undefined}
        >
          <Image
            src={p.src}
            alt={hidden || i >= PANTRY.length ? "" : p.alt}
            fill
            sizes="18rem"
            placeholder="blur"
            className="object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <span className="absolute bottom-3 left-3 rounded-full bg-white/85 px-3 py-1 text-[0.75rem] font-semibold text-ink-900 shadow-[0_4px_14px_-6px_rgb(0_0_0/0.35)] backdrop-blur">
            {p.label}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_5%,black_95%,transparent)]">
      <div className="flex w-max animate-marquee hover:[animation-play-state:paused] motion-reduce:animate-none">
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
