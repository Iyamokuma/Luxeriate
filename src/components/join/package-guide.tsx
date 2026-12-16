"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Check, Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FOOD, type FoodPhoto } from "@/lib/food-photos";
import { formatMonth, naira } from "@/lib/format";
import { planLabel } from "@/lib/plan";
import { qtyLabel } from "@/lib/quantity";
import { contributionSchedule } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import type { PackageWithItems } from "@/types/db";

/**
 * "Show me how": a short animated walk through the package step. A hand slides
 * through the packages, taps two, sets how many, picks the months and
 * continues, on a small copy of the real screen with real names and prices.
 *
 * It plays by itself like a story: hold to pause, tap or swipe to move, skip
 * at any time. Someone who prefers reduced motion gets the same five pictures,
 * still, to step through. Nothing here touches the customer's own choice.
 */

const SEEN_KEY = "lux:package-guide";

/** Opens by itself the first time `when` is true on this device; `show` replays it. */
export function usePackageGuide(when: boolean) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!when) return;
    try {
      if (localStorage.getItem(SEEN_KEY)) return;
    } catch {
      return; // no storage: don't open on every visit, the button is there
    }
    // a moment to see the packages first
    const t = setTimeout(() => {
      try {
        localStorage.setItem(SEEN_KEY, "1");
      } catch {}
      setOpen(true);
    }, 500);
    return () => clearTimeout(t);
  }, [when]);
  return { open, setOpen, show: () => setOpen(true) };
}

type SceneKey = "compare" | "choose" | "quantity" | "months" | "continue";

const SCENES: Record<SceneKey, { length: number; title: string; body: string }> = {
  compare: { length: 5000, title: "Slide to see every package", body: "Swipe left or right, or use the arrows, to compare prices and what's inside." },
  choose: { length: 6000, title: "Tap the ones you like", body: "One package or several. They turn green when they're yours, and a second tap takes one off." },
  quantity: { length: 4800, title: "Choose how many of each", body: "One, three, ten. The food and the price multiply to match." },
  months: { length: 5400, title: "Pick your months", body: "Tap 5 to pay for five months, 3 for three, or go for the whole year." },
  continue: { length: 5000, title: "Check your total, then continue", body: "Nothing is charged here. You pay securely with Paystack on the last step." },
};

type State = { scene: number; ms: number; playing: boolean };
type Action = { type: "tick" | "step"; by: number } | { type: "replay" } | { type: "play"; on: boolean };
const TICK = 80;

