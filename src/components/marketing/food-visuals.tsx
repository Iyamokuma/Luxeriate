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
    <figure className={cn("relative isolate overflow-hidden rounded-[1.75rem] bg-sand", className)}>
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

/** Homepage hero: market staples arranged around the savings card. */
export function HeroCollage({ packageName, year, monthlyKobo, readyMonth }: { packageName: string; year: number; monthlyKobo: number; readyMonth?: string }) {
  return (
    <div className="relative mx-auto aspect-[1/1.02] w-full max-w-[38rem] lg:mx-0 lg:aspect-auto lg:h-full lg:max-w-none">
      <div className="absolute inset-0 lg:inset-y-[7%] lg:left-[6%] lg:right-[-4%]">
        <Photo
          photo={FOOD.peppers}
          caption="Pepper"
          priority
          sizes="(min-width: 1024px) 18rem, 45vw"
          className="absolute left-0 top-[4%] h-[60%] w-[47%] animate-fade-up shadow-[0_40px_80px_-40px_rgb(60_30_10/0.55)]"
        />
        <Photo
          photo={FOOD.rice}
          caption="Rice"
          priority
          sizes="(min-width: 1024px) 18rem, 45vw"
          className="absolute right-0 top-0 h-[38%] w-[49%] animate-fade-up [animation-delay:90ms]"
        />
        <Photo
          photo={FOOD.tomatoes}
          caption="Tomatoes"
          captionTop
          sizes="(min-width: 1024px) 18rem, 45vw"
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

/** An endless, slow strip of the staples that go into every box. */
export function PantryStrip() {
  const set = (hidden?: boolean) => (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 gap-4 pr-4">
      {PANTRY.map((p, i) => (
        <li key={p.label} className="group relative h-64 w-48 shrink-0 overflow-hidden rounded-[1.75rem] sm:h-80 sm:w-60">
          <Image src={p.src} alt={hidden ? "" : p.alt} fill sizes="15rem" placeholder="blur" className="object-cover transition-transform duration-700 group-hover:scale-105" />
          <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/65 to-transparent" />
          <div className="absolute inset-x-4 bottom-4 flex items-end justify-between text-white">
            <span className="text-lg font-bold tracking-[-0.02em]">{p.label}</span>
            <span className="font-mono text-[0.625rem] text-white/70">{String(i + 1).padStart(2, "0")}</span>
          </div>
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

/** Who we are: the market, and the pot it ends up in. */
export function MarketBand() {
  return (
    <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
      <div className="group relative">
        <Photo photo={FOOD.marketIbadan} sizes="(min-width: 1024px) 46rem, 100vw" className="h-[20rem] sm:h-[30rem]" position="50% 88%" />
        <div className="pointer-events-none absolute inset-0 rounded-[1.75rem] bg-gradient-to-t from-black/60 via-black/0 to-black/0" />
        <div className="absolute bottom-6 left-6 right-6 text-white sm:bottom-8 sm:left-8">
          <p className="font-mono text-[0.625rem] uppercase tracking-[0.18em] text-white/70">Ibadan market</p>
          <p className="mt-2 max-w-md text-[1.375rem] font-bold leading-tight tracking-[-0.03em] sm:text-[1.75rem]">
            Bought in bulk, straight from the market.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
        <div className="group">
          <Photo photo={FOOD.egusi} caption="Stocked for every pot" sizes="(min-width: 1024px) 26rem, 50vw" className="h-44 sm:h-[14.5rem]" position="50% 40%" />
        </div>
        <div className="group">
          <Photo photo={FOOD.plantain} caption="Fresh, not forgotten" sizes="(min-width: 1024px) 26rem, 50vw" className="h-44 sm:h-[14.5rem]" />
        </div>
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