export function PackageGuide({
  open,
  onOpenChange,
  packages,
  feeKobo,
  showQuantity,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packages: PackageWithItems[];
  feeKobo: number;
  showQuantity: boolean;
}) {
  if (!packages.length) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="sm"
        hideClose
        className="overflow-hidden border-forest-950 bg-cream p-0 [&>div:first-child]:hidden"
        onOpenAutoFocus={(e) => {
          // the guide itself, so no button looks chosen
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        {/* mounted with the dialog, so every opening starts from the beginning */}
        <Player packages={packages} feeKobo={feeKobo} showQuantity={showQuantity} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Player({ packages, feeKobo, showQuantity, onDone }: { packages: PackageWithItems[]; feeKobo: number; showQuantity: boolean; onDone: () => void }) {
  const keys = (["compare", "choose", "quantity", "months", "continue"] as const).filter((k) => k !== "quantity" || showQuantity);
  const [still] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [{ scene, ms, playing }, dispatch] = useReducer(
    (s: State, a: Action): State => {
      if (a.type === "play") return { ...s, playing: a.on };
      if (a.type === "replay") return { scene: 0, ms: 0, playing: true };
      if (a.type === "step") {
        const to = keys[s.scene + a.by];
        return to ? { scene: s.scene + a.by, ms: still ? SCENES[to].length : 0, playing: !still } : s;
      }
      const ms = s.ms + a.by;
      if (ms < SCENES[keys[s.scene]].length) return { ...s, ms };
      // the last scene stays on its finished picture
      return s.scene === keys.length - 1 ? { ...s, ms: SCENES[keys[s.scene]].length, playing: false } : { ...s, scene: s.scene + 1, ms: 0 };
    },
    { scene: 0, ms: still ? SCENES[keys[0]].length : 0, playing: !still },
  );

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => dispatch({ type: "tick", by: TICK }), TICK);
    return () => clearInterval(t);
  }, [playing]);

  // on the document, so the arrows work wherever the focus is in the dialog
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") dispatch({ type: "step", by: 1 });
      if (e.key === "ArrowLeft") dispatch({ type: "step", by: -1 });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const key = keys[scene];
  const { length, title, body } = SCENES[key];
  const last = scene === keys.length - 1;
  const ended = last && ms >= length;
  const step = (by: 1 | -1) => dispatch({ type: "step", by });

  // Like a story: hold to pause, swipe or tap a side to move
  const press = useRef<{ x: number; at: number; wasPlaying: boolean } | null>(null);
  const release = (x: number, width: number, left: number) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    const dx = x - p.x;
    const swiped = Math.abs(dx) > 40;
    const by = (swiped ? dx < 0 : x - left > width / 3) ? 1 : -1;
    if ((swiped || performance.now() - p.at < 250) && keys[scene + by]) return step(by);
    // a hold, or nowhere further to go: carry on
    if (p.wasPlaying) dispatch({ type: "play", on: true });
  };

  const demo = demoFrom(packages, feeKobo, showQuantity);

  return (
    <div>
      <div className="relative overflow-hidden bg-forest-900 text-cream">
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_42%,rgb(194_232_108/0.2),transparent_70%),radial-gradient(60%_50%_at_100%_100%,rgb(233_199_107/0.18),transparent)]" />

        {/* one bar per scene, filling as it plays */}
        <div className="relative flex gap-1.5 px-4 pt-4" aria-hidden>
          {keys.map((k, i) => (
            <span key={k} className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
              <span
                className={cn("block h-full origin-left rounded-full bg-leaf-300", i === scene && playing && "transition-transform duration-100 ease-linear")}
                style={{ transform: `scaleX(${i < scene ? 1 : i > scene ? 0 : Math.min(1, ms / length)})` }}
              />
            </span>
          ))}
        </div>
        <div className="relative flex items-center justify-between px-3 pt-2">
          {still ? (
            <span />
          ) : (
            <button
              type="button"
              onClick={() => dispatch(ended ? { type: "replay" } : { type: "play", on: !playing })}
              aria-label={ended ? "Watch again" : playing ? "Pause" : "Play"}
              className="flex size-10 items-center justify-center rounded-full text-cream/80 outline-none transition hover:bg-white/10 hover:text-cream focus-visible:ring-2 focus-visible:ring-leaf-300 [&_svg]:size-4"
            >
              {ended ? <RotateCcw /> : playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
            </button>
          )}
          <button
            type="button"
            onClick={onDone}
            className="h-10 rounded-full px-4 text-sm font-semibold text-cream/90 outline-none transition hover:bg-white/10 hover:text-cream focus-visible:ring-2 focus-visible:ring-leaf-300"
          >
            {ended ? "Close" : "Skip"}
          </button>
        </div>

        <div
          aria-hidden
          className="relative cursor-pointer touch-pan-y select-none pb-5 [@media(max-height:660px)]:pb-2"
          onPointerDown={(e) => {
            press.current = { x: e.clientX, at: performance.now(), wasPlaying: playing };
            if (playing) dispatch({ type: "play", on: false });
          }}
          onPointerUp={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            release(e.clientX, r.width, r.left);
          }}
          onPointerCancel={() => {
            if (press.current?.wasPlaying) dispatch({ type: "play", on: true });
            press.current = null;
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== "mouse" || !press.current) return;
            if (press.current.wasPlaying) dispatch({ type: "play", on: true });
            press.current = null;
          }}
        >
          {/* every position below is in this fixed 300 × 290 frame, so the hand always lands on target.
              Short screens shrink the whole frame, to keep the buttons in view. */}
          <div className="pointer-events-none relative mx-auto h-[290px] w-[300px] [@media(max-height:660px)]:[zoom:0.76]">
            {(key === "compare" || key === "choose") && <Cards ms={ms} choosing={key === "choose"} demo={demo} />}
            {key === "quantity" && <Quantity ms={ms} demo={demo} />}
            {key === "months" && <Months ms={ms} demo={demo} />}
            {key === "continue" && <Continue ms={ms} demo={demo} />}
          </div>
          {/* fetched at the start, so no scene opens on an empty picture */}
          <div hidden>
            <Image src={FOOD.luxBox.src} alt="" width={96} height={96} loading="eager" />
            {ARRIVING.map(({ photo }) => (
              <Image key={photo.label} src={photo.src} alt="" width={76} height={76} loading="eager" />
            ))}
          </div>
        </div>
      </div>

      <div className="px-5 pb-5 pt-5 [@media(max-height:660px)]:pb-4 [@media(max-height:660px)]:pt-3.5">
        <div key={key} className="min-h-[6.25rem] animate-fade-in" aria-live="polite">
          <p className="text-xs font-semibold text-forest-700">
            Step {scene + 1} of {keys.length}
          </p>
          <DialogTitle className="mt-1 font-sans text-[1.375rem] font-bold leading-tight tracking-[-0.03em] text-ink-950 max-[359px]:text-lg">{title}</DialogTitle>
          <DialogDescription className="mt-1.5 text-[0.9375rem] leading-snug text-ink-600">{body}</DialogDescription>
        </div>
        <div className="mt-4 flex gap-2.5">
          {scene > 0 && (
            <Button type="button" variant="secondary" size="lg" onClick={() => step(-1)} aria-label="Previous step" className="px-4">
              <ArrowLeft />
            </Button>
          )}
          <Button type="button" size="lg" className="min-w-0 flex-1 px-3" onClick={() => (last ? onDone() : step(1))}>
            {last ? "Choose packages" : "Next"} <ArrowRight />
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ── What the demonstration shows ───────────────────────────────────────── */

type Demo = ReturnType<typeof demoFrom>;

/** Real packages and prices. The hand takes three of the third and one of its neighbour, for three months. */
function demoFrom(packages: PackageWithItems[], feeKobo: number, showQuantity: boolean) {
  const shown = packages.slice(0, 5);
  const stop = Math.min(2, shown.length - 1);
  const pick = shown[stop];
  // the second package: the next one along, or the one before at the end of the row
  const second = shown.length < 2 ? null : stop + 1 < shown.length ? stop + 1 : stop - 1;
  const quantity = showQuantity ? 3 : 1;
  const unitKobo = Number(pick.monthly_amount_kobo);
  const extraKobo = second === null ? 0 : Number(shown[second].monthly_amount_kobo);
  const months = contributionSchedule(pick.start_month, Math.min(12, pick.duration_months), pick.due_day).map((m) => formatMonth(m.month, "short"));
  return {
    shown,
    stop,
    pick,
    second,
    feeKobo,
    unitKobo,
    extraKobo,
    quantity,
    monthlyKobo: unitKobo * quantity + extraKobo,
    months,
    firstMonths: Math.min(5, months.length),
    finalMonths: Math.min(3, months.length),
  };
}

/** The last of `steps` whose time has come. */
function at<T>(ms: number, steps: [number, T][]): T {
  let v = steps[0][1];
  for (const [t, next] of steps) if (ms >= t) v = next;
  return v;
}

/** A number that counts to each new value over half a second. */
function rolling(ms: number, steps: [number, number][]) {
  let v = steps[0][1];
  for (let i = 1; i < steps.length; i++) {
    const [t, to] = steps[i];
    if (ms < t) break;
    const k = Math.min(1, (ms - t) / 500);
    v = v + (to - v) * (1 - (1 - k) ** 3);
  }
  return Math.round(v / 10_000) * 10_000; // whole hundreds of naira, so it doesn't flicker
}

type HandPose = { x: number; y: number; down?: boolean; hidden?: boolean; slow?: boolean };

/** The customer's hand. `x`, `y` is where the fingertip is. */
function Hand({ pose }: { pose: HandPose }) {
  return (
    <span
      className={cn("absolute z-30 transition-[left,top,opacity] ease-[cubic-bezier(0.45,0,0.2,1)]", pose.slow ? "duration-700" : "duration-500")}
      style={{ left: pose.x, top: pose.y, opacity: pose.hidden ? 0 : 1 }}
    >
      {pose.down && <span className="absolute -left-5 -top-5 size-10 animate-[guide-ripple_0.6s_ease-out_both] rounded-full bg-leaf-300/70" />}
      <svg
        viewBox="0 0 52 60"
        className={cn("absolute -left-[19px] -top-[3px] w-[46px] origin-[40%_5%] drop-shadow-[0_8px_10px_rgb(0_0_0/0.35)] transition-transform duration-200", pose.down ? "scale-[0.86]" : "-rotate-6")}
      >
        {[
          { fill: "#011c0d", stroke: "#011c0d", strokeWidth: 3.5 },
          { fill: "#fffdf9", stroke: "none", strokeWidth: 0 },
        ].map((paint, i) => (
          <g key={i} {...paint} strokeLinejoin="round">
            <rect x="16.5" y="4" width="10" height="36" rx="5" />
            <rect x="25" y="20" width="9" height="22" rx="4.5" />
            <rect x="32.5" y="22.5" width="8.5" height="20" rx="4.25" />
            <rect x="39.5" y="26" width="8" height="18" rx="4" />
            <path d="M16.5 30 10.8 26.4c-2.6-1.7-6 .9-5 3.9L11.4 43C14 50 19.5 56 28 56h5.5C42 56 47.5 50 47.5 42V36h-31Z" />
          </g>
        ))}
        <path d="M26 31v7M33.6 33v6M40.6 35v5" stroke="#b2d6c0" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/** A quick burst where something good just happened. */
function Burst({ x, y }: { x: number; y: number }) {
  return (
    <span className="absolute z-20" style={{ left: x, top: y }}>
      {Array.from({ length: 12 }, (_, i) => (
        <span
          key={i}
          className={cn("absolute size-2 animate-[guide-burst_0.9s_ease-out_both] rounded-full", ["bg-leaf-300", "bg-honey-300", "bg-cream"][i % 3])}
          style={{ "--a": `${i * 30}deg`, "--d": `${i % 2 ? 92 : 66}px` } as React.CSSProperties}
        />
      ))}
    </span>
  );
}

/* ── Scenes ─────────────────────────────────────────────────────────────── */

const CARD = 172;
const GAP = 12;

/** Scenes 1 and 2: sliding through the packages, then tapping one, and another. */
function Cards({ ms, choosing, demo }: { ms: number; choosing: boolean; demo: Demo }) {
  const { shown, stop, second } = demo;
  const other = second ?? stop;
  const pos = choosing ? at(ms, [[0, stop], [2400, other]]) : at(ms, [[0, 0], [1000, Math.min(1, stop)], [2900, stop]]);
  const chosen = choosing ? at<number[]>(ms, second === null ? [[0, []], [1400, [stop]]] : [[0, []], [1400, [stop]], [4200, [stop, other]]]) : [];
  const [from, to] = other >= stop ? [226, 62] : [74, 238]; // which way the row slides for the second one
  const hand: HandPose = choosing
    ? at<HandPose>(
        ms,
        second === null
          ? [
              [0, { x: 250, y: 280, hidden: true }],
              [300, { x: 152, y: 232, slow: true }],
              [1250, { x: 152, y: 232, down: true }],
              [1650, { x: 152, y: 232 }],
              [2300, { x: 236, y: 262, hidden: true, slow: true }],
            ]
          : [
              [0, { x: 250, y: 280, hidden: true }],
              [300, { x: 152, y: 232, slow: true }],
              [1250, { x: 152, y: 232, down: true }],
              [1600, { x: from, y: 160 }],
              [2200, { x: from, y: 160, down: true }],
              [2400, { x: to, y: 168, down: true, slow: true }],
              [3200, { x: 152, y: 232, slow: true }],
              [4050, { x: 152, y: 232, down: true }],
              [4450, { x: 152, y: 232 }],
              [5000, { x: 236, y: 262, hidden: true, slow: true }],
            ],
      )
    : at<HandPose>(ms, [
        [0, { x: 250, y: 150, hidden: true }],
        [250, { x: 236, y: 150 }],
        [800, { x: 236, y: 150, down: true }],
        [1000, { x: 62, y: 158, down: true, slow: true }],
        [1800, { x: 62, y: 158 }],
        [2100, { x: 236, y: 150 }],
        [2700, { x: 236, y: 150, down: true }],
        [2900, { x: 62, y: 158, down: true, slow: true }],
        [3700, { x: 62, y: 158 }],
        [4000, { x: 90, y: 230, hidden: true }],
      ]);
  return (
    <>
      <div className="absolute inset-x-[-60px] top-0 h-[262px] overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_18%,black_82%,transparent)]">
        <div
          className="absolute left-[60px] top-5 flex transition-transform duration-700 ease-[cubic-bezier(0.3,0.1,0.2,1)]"
          style={{ gap: GAP, transform: `translateX(${150 - CARD / 2 - pos * (CARD + GAP)}px)` }}
        >
          {shown.map((p, i) => {
            const front = i === pos;
            const mine = chosen.includes(i);
            return (
              <div
                key={p.id}
                className={cn(
                  "relative flex h-[228px] shrink-0 flex-col rounded-[1.25rem] bg-white px-3.5 pb-3 pt-6 text-ink-900 transition-[transform,opacity,box-shadow] duration-500",
                  front ? "shadow-[0_20px_40px_-18px_rgb(0_0_0/0.6)]" : "scale-[0.9] opacity-55",
                  mine && "shadow-[0_0_0_3px_var(--color-leaf-300),0_20px_40px_-18px_rgb(0_0_0/0.6)]",
                )}
                style={{ width: CARD }}
              >
                <span
                  className={cn(
                    "absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border-2 border-forest-600 px-3 py-0.5 text-[0.8125rem] font-bold transition-colors duration-300",
                    mine ? "bg-forest-700 text-cream" : "bg-forest-50 text-forest-800",
                  )}
                >
                  {p.name}
                </span>
                <p className="text-center">
                  <span className="tnum text-[1.375rem] font-extrabold tracking-[-0.04em]">{naira(p.monthly_amount_kobo)}</span>
                  <span className="text-[0.6875rem] text-ink-500">/month</span>
                </p>
                <ul className="mt-2.5 space-y-1.5 border-t border-line pt-2.5">
                  {p.package_items.slice(0, 4).map((it) => (
                    <li key={it.id} className="flex items-center gap-1.5 text-[0.6875rem] leading-tight text-ink-700">
                      <Check className="size-3 shrink-0 text-forest-600" strokeWidth={3.5} />
                      <span className="truncate">
                        <b className="font-semibold text-ink-900">{qtyLabel(it.quantity, it.unit)}</b> {it.name}
                      </span>
                    </li>
                  ))}
                </ul>
                <span
                  className={cn(
                    "mt-auto flex h-9 items-center justify-center gap-1.5 rounded-xl text-[0.8125rem] font-semibold transition-colors duration-200",
                    mine ? "bg-forest-700 text-cream" : "border border-line-strong bg-white text-ink-900",
                  )}
                >
                  {mine ? (
                    <>
                      <Check className="size-3.5 animate-scale-in" strokeWidth={3.5} /> Added
                    </>
                  ) : (
                    <>
                      <Plus className="size-3.5" strokeWidth={3} /> Add
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-1 flex justify-center gap-1.5">
        {shown.map((p, i) => (
          <span key={p.id} className={cn("h-1.5 rounded-full transition-all duration-500", i === pos ? "w-5 bg-leaf-300" : chosen.includes(i) ? "w-1.5 bg-leaf-300" : "w-1.5 bg-white/30")} />
        ))}
      </div>
      {chosen.length > 0 && <Burst key={chosen.length} x={146} y={228} />}
      <Hand pose={hand} />
    </>
  );
}

/** Scene 3: each tap on + drops in another box and raises the price. */
function Quantity({ ms, demo }: { ms: number; demo: Demo }) {
  const n = at(ms, [[0, 1], [1500, 2], [2600, 3]]);
  const spots = [
    [[102, 22]],
    [[50, 22], [154, 22]],
    [[18, 34], [186, 34], [102, 12]],
  ][n - 1];
  const tap = { x: 213, y: 178 };
  const hand = at<HandPose>(ms, [
    [0, { x: 260, y: 270, hidden: true }],
    [300, { ...tap, slow: true }],
    [1350, { ...tap, down: true }],
    [1750, tap],
    [2450, { ...tap, down: true }],
    [2850, tap],
    [3500, { x: 260, y: 250, hidden: true, slow: true }],
  ]);
  return (
    <>
      {spots.map(([x, y], i) => (
        <span
          key={i}
          className="absolute size-24 transition-[left,top] duration-500 ease-[cubic-bezier(0.34,1.4,0.5,1)]"
          style={{ left: x, top: y, zIndex: i === 2 ? 10 : 1 }}
        >
          <span className="block size-full animate-[guide-drop_0.55s_cubic-bezier(0.34,1.5,0.5,1)_both] overflow-hidden rounded-[1.25rem] border-[3px] border-cream shadow-[0_16px_30px_-12px_rgb(0_0_0/0.6)]" style={{ backgroundColor: FOOD.luxBox.bg }}>
            <Image src={FOOD.luxBox.src} alt="" width={96} height={96} loading="eager" className="size-full object-cover" />
          </span>
        </span>
      ))}
      <div className="absolute left-1/2 top-[154px] flex h-12 w-[174px] -translate-x-1/2 items-center justify-between rounded-full bg-white px-1.5 text-ink-950 shadow-[0_16px_30px_-16px_rgb(0_0_0/0.6)]">
        <span className={cn("flex size-9 items-center justify-center rounded-full transition-colors", n > 1 ? "text-ink-900" : "text-ink-300")}>
          <Minus className="size-4" />
        </span>
        <span key={n} className="tnum animate-scale-in text-xl font-bold">
          {n}
        </span>
        <span className="flex size-9 items-center justify-center rounded-full bg-forest-700 text-cream">
          <Plus className="size-4" strokeWidth={3} />
        </span>
      </div>
      <div className="absolute inset-x-0 top-[222px] text-center">
        <p className="tnum text-[1.75rem] font-extrabold leading-none tracking-[-0.04em]">
          {naira(rolling(ms, [[0, demo.unitKobo], [1500, demo.unitKobo * 2], [2600, demo.unitKobo * 3]]))}
          <span className="text-sm font-medium tracking-normal text-cream/70"> a month</span>
        </p>
        <p className="mt-2 text-[0.8125rem] font-medium text-leaf-200">{planLabel(demo.pick.name, n)}</p>
      </div>
      <Hand pose={hand} />
    </>
  );
}

/** Scene 4: tapping a month fills everything up to it. */
function Months({ ms, demo }: { ms: number; demo: Demo }) {
  const { months, firstMonths, finalMonths, feeKobo, monthlyKobo } = demo;
  const n = at(ms, [[0, 1], [1500, firstMonths], [3400, finalMonths]]);
  const tile = (k: number) => ({ x: 11 + ((k - 1) % 6) * 47 + 23, y: 14 + Math.floor((k - 1) / 6) * 56 + 30 });
  const total = (m: number) => feeKobo + monthlyKobo * m;
  const hand = at<HandPose>(ms, [
    [0, { x: 250, y: 260, hidden: true }],
    [300, { ...tile(firstMonths), slow: true }],
    [1350, { ...tile(firstMonths), down: true }],
    [1800, tile(firstMonths)],
    [2500, { ...tile(finalMonths), slow: true }],
    [3250, { ...tile(finalMonths), down: true }],
    [3700, tile(finalMonths)],
    [4300, { x: 220, y: 270, hidden: true, slow: true }],
  ]);
  return (
    <>
      <div className="absolute left-[11px] top-[14px] grid grid-cols-6 gap-[5px]">
        {months.map((m, i) => {
          const k = i + 1;
          return (
            <span
              key={m}
              className={cn(
                "flex h-[51px] w-[42px] flex-col items-center justify-center rounded-xl leading-none transition-[background-color,color,transform] duration-300",
                k === n ? "scale-105 bg-leaf-300 text-forest-950" : k < n ? "bg-forest-600 text-cream" : "bg-white/10 text-cream/80",
              )}
              style={{ transitionDelay: k <= n ? `${k * 45}ms` : "0ms" }}
            >
              <span className="tnum text-[1.0625rem] font-bold">{k}</span>
              <span className="mt-1 text-[0.625rem] font-medium opacity-80">{m.split(" ")[0]}</span>
            </span>
          );
        })}
      </div>
      <div className="absolute inset-x-[11px] top-[160px] rounded-2xl bg-white px-4 py-4 text-ink-950 shadow-[0_20px_40px_-20px_rgb(0_0_0/0.6)]">
        <div className="flex items-center justify-between gap-3">
          <p key={n} className="animate-fade-in text-[1.0625rem] font-bold">
            {n} month{n === 1 ? "" : "s"}
          </p>
          <p className="text-[0.8125rem] text-ink-500">
            {n > 1 ? `${months[0].split(" ")[0]} to ${months[n - 1]}` : months[0]}
          </p>
        </div>
        <p className="tnum mt-1.5 text-[1.75rem] font-extrabold leading-none tracking-[-0.04em]">
          {naira(rolling(ms, [[0, total(1)], [1500, total(firstMonths)], [3400, total(finalMonths)]]))}
          <span className="text-[0.8125rem] font-medium tracking-normal text-ink-500"> today</span>
        </p>
      </div>
      <Hand pose={hand} />
    </>
  );
}

/** The food that lands around the order at the end. */
const ARRIVING: { photo: FoodPhoto; x: number; y: number; r: number }[] = [
  { photo: FOOD.luxYams, x: -20, y: -1, r: -10 },
  { photo: FOOD.luxRiceProvisions, x: 242, y: 1, r: 10 },
  { photo: FOOD.luxPalmOil, x: -22, y: 206, r: 9 },
  { photo: FOOD.luxProvisions, x: 246, y: 204, r: -9 },
];

/** Scene 5: the order adds up, Continue, and the food arrives. */
function Continue({ ms, demo }: { ms: number; demo: Demo }) {
  const { shown, pick, second, quantity, finalMonths, feeKobo, unitKobo, extraKobo, monthlyKobo } = demo;
  const covering = `${finalMonths} month${finalMonths === 1 ? "" : "s"}`;
  const lines = [
    ...(feeKobo > 0 ? [{ label: "Registration", value: feeKobo }] : []),
    { label: `${planLabel(pick.name, quantity)} · ${covering}`, value: unitKobo * quantity * finalMonths },
    ...(second === null ? [] : [{ label: `${shown[second].name} · ${covering}`, value: extraKobo * finalMonths }]),
  ];
  // the card grows by a line for each package; its button moves with it
  const extraLines = lines.length - 2;
  const done = ms >= 2900;
  const button = { x: 152, y: 210 + extraLines * 13 };
  const hand = at<HandPose>(ms, [
    [0, { x: 270, y: 280, hidden: true }],
    [1500, { ...button, slow: true }],
    [2750, { ...button, down: true }],
    [3150, button],
    [3600, { x: 250, y: 280, hidden: true, slow: true }],
  ]);
  return (
    <>
      {done &&
        ARRIVING.map(({ photo, x, y, r }, i) => (
          <span key={photo.label} className="absolute z-10 size-[76px]" style={{ left: x, top: y, rotate: `${r}deg` }}>
            <span
              className="block size-full animate-[guide-drop_0.6s_cubic-bezier(0.34,1.5,0.5,1)_both] overflow-hidden rounded-2xl border-[3px] border-cream shadow-[0_16px_30px_-12px_rgb(0_0_0/0.6)]"
              style={{ backgroundColor: photo.bg, animationDelay: `${i * 110}ms` }}
            >
              <Image src={photo.src} alt="" width={76} height={76} loading="eager" className="size-full object-cover" style={{ objectPosition: photo.position }} />
            </span>
          </span>
        ))}
      {/* steps back around its button once tapped, to make room for the food */}
      <div
        className={cn(
          "absolute inset-x-[22px] rounded-[1.25rem] bg-white px-4 pb-4 pt-4 text-ink-950 shadow-[0_24px_48px_-20px_rgb(0_0_0/0.7)] transition-transform duration-500 ease-[cubic-bezier(0.34,1.4,0.5,1)]",
          done && "scale-[0.84]",
        )}
        style={{ top: 34 - extraLines * 13, transformOrigin: `130px ${176 + extraLines * 26}px` }}
      >
        <p className="text-[0.8125rem] font-bold">Your order</p>
        <div className="mt-2 space-y-2" style={{ height: lines.length * 26 }}>
          {lines.map((l, i) => (
            <p
              key={l.label}
              className={cn("flex justify-between gap-3 text-[0.8125rem] transition-[opacity,transform] duration-500", ms >= 300 + i * 350 ? "opacity-100" : "translate-y-2 opacity-0")}
            >
              <span className="truncate text-ink-500">{l.label}</span>
              <span className="tnum font-semibold">{naira(l.value)}</span>
            </p>
          ))}
        </div>
        <div className="mt-2 flex items-baseline justify-between border-t border-line pt-2.5">
          <span className="text-[0.8125rem] font-semibold">Pay today</span>
          <span className="tnum text-[1.375rem] font-extrabold tracking-[-0.04em]">{naira(rolling(ms, [[0, 0], [1200, feeKobo + monthlyKobo * finalMonths]]))}</span>
        </div>
        <span className={cn("mt-3 flex h-11 items-center justify-center gap-2 rounded-xl text-[0.9375rem] font-semibold text-cream transition-colors", done ? "bg-forest-500" : "bg-forest-700")}>
          {done ? (
            <>
              <Check className="size-4 animate-scale-in" strokeWidth={3.5} /> All set
            </>
          ) : (
            <>
              Continue <ArrowRight className="size-4" />
            </>
          )}
        </span>
      </div>
      {done && <Burst x={146} y={206 + extraLines * 13} />}
      <Hand pose={hand} />
    </>
  );
}
