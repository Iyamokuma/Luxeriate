"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleCheck,
  CircleX,
  CornerDownLeft,
  Gift,
  Lock,
  Mail,
  MapPin,
  Sparkles,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { PasswordInput } from "@/app/(auth)/auth-form";
import { MonthsPicker } from "@/components/ui/months-picker";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { AccountCard } from "@/components/onboarding/account-card";
import { useCheckout } from "@/components/payments/checkout";
import { STATES, lgasFor } from "@/lib/data/nigeria";
import { contributionPeriod, firstName, formatMonth, monthsCovered, naira, placeText, plural } from "@/lib/format";
import { buildSchedule, prettyPhone, samePhone, suggestEmail } from "@/lib/onboarding";
import { basketLines, basketMonthly, basketTotal, cardName, lineMonthly, lineName, listNames, longestLine, shortNames, type BasketItem } from "@/lib/basket";
import { decemberRule, dueDayText, hasDecemberWithNovember, monthsDueBy, novemberDueDay } from "@/lib/schedule";
import { accountSchema, detailsSchema, fieldErrors } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { CollectionPoint, PackageWithItems } from "@/types/db";
import { PackageGuide, usePackageGuide } from "@/components/join/package-guide";
import { PackagePicker, PackageQuestion, PackageQuestionDialog } from "@/components/join/package-picker";
import { checkReferral, registerAndPay, registerMember } from "./actions";

type Values = {
  full_name: string;
  email: string;
  phone: string;
  whatsapp: string;
  address: string;
  state: string;
  lga: string;
  collection_point_id: string;
  delivery_state: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  referral_code: string;
};

type Account =
  | (Omit<Values, "collection_point_id" | "delivery_state" | "referral_code"> & {
      preferred_collection_point_id?: string | null;
      preferred_delivery_state?: string | null;
    })
  | null;

const CHAPTERS = [
  { label: "You", fields: ["path", "full_name", "email", "phone", "whatsapp"], minutes: 1 },
  { label: "Home", fields: ["address", "state", "lga", "collection_point_id", "delivery_state"], minutes: 1 },
  { label: "Your circle", fields: ["emergency_contact_name", "emergency_contact_phone", "referral_code"], minutes: 0.5 },
  { label: "Package", fields: ["package"], minutes: 0.5 },
  { label: "Secure & pay", fields: ["password", "confirm_password", "accept_terms"], minutes: 0.25 },
] as const;

const chapterOf = (field: string) => {
  const i = CHAPTERS.findIndex((c) => (c.fields as readonly string[]).includes(field));
  return i === -1 ? null : i;
};

type WizardProps = {
  /** the packages open for sign-up */
  packages: PackageWithItems[];
  /** pre-selected when arriving from a package's page */
  initialPackageId?: string | null;
  /** "register": arrived from a "register only" link, so that choice starts selected */
  start?: "register";
  /** offer "register only" (needs the database to support it, and someone not yet registered) */
  allowRegisterOnly: boolean;
  points: CollectionPoint[];
  account: Account;
  /** what registration costs this customer today: 0 once they've registered */
  registrationFeeKobo: number;
  cycleYear: number;
  /** today in Lagos (YYYY-MM-DD), from the server so both sides agree */
  today: string;
  /** the most of one package a plan can hold (1 hides the picker) */
  maxQuantity?: number;
  /** plans they already have, by package id: ["5 × Student"] */
  owned?: Record<string, string[]>;
};

/**
 * The wizard, started afresh for each package. Next keeps a page's state when
 * the customer moves away (so a half-filled form survives), which would also
 * bring back the last order, ready to pay again, when they return from the
 * dashboard to add another package.
 */
export function JoinWizard(props: WizardProps) {
  const submitted = useRef(false);
  const [order, setOrder] = useState(0);
  // runs on arrival, and again each time the page is shown after being hidden
  useLayoutEffect(() => {
    if (!submitted.current) return;
    submitted.current = false;
    setOrder((n) => n + 1);
  }, []);
  return (
    <Wizard
      // later orders also follow the account, which may have been created by the first
      key={order === 0 ? "first" : `${order}:${props.account?.email ?? ""}`}
      {...props}
      onSubmitted={() => {
        submitted.current = true;
      }}
    />
  );
}

/**
 * "Join us": opening an account. Registration is always part of it; a package
 * is an add-on chosen on the fourth step. With packages, the registration fee
 * and the first month(s) are paid together. With "register only", just the fee;
 * packages are chosen later from the dashboard. Someone already registered pays
 * no fee and only picks packages, which can be ones they already have.
 *
 * They can take several different packages, and several of each. One payment
 * covers the first month of everything, any number of months, or the whole year.
 */
function Wizard({
  packages,
  initialPackageId,
  start,
  allowRegisterOnly,
  points,
  account,
  registrationFeeKobo,
  cycleYear,
  today,
  maxQuantity = 1,
  owned = {},
  onSubmitted,
}: WizardProps & {
  /** the order is in and checkout is opening */
  onSubmitted: () => void;
}) {
  const draftKey = "lux:join";
  const fee = registrationFeeKobo;
  const registered = fee === 0;
  const noPackages = packages.length === 0;
  const initialPkg = packages.find((p) => p.id === initialPackageId) ?? null;
  // the packages they are joining, in the order they picked them
  const [items, setItems] = useState<BasketItem[]>(initialPkg ? [{ packageId: initialPkg.id, quantity: 1 }] : []);
  // The first thing they choose: register only ("no", the package comes
  // later), or register with a package ("yes"). Offered only when a package is
  // optional (someone not yet registered, on a database that supports it).
  // Still open by the package step (an older saved form), it is asked there.
  const [answer, setAnswer] = useState<"yes" | "no" | null>(
    noPackages && allowRegisterOnly ? "no" : initialPkg || !allowRegisterOnly ? "yes" : start === "register" ? "no" : null,
  );
  const choosePath = allowRegisterOnly && !noPackages;
  // registering only skips the package step
  const shown = CHAPTERS.map((_, i) => i).filter((i) => i !== 3 || answer !== "no");
  const [askDismissed, setAskDismissed] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const lines = basketLines(items, packages);
  // the package that runs longest: the calendar and the months are shown by it
  const main = longestLine(lines)?.pkg ?? null;
  const length = main?.duration_months ?? 0;
  const names = lines.map(lineName);
  const planName = shortNames(names);
  const monthlyKobo = basketMonthly(lines);
  const returnKobo = lines.reduce((t, l) => t + Number(l.pkg.savings_return_kobo) * l.quantity, 0);
  const smallestMonthly = packages.reduce((m, p) => Math.min(m, Number(p.monthly_amount_kobo)), Number.POSITIVE_INFINITY);
  // Joining after the cycle started: the months already due can be paid now.
  // (in November that includes December, which is paid with it)
  const dueNowMonths = main ? monthsDueBy(main.start_month, length, main.due_day, today) : 0;
  const decemberWithNovember = main ? hasDecemberWithNovember(main.start_month, length) : false;
  const chapterLabels = CHAPTERS.map((c, i) => (i === 3 ? (registered ? "Packages" : "Add a package") : c.label));
  const [values, setValues] = useState<Values>(() => ({
    full_name: account?.full_name ?? "",
    email: account?.email ?? "",
    phone: prettyPhone(account?.phone ?? ""),
    whatsapp: prettyPhone(account?.whatsapp ?? ""),
    address: account?.address ?? "",
    state: account?.state ?? "",
    lga: account?.lga ?? "",
    collection_point_id:
      points.length === 1
        ? points[0].id
        : points.some((p) => p.id === account?.preferred_collection_point_id)
          ? account!.preferred_collection_point_id!
          : "",
    delivery_state: account?.preferred_delivery_state ?? "",
    emergency_contact_name: account?.emergency_contact_name ?? "",
    emergency_contact_phone: prettyPhone(account?.emergency_contact_phone ?? ""),
    referral_code: "",
  }));
  // A returning customer starts at the first chapter that still needs something.
  const [step, setStep] = useState(() => {
    if (!account) return 0;
    for (let s = 0; s < 3; s++) if (!stepErrors(s, values, false).ok) return s;
    return 3;
  });
  const [reached, setReached] = useState(step);
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  // the animated walk-through, by itself the first time the packages are shown
  const guide = usePackageGuide(step === 3 && answer === "yes" && !noPackages);
  const [sameWhatsapp, setSameWhatsapp] = useState(!account?.whatsapp || account.whatsapp === account.phone);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [emailHint, setEmailHint] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [monthsWanted, setMonths] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [exists, setExists] = useState(false);
  const [refFromLink, setRefFromLink] = useState(false);
  const [referral, setReferral] = useState<{ state: "idle" | "checking" | "valid" | "invalid"; referrer?: string }>({ state: "idle" });
  const [summaryOpen, setSummaryOpen] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const { checkout, dialog } = useCheckout({ onCancelHref: "/dashboard" });

  const first = values.full_name.trim() ? firstName(values.full_name) : "";
  const lgas = useMemo(() => lgasFor(values.state), [values.state]);
  const nearness = useMemo(() => {
    const score = new Map(points.map((p) => [p.id, closeness(p, values.state, values.lga)]));
    const best = Math.max(0, ...score.values());
    return { score, best };
  }, [points, values.state, values.lga]);
  const sortedPoints = useMemo(
    () => [...points].sort((a, b) => (nearness.score.get(b.id) ?? 0) - (nearness.score.get(a.id) ?? 0)),
    [points, nearness],
  );
  const point = points.find((p) => p.id === values.collection_point_id);
  const hubs = useMemo(() => sortedPoints.filter((p) => p.kind !== "delivery"), [sortedPoints]);
  const deliveryPoint = points.find((p) => p.kind === "delivery");
  const delivering = point?.kind === "delivery";
  // "Collect at Port Harcourt", or "Delivery to Lagos", on the card and the review
  const placeLabel = point ? placeText({ name: point.name, kind: point.kind, deliveryState: values.delivery_state }) : null;
  const months = Math.min(monthsWanted, Math.max(1, length));
  const todayKobo = fee + basketTotal(lines, months);
  const remaining = length - months;
  const schedule = main ? buildSchedule(main.start_month, length, main.due_day, months, dueNowMonths) : [];
  const lastMonth = schedule[schedule.length - 1]?.month ?? main?.start_month;
  const monthNames = schedule.map((m) => formatMonth(m.month, "short"));
  // how many months the next payment covers: one, or November and December together
  const dueTogether = schedule.slice(months).filter((m) => m.due === schedule[months]?.due).length;
  const nextKobo = basketTotal(lines, months + dueTogether) - basketTotal(lines, months);
  const onCard = cardName(names) || "Membership";
  const whatsappValue = sameWhatsapp ? values.phone : values.whatsapp;

  // Bring back an unfinished sign-up (details only; never passwords).
  useEffect(() => {
    if (account) return;
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (!raw) return;
      const draft = JSON.parse(raw) as { v?: number; values?: Partial<Values>; step?: number; reached?: number; items?: BasketItem[]; answer?: "yes" | "no" | null } & Partial<Values>;
      const saved = draft.v && draft.v >= 2 ? draft.values ?? {} : draft;
      /* eslint-disable react-hooks/set-state-in-effect */
      setValues((v) => ({ ...v, ...saved }));
      // the packages they had picked, unless they arrived from a package's page
      if (draft.v === 4 && !initialPackageId) {
        const kept = (draft.items ?? [])
          .filter((i) => packages.some((p) => p.id === i.packageId) && Number.isInteger(i.quantity))
          .map((i) => ({ packageId: i.packageId, quantity: Math.max(1, Math.min(maxQuantity, i.quantity)) }));
        if (draft.answer === "no" ? allowRegisterOnly : kept.length) {
          setItems(draft.answer === "no" ? [] : kept);
          setAnswer(draft.answer === "no" ? "no" : "yes");
        }
      }
      if (draft.v && draft.v >= 2 && draft.step && draft.step > 0) {
        const s = Math.min(draft.step, 3);
        setStep(s);
        setReached(Math.max(s, Math.min(draft.reached ?? s, 3)));
        toast.message(saved.full_name ? `Welcome back, ${firstName(saved.full_name)}` : "Welcome back", {
          description: "We kept your place. Pick up where you left off.",
        });
      }
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {}
    // restore once, on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, draftKey]);

  useEffect(() => {
    if (account) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ v: 4, values, step, reached, items, answer }));
    } catch {}
  }, [values, step, reached, items, answer, account, draftKey]);

  // tap a card to take it, tap again to put it back
  const toggle = (id: string) => {
    setItems((list) => (list.some((i) => i.packageId === id) ? list.filter((i) => i.packageId !== id) : [...list, { packageId: id, quantity: 1 }]));
    setErrors((er) => ({ ...er, package: "" }));
  };
  const setQuantity = (id: string, quantity: number) => setItems((list) => list.map((i) => (i.packageId === id ? { ...i, quantity } : i)));

  // "Join a package": straight to the cards
  const wantPackage = () => {
    setAnswer("yes");
    setAskDismissed(true);
  };
  // the choice at the start
  const pickPath = (a: "yes" | "no") => {
    setAnswer(a);
    setAskDismissed(true);
    if (a === "no") setItems([]);
    setErrors((er) => ({ ...er, path: "" }));
  };
  // "Not yet": register only, straight to the last step
  const skipPackage = () => {
    setItems([]);
    setErrors({});
    setAnswer("no");
    setAskDismissed(true);
    goTo(4);
  };

  // A referral code from a shared link (?ref=CODE), remembered across the site.
  useEffect(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("ref");
      const code = (fromUrl ?? localStorage.getItem("lux:ref") ?? "").trim().toUpperCase().slice(0, 20);
      if (!code) return;
      if (fromUrl) localStorage.setItem("lux:ref", code);
      /* eslint-disable react-hooks/set-state-in-effect */
      setValues((v) => (v.referral_code ? v : { ...v, referral_code: code }));
      setRefFromLink(true);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {}
  }, []);

  // Live referral check
  useEffect(() => {
    const code = values.referral_code.trim();
    if (code.length < 4) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setReferral({ state: "idle" });
      return;
    }
    setReferral({ state: "checking" });
    const t = setTimeout(async () => {
      const r = await checkReferral(code);
      setReferral(r.valid ? { state: "valid", referrer: r.referrer } : { state: "invalid" });
    }, 450);
    return () => clearTimeout(t);
  }, [values.referral_code]);

  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const v = e.target.value;
    setValues((prev) => {
      const next = { ...prev, [k]: v };
      if (k === "state") next.lga = "";
      // Pre-select the hub that is clearly closest (the only one in their LGA or state).
      if ((k === "state" || k === "lga") && !prev.collection_point_id) {
        const scores = points.map((p) => closeness(p, next.state, next.lga));
        const best = Math.max(0, ...scores);
        const winners = points.filter((_, i) => scores[i] === best);
        if (best > 0 && winners.length === 1) next.collection_point_id = winners[0].id;
      }
      return next;
    });
    if (k === "email") setEmailHint(null);
    if (errors[k]) setErrors((er) => ({ ...er, [k]: "" }));
  };

  const tidyPhone = (k: "phone" | "whatsapp" | "emergency_contact_phone") => () =>
    setValues((v) => ({ ...v, [k]: prettyPhone(v[k]) }));

  const goTo = (s: number) => {
    setDir(s >= step ? "fwd" : "back");
    setStep(s);
    setReached((r) => Math.max(r, s));
    setErrors({});
    requestAnimationFrame(() => {
      const top = topRef.current?.getBoundingClientRect().top ?? 0;
      if (top < 0) topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      const firstInput = document.querySelector<HTMLElement>("[data-step] input:not([disabled]), [data-step] select:not([disabled])");
      if (window.matchMedia("(min-width: 1024px)").matches) firstInput?.focus({ preventScroll: true });
    });
  };

  const validate = (s: number) => {
    if (s === 3) {
      if (lines.length || (answer === "no" && allowRegisterOnly)) return true;
      // they haven't answered yet: ask again
      if (allowRegisterOnly && answer === null) {
        setAskDismissed(false);
        return false;
      }
      setErrors({ package: "Choose at least one package to continue." });
      document.getElementById("package")?.focus();
      return false;
    }
    if (s === 4) return true;
    const r = stepErrors(s, { ...values, whatsapp: whatsappValue }, false);
    const fe = { ...r.errors };
    if (s === 0 && choosePath && answer === null) fe.path = "Choose how you'd like to start";
    if (s === 1 && delivering && !STATES.includes(values.delivery_state)) fe.delivery_state = "Choose the state we should deliver to";
    if (s === 2) {
      if (!fe.emergency_contact_phone && samePhone(values.emergency_contact_phone, values.phone)) {
        fe.emergency_contact_phone = "Choose someone other than yourself. We only call them if we can't reach you.";
      }
      if (referral.state === "invalid") fe.referral_code = "We couldn't find that code. Check it, or leave it empty.";
    }
    if (Object.keys(fe).length) {
      setErrors(fe);
      document.getElementById(Object.keys(fe)[0])?.focus();
      return false;
    }
    return true;
  };

  const next = () => {
    if (validate(step)) goTo(shown[shown.indexOf(step) + 1] ?? step + 1);
  };

  const jump = (i: number) => {
    if (i === step || i > reached) return;
    if (i < step) return goTo(i);
    for (let s = step; s < i; s++) {
      if (!validate(s)) {
        if (s !== step) goTo(s);
        return;
      }
    }
    goTo(i);
  };

  const submit = async () => {
    if (!validate(3)) return goTo(3);
    const fe: Record<string, string> = {};
    if (!account) {
      const a = accountSchema.safeParse({ password, confirm_password: confirm });
      if (!a.success) Object.assign(fe, fieldErrors(a.error));
    }
    if (!acceptTerms) fe.accept_terms = "Please accept the terms and conditions to continue";
    if (Object.keys(fe).length) {
      setErrors(fe);
      return;
    }
    setSubmitting(true);
    try {
      const details = { ...values, whatsapp: whatsappValue };
      const newAccount = account ? undefined : { password, confirm_password: confirm };
      const res = lines.length
        ? await registerAndPay({
            packages: lines.map((l) => ({ packageId: l.pkg.id, quantity: l.quantity })),
            details,
            account: newAccount,
            acceptTerms,
            months,
          })
        : await registerMember({ details, account: newAccount, acceptTerms });
      if (!res.ok) {
        setExists(Boolean(res.exists));
        const fieldsWithErrors = Object.keys(res.fieldErrors ?? {});
        const target = fieldsWithErrors.map(chapterOf).filter((c): c is number => c !== null).sort()[0];
        if (target !== undefined && target !== step) goTo(target);
        setTimeout(() => setErrors(res.fieldErrors ?? {}), 0);
        toast.error(res.error);
        return;
      }
      try {
        sessionStorage.removeItem(draftKey);
        localStorage.removeItem("lux:ref");
      } catch {}
      onSubmitted();
      await checkout(res.payment);
    } catch {
      toast.error("Something went wrong. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const headline = [
    {
      title: account ? `Welcome back, ${first}. Is this still you?` : "Let's open your Luxuriate account.",
      sub: account
        ? "We've filled in what we know. Change anything that's out of date."
        : "Start with the basics. It takes about three minutes, and you only pay at the very end.",
    },
    {
      title: first ? `Nice to meet you, ${first}. Where's home?` : "Where's home?",
      sub: deliveryPoint
        ? "Your address, and whether you'll collect your package or have it delivered at the end of the cycle."
        : "Your address, and where you'd like to pick up your package at the end of the cycle.",
    },
    {
      title: "Who's in your corner?",
      sub: "Someone we can call if we can't reach you, and the friend who sent you here, if anyone did.",
    },
    registered
      ? {
          title: Object.keys(owned).length ? "Add another package." : "Choose your packages.",
          sub: "You're already registered, so there's no registration fee. Tap one package, or as many as you like. One payment covers them all.",
        }
      : !allowRegisterOnly || answer === "yes"
        ? {
            title: "Choose your packages.",
            sub: `Tap one package, or as many as you like. One payment covers them all, with your one-time ${naira(fee)} registration.`,
          }
        : answer === "no"
          ? {
              title: "Registering without a package.",
              sub: `You'll pay the one-time ${naira(fee)} registration today and can add a package from your dashboard whenever you're ready.`,
            }
          : {
              title: "Would you like to add a package?",
              sub: "Registration opens your account. A package is how you start saving towards your foodstuff.",
            },
    {
      title: account ? "Last step: confirm and pay." : "Last step: lock it in.",
      sub: account
        ? "Accept the terms, then pay securely with Paystack."
        : "Choose a password for your account, then pay securely with Paystack.",
    },
  ][step];

  const minutesLeft = shown.filter((i) => i >= step).reduce((t, i) => t + CHAPTERS[i].minutes, 0);

  const receipt = (
    <div className="rounded-2xl border border-line bg-cream">
      <p className="border-b border-line px-5 py-3 text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-ink-400">Your order</p>
      <div className="space-y-2.5 p-5 text-sm">
        {fee > 0 ? (
          <Line label="Registration · one-time" value={naira(fee)} />
        ) : (
          <div className="flex items-center justify-between gap-4">
            <span className="text-ink-500">Registration</span>
            <span className="inline-flex items-center gap-1 font-semibold text-forest-700">
              <Check className="size-3.5" strokeWidth={3} /> Paid
            </span>
          </div>
        )}
        {main ? (
          lines.map((l) => {
            const paying = Math.min(months, l.pkg.duration_months);
            return (
              <Line
                key={l.pkg.id}
                label={`${lineName(l)} · ${paying === 1 ? formatMonth(l.pkg.start_month) : paying === l.pkg.duration_months ? "whole year" : `${paying} months`}`}
                value={naira(lineMonthly(l) * paying)}
              />
            );
          })
        ) : (
          <div className="flex items-center justify-between gap-4">
            <span className="text-ink-500">Package</span>
            <span className="text-ink-400">{answer === "no" ? "Choose later" : "Not chosen yet"}</span>
          </div>
        )}
        <div className="h-px bg-line" />
        <div className="flex items-baseline justify-between">
          <span className="font-semibold text-ink-900">Pay today</span>
          <span className="tnum text-2xl font-semibold tracking-[-0.03em] text-ink-900">{naira(todayKobo)}</span>
        </div>
        {main ? (
          remaining <= 0 ? (
            <p className="text-[0.8125rem] text-ink-500">All {length} months paid at once. Nothing more to pay this year.</p>
          ) : lastMonth && (
            <p className="tnum text-[0.8125rem] text-ink-500">
              {dueTogether === remaining ? (
                <>Then one last payment of {naira(nextKobo)} by {schedule[months]?.due}.</>
              ) : (
                <>Then {naira(basketTotal(lines, months + 1) - basketTotal(lines, months))} by {dueDayText(main.due_day)}</>
              )}
              {dueTogether === remaining ? null : decemberWithNovember ? <>, with November and December paid together by {novemberDueDay(main.due_day)} November.</> : <> until {formatMonth(lastMonth)}.</>}
            </p>
          )
        ) : answer === "no" ? (
          <p className="text-[0.8125rem] text-ink-500">Add a package from your dashboard whenever you&apos;re ready. No second registration fee.</p>
        ) : null}
        {returnKobo > 0 && (
          <p className="flex items-center gap-2 rounded-xl bg-accent-50 px-3 py-2 text-[0.8125rem] font-medium text-accent-700">
            <Gift className="size-4 shrink-0" /> Plus {naira(returnKobo)} back after your final month
          </p>
        )}
      </div>
      <div className="flex items-center justify-center gap-1.5 border-t border-line px-5 py-2.5 text-xs text-ink-500">
        <Lock className="size-3 text-forest-600" /> Card, transfer or USSD · secured by Paystack
      </div>
    </div>
  );

  return (
    <div ref={topRef} className="mx-auto max-w-6xl scroll-mt-4 px-4 pb-10 pt-6 sm:px-6 sm:pt-10">
      {dialog}
      <PackageQuestionDialog
        open={step === 3 && allowRegisterOnly && answer === null && !askDismissed}
        onOpenChange={(o) => !o && setAskDismissed(true)}
        name={first}
        feeKobo={fee}
        fromKobo={smallestMonthly}
        onYes={wantPackage}
        onNo={skipPackage}
      />
      <PackageGuide open={guide.open} onOpenChange={guide.setOpen} packages={packages} feeKobo={fee} showQuantity={maxQuantity > 1} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-14">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <Link
              href={initialPkg ? `/packages/${initialPkg.slug}` : "/"}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-900"
            >
              <ArrowLeft className="size-4" /> {initialPkg ? initialPkg.name : "Home"}
            </Link>
            <p className="text-xs font-medium text-ink-400">
              {step < 4 ? `About ${plural(Math.max(1, Math.round(minutesLeft)), "minute")} left` : "Almost there"}
            </p>
          </div>

          {/* Progress: one segment per chapter, completed ones are clickable */}
          <nav aria-label="Sign-up progress" className="mt-5">
            <ol className={cn("grid gap-1.5", shown.length === 5 ? "grid-cols-5" : "grid-cols-4")}>
              {shown.map((i) => {
                const c = CHAPTERS[i];
                const done = i < step || (i <= reached && i !== step);
                const reachable = i <= reached && i !== step;
                return (
                  <li key={c.label}>
                    <button
                      type="button"
                      onClick={() => jump(i)}
                      disabled={!reachable}
                      aria-current={i === step ? "step" : undefined}
                      className="group block w-full text-left disabled:cursor-default"
                    >
                      <span className="block h-1 overflow-hidden rounded-full bg-line">
                        <span
                          className={cn(
                            "block h-full rounded-full transition-[width,background-color] duration-500 ease-[var(--ease-out-soft)]",
                            i === step ? "w-1/2 bg-forest-600" : done ? "w-full bg-forest-600" : "w-0",
                          )}
                        />
                      </span>
                      <span
                        className={cn(
                          "mt-2 hidden items-center gap-1 text-xs font-semibold transition-colors sm:flex",
                          i === step ? "text-ink-900" : done ? "text-forest-700 group-hover:text-forest-900" : "text-ink-400",
                        )}
                      >
                        {done && <Check className="size-3" strokeWidth={3} />}
                        {chapterLabels[i]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="mt-2 text-xs font-semibold text-ink-500 sm:hidden">
              Step {shown.indexOf(step) + 1} of {shown.length} · {chapterLabels[step]}
            </p>
          </nav>

          {/* Mobile: the savings card filling in as they go, and the order one tap away */}
          <div className="mt-5 space-y-3 lg:hidden">
            {/* on the first step the choice comes first; the card joins them from the next */}
            <div className={cn("mx-auto max-w-[21rem]", step === 0 && choosePath && "hidden")}>
              <AccountCard
                packageName={onCard}
                year={main?.cycle_year ?? cycleYear}
                holder={values.full_name}
                readyMonth={lastMonth}
                place={placeLabel}
                sheen={step}
                compact
              />
            </div>
            <button
              type="button"
              onClick={() => setSummaryOpen((o) => !o)}
              aria-expanded={summaryOpen}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-cream px-4 py-3 text-left"
            >
              <span className="min-w-0 truncate text-sm text-ink-600">
                Pay today <span className="tnum font-semibold text-ink-900">{naira(todayKobo)}</span>
                {main ? ` · ${planName}` : answer === "no" ? " · registration only" : ""}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-forest-700">
                Your order <ChevronDown className={cn("size-3.5 transition-transform", summaryOpen && "rotate-180")} />
              </span>
            </button>
            {summaryOpen && <div className="animate-scale-in">{receipt}</div>}
          </div>

          <form
            noValidate
            className="mt-8"
            onSubmit={(e) => {
              e.preventDefault();
              if (step === 4) submit();
              else next();
            }}
          >
            <div key={step} data-step={step} className={dir === "fwd" ? "animate-step-in" : "animate-step-back"}>
              <h1 className="text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] text-ink-900 sm:text-[2.125rem]">
                {headline.title}
              </h1>
              <p className="mt-2 max-w-xl text-pretty text-ink-500">{headline.sub}</p>

              <div className="mt-8 space-y-8">
                {step === 0 && choosePath && <StartChoice value={answer} onChange={pickPath} feeKobo={fee} error={errors.path} />}
                {step === 0 && (
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Full name" htmlFor="full_name" error={errors.full_name} hint="As it appears on your ID." className="sm:col-span-2">
                      <Input
                        id="full_name"
                        autoComplete="name"
                        autoCapitalize="words"
                        value={values.full_name}
                        onChange={set("full_name")}
                        aria-invalid={!!errors.full_name}
                        placeholder="Funmilayo Adeyemi"
                        className="h-12 text-base"
                      />
                    </Field>
                    <Field
                      label="Email address"
                      htmlFor="email"
                      error={errors.email}
                      hint={
                        emailHint ? undefined : account ? "This is the email on your account." : "You'll log in with this. Receipts go here too."
                      }
                      className="sm:col-span-2"
                    >
                      <Input
                        id="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        value={values.email}
                        onChange={set("email")}
                        onBlur={() => setEmailHint(suggestEmail(values.email))}
                        disabled={!!account}
                        aria-invalid={!!errors.email}
                        placeholder="you@example.com"
                        className="h-12 text-base"
                      />
                      {emailHint && !errors.email && (
                        <p className="animate-fade-in text-[0.8125rem] text-ink-600">
                          Did you mean{" "}
                          <button
                            type="button"
                            className="font-semibold text-forest-700 underline decoration-forest-300 underline-offset-2 hover:decoration-forest-700"
                            onClick={() => {
                              setValues((v) => ({ ...v, email: emailHint }));
                              setEmailHint(null);
                            }}
                          >
                            {emailHint}
                          </button>
                          ?
                        </p>
                      )}
                    </Field>
                    {exists && (
                      <p className="-mt-1 rounded-xl bg-tide-50 px-4 py-3 text-sm text-tide-700 sm:col-span-2">
                        You already have an account with us.{" "}
                        <Link className="font-semibold underline" href={`/login?next=/join${initialPkg ? `/${initialPkg.slug}` : ""}`}>
                          {initialPkg ? `Log in to join ${initialPkg.name}` : "Log in to continue"}
                        </Link>
                      </p>
                    )}
                    <Field label="Phone number" htmlFor="phone" error={errors.phone}>
                      <Input
                        id="phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={values.phone}
                        onChange={set("phone")}
                        onBlur={tidyPhone("phone")}
                        aria-invalid={!!errors.phone}
                        placeholder="0803 123 4567"
                        className="h-12 text-base"
                      />
                    </Field>
                    <Field label="WhatsApp number" htmlFor="whatsapp" error={sameWhatsapp ? undefined : errors.whatsapp}>
                      <Input
                        id="whatsapp"
                        type="tel"
                        inputMode="tel"
                        value={whatsappValue}
                        onChange={set("whatsapp")}
                        onBlur={tidyPhone("whatsapp")}
                        disabled={sameWhatsapp}
                        aria-invalid={!sameWhatsapp && !!errors.whatsapp}
                        placeholder="0803 123 4567"
                        className="h-12 text-base"
                      />
                    </Field>
                    <label className="-mt-1 flex cursor-pointer items-center gap-2.5 text-sm text-ink-600 sm:col-span-2">
                      <Checkbox
                        checked={sameWhatsapp}
                        onCheckedChange={(c) => {
                          setSameWhatsapp(c === true);
                          if (c !== true) setValues((v) => ({ ...v, whatsapp: v.whatsapp || v.phone }));
                        }}
                      />
                      I use this number on WhatsApp
                    </label>
                  </div>
                )}

                {step === 1 && (
                  <>
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Field label="Home address" htmlFor="address" error={errors.address} className="sm:col-span-2">
                        <Input
                          id="address"
                          autoComplete="street-address"
                          value={values.address}
                          onChange={set("address")}
                          aria-invalid={!!errors.address}
                          placeholder="House number, street, area"
                          className="h-12 text-base"
                        />
                      </Field>
                      <Field label="State" htmlFor="state" error={errors.state}>
                        <NativeSelect id="state" value={values.state} onChange={set("state")} aria-invalid={!!errors.state} className="h-12 text-base">
                          <option value="">Select state</option>
                          {STATES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </NativeSelect>
                      </Field>
                      <Field label="LGA" htmlFor="lga" error={errors.lga}>
                        <NativeSelect id="lga" value={values.lga} onChange={set("lga")} disabled={!values.state} aria-invalid={!!errors.lga} className="h-12 text-base">
                          <option value="">{values.state ? "Select LGA" : "Choose a state first"}</option>
                          {lgas.map((l) => (
                            <option key={l} value={l}>
                              {l}
                            </option>
                          ))}
                        </NativeSelect>
                      </Field>
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-ink-800">
                        {deliveryPoint ? "Collect it, or have it delivered?" : "Where will you collect your package?"}
                      </p>
                      <p className="mt-0.5 text-[0.8125rem] text-ink-400">You can change this later by contacting us.</p>
                      <div role="radiogroup" aria-label="Collection or delivery" className="mt-3 grid gap-3 sm:grid-cols-2" id="collection_point_id" tabIndex={-1}>
                        {hubs.map((p) => {
                          const active = values.collection_point_id === p.id;
                          const near = nearness.best > 0 && nearness.score.get(p.id) === nearness.best;
                          return (
                            <button
                              type="button"
                              role="radio"
                              aria-checked={active}
                              key={p.id}
                              onClick={() => {
                                setValues((v) => ({ ...v, collection_point_id: p.id }));
                                setErrors((er) => ({ ...er, collection_point_id: "", delivery_state: "" }));
                              }}
                              className={cn(
                                "relative flex items-start gap-3 rounded-2xl border p-4 text-left transition-all",
                                active ? "border-forest-600 bg-forest-50 ring-4 ring-forest-500/10" : "border-line-strong bg-white hover:border-ink-300",
                              )}
                            >
                              <RadioDot active={active} />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2">
                                  <span className="font-semibold text-ink-900">{p.name}</span>
                                  {near && (
                                    <span className="rounded-full bg-accent-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-accent-700">Near you</span>
                                  )}
                                </span>
                                <span className="mt-0.5 flex items-start gap-1 text-[0.8125rem] text-ink-500">
                                  <MapPin className="mt-0.5 size-3 shrink-0" /> {p.address}
                                  {p.state ? `, ${p.state}` : ""}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                        {deliveryPoint && (
                          <div
                            className={cn(
                              "relative rounded-2xl border transition-all sm:col-span-2",
                              delivering ? "border-forest-600 bg-forest-50 ring-4 ring-forest-500/10" : "border-line-strong bg-white hover:border-ink-300",
                            )}
                          >
                            <button
                              type="button"
                              role="radio"
                              aria-checked={delivering}
                              onClick={() => {
                                setValues((v) => ({
                                  ...v,
                                  collection_point_id: deliveryPoint.id,
                                  delivery_state: v.delivery_state || v.state,
                                }));
                                setErrors((er) => ({ ...er, collection_point_id: "", delivery_state: "" }));
                              }}
                              className="flex w-full items-start gap-3 p-4 text-left"
                            >
                              <RadioDot active={delivering} />
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-ink-900">{deliveryPoint.name}</span>
                                  <span className="rounded-full bg-honey-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-honey-800">Any state in Nigeria</span>
                                </span>
                                <span className="mt-0.5 block text-[0.8125rem] text-ink-500">
                                  {hubs.length ? `Not near ${hubs.map((h) => h.name).join(" or ")}? ` : ""}We deliver your package to you. Pick your state.
                                </span>
                              </span>
                              <span
                                aria-hidden
                                className={cn(
                                  "hidden size-10 shrink-0 items-center justify-center rounded-xl sm:flex",
                                  delivering ? "bg-forest-700 text-cream" : "bg-sand text-forest-700",
                                )}
                              >
                                <Truck className="size-5" />
                              </span>
                            </button>
                            {delivering && (
                              <div className="border-t border-forest-600/15 px-4 pb-4 pt-3">
                                <Field label="Deliver to which state?" htmlFor="delivery_state" error={errors.delivery_state}>
                                  <NativeSelect
                                    id="delivery_state"
                                    value={values.delivery_state}
                                    onChange={set("delivery_state")}
                                    aria-invalid={!!errors.delivery_state}
                                    className="h-12 bg-white text-base"
                                  >
                                    <option value="">Pick your state</option>
                                    {STATES.map((st) => (
                                      <option key={st} value={st}>
                                        {st}
                                      </option>
                                    ))}
                                  </NativeSelect>
                                </Field>
                                <p className="mt-2 text-[0.8125rem] text-ink-500">
                                  We deliver to the home address above. Our team confirms the delivery date with you before it leaves.
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      {errors.collection_point_id && (
                        <p className="mt-2 text-[0.8125rem] font-medium text-danger-600" role="alert">
                          {errors.collection_point_id}
                        </p>
                      )}
                    </div>
                  </>
                )}

                {step === 2 && (
                  <>
                    <div className="rounded-2xl border border-line bg-cream p-5 sm:p-6">
                      <p className="text-sm font-semibold text-ink-800">Emergency contact</p>
                      <p className="mt-0.5 text-[0.8125rem] text-ink-400">A family member or close friend. We won&apos;t message them otherwise.</p>
                      <div className="mt-4 grid gap-5 sm:grid-cols-2">
                        <Field label="Their name" htmlFor="emergency_contact_name" error={errors.emergency_contact_name}>
                          <Input
                            id="emergency_contact_name"
                            autoCapitalize="words"
                            value={values.emergency_contact_name}
                            onChange={set("emergency_contact_name")}
                            aria-invalid={!!errors.emergency_contact_name}
                            className="h-12 text-base"
                          />
                        </Field>
                        <Field label="Their phone number" htmlFor="emergency_contact_phone" error={errors.emergency_contact_phone}>
                          <Input
                            id="emergency_contact_phone"
                            type="tel"
                            inputMode="tel"
                            value={values.emergency_contact_phone}
                            onChange={set("emergency_contact_phone")}
                            onBlur={tidyPhone("emergency_contact_phone")}
                            aria-invalid={!!errors.emergency_contact_phone}
                            placeholder="0803 123 4567"
                            className="h-12 text-base"
                          />
                        </Field>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-line bg-cream p-5 sm:p-6">
                      <Field
                        htmlFor="referral_code"
                        error={errors.referral_code}
                        optional
                        label="Did someone send you? Enter their code"
                        hint={refFromLink && referral.state !== "valid" ? "Added from the link you followed." : undefined}
                      >
                        <Input
                          id="referral_code"
                          value={values.referral_code}
                          onChange={set("referral_code")}
                          className="h-12 font-mono text-base uppercase tracking-wider placeholder:font-sans placeholder:normal-case placeholder:tracking-normal"
                          placeholder="e.g. FUNMI2027"
                          autoCapitalize="characters"
                          aria-invalid={!!errors.referral_code}
                          suffix={
                            referral.state === "checking" ? (
                              <span className="px-2 text-ink-400">
                                <Spinner />
                              </span>
                            ) : referral.state === "valid" ? (
                              <CircleCheck className="mr-2 size-5 text-forest-600" />
                            ) : referral.state === "invalid" ? (
                              <CircleX className="mr-2 size-5 text-danger-500" />
                            ) : null
                          }
                        />
                      </Field>
                      {referral.state === "valid" && (
                        <p className="mt-3 flex animate-fade-in items-center gap-2 rounded-xl bg-accent-50 px-3 py-2.5 text-sm font-medium text-accent-700">
                          <Sparkles className="size-4 shrink-0" /> {referral.referrer} sent you. They&apos;ll be glad you came.
                        </p>
                      )}
                      {referral.state === "invalid" && !errors.referral_code && (
                        <p className="mt-2 animate-fade-in text-sm text-danger-600">We couldn&apos;t find that code. Check it, or leave it empty.</p>
                      )}
                    </div>
                  </>
                )}

                {step === 3 && answer === null && allowRegisterOnly && (
                  <PackageQuestion feeKobo={fee} fromKobo={smallestMonthly} onYes={wantPackage} onNo={skipPackage} />
                )}
                {step >= 3 && answer === "no" && (
                  <div className="flex flex-col gap-4 rounded-3xl border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                    <div className="flex items-start gap-3.5">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-700">
                        <Check className="size-5" strokeWidth={2.5} />
                      </span>
                      <div>
                        <p className="font-semibold text-ink-900">Registration only · {naira(fee)}</p>
                        <p className="mt-0.5 text-sm text-ink-500">Your account, customer ID and dashboard open as soon as it&apos;s paid. Join a package from your dashboard whenever you like.</p>
                      </div>
                    </div>
                    {!noPackages && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          wantPackage();
                          goTo(3);
                        }}
                        className="shrink-0"
                      >
                        Add a package instead
                      </Button>
                    )}
                  </div>
                )}
                {step === 3 && answer === "yes" && (
                  <PackagePicker
                    packages={packages}
                    value={items.map((i) => i.packageId)}
                    onToggle={toggle}
                    feeKobo={fee}
                    error={errors.package}
                    onGuide={guide.show}
                    onSkip={allowRegisterOnly ? skipPackage : undefined}
                  />
                )}
                {step === 3 && answer === "yes" && main && (
                  <div className="overflow-hidden rounded-3xl border border-line bg-white">
                    <ul className="divide-y divide-line" aria-label="Your packages">
                      {lines.map((l) => {
                        const has = owned[l.pkg.id] ?? [];
                        return (
                          <li key={l.pkg.id} className="flex animate-fade-in items-center justify-between gap-4 px-5 py-4">
                            <div className="min-w-0">
                              <p className="text-[0.9375rem] font-semibold leading-snug text-ink-900">{l.pkg.name}</p>
                              <p className="tnum mt-0.5 text-[0.8125rem] text-ink-500">
                                <span className="font-semibold text-ink-800">{naira(lineMonthly(l))}</span> a month
                              </p>
                              {has.length > 0 && (
                                <p className="mt-1 text-[0.8125rem] text-ink-500">You already have {listNames(has)}. This adds a separate plan.</p>
                              )}
                            </div>
                            {maxQuantity > 1 ? (
                              <QuantityStepper
                                value={l.quantity}
                                onChange={(n) => setQuantity(l.pkg.id, n)}
                                max={maxQuantity}
                                label={`${l.pkg.name} packages`}
                                onRemove={() => toggle(l.pkg.id)}
                                className="shrink-0"
                              />
                            ) : (
                              <Button type="button" variant="secondary" size="sm" pill onClick={() => toggle(l.pkg.id)} aria-label={`Remove ${l.pkg.name}`}>
                                Remove
                              </Button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    <div className="flex items-center justify-between gap-4 border-t border-line bg-sand/50 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="tnum text-[0.9375rem] font-semibold text-ink-900">{naira(monthlyKobo)} a month</p>
                        <p className="tnum mt-0.5 text-[0.8125rem] text-ink-500">
                          <span className="whitespace-nowrap">{contributionPeriod(main.start_month, length)} ·</span>{" "}
                          <span className="whitespace-nowrap">{naira(basketTotal(lines, length))} in all</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCalendar((v) => !v)}
                        aria-expanded={showCalendar}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 transition hover:border-ink-300"
                      >
                        <CalendarDays className="size-3.5" /> Calendar
                        <ChevronDown className={cn("size-3.5 transition-transform", showCalendar && "rotate-180")} />
                      </button>
                    </div>
                    {showCalendar && (
                      <div className="animate-fade-in border-t border-line px-5 py-4">
                      <ol className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                        {schedule.map((m) => (
                          <li
                            key={m.month}
                            className={cn(
                              "rounded-xl border px-2.5 py-2",
                              m.state === "today" && "border-forest-600 bg-forest-600 text-cream",
                              m.state === "due" && "border-tide-300 bg-tide-50 text-tide-800",
                              m.state === "upcoming" && "border-line bg-cream text-ink-700",
                            )}
                          >
                            <p className="text-sm font-semibold">{m.label}</p>
                            <p className={cn("text-[0.6875rem]", m.state === "today" ? "text-forest-100" : m.state === "due" ? "text-tide-600" : "text-ink-400")}>
                              {m.state === "today" ? "Paid today" : m.state === "due" ? "Due now" : m.due}
                            </p>
                          </li>
                        ))}
                      </ol>
                        <p className="mt-3 flex items-center gap-2 text-[0.8125rem] text-ink-500">
                          <Mail className="size-3.5 shrink-0 text-ink-400" /> We&apos;ll email you a reminder a few days before each due date.
                        </p>
                        {decemberWithNovember && (
                          <p className="mt-1.5 flex items-center gap-2 text-[0.8125rem] text-ink-500">
                            <CalendarDays className="size-3.5 shrink-0 text-ink-400" /> {decemberRule(main.due_day)}
                          </p>
                        )}
                      </div>
                    )}
                    {length > 1 && (
                      <div className="border-t border-line px-5 py-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink-800">How many months today?</p>
                            <p className="mt-0.5 text-[0.8125rem] text-ink-500">
                              {dueNowMonths > 1
                                ? `This cycle started in ${formatMonth(main.start_month)}, so ${dueNowMonths} months are already due.`
                                : "Any number you like, from one month to the whole year."}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setMonths(length)}
                            disabled={remaining === 0}
                            className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink-700 transition hover:border-ink-300 disabled:opacity-40"
                          >
                            Whole year
                          </button>
                        </div>
                        <MonthsPicker value={months} onChange={setMonths} months={monthNames} className="mt-3 sm:grid-cols-12" />
                        <div className="mt-3 flex items-end justify-between gap-4 rounded-2xl bg-sand/70 px-4 py-3" aria-live="polite">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink-900">
                              {plural(months, "month")} · {monthsCovered(monthNames.slice(0, months))}
                            </p>
                            <p className="tnum mt-0.5 text-[0.8125rem] text-ink-500">
                              {remaining === 0
                                ? "Nothing more to pay this year."
                                : dueNowMonths > months
                                  ? `${plural(dueNowMonths - months, "more month")} already due. Pay from your dashboard.`
                                  : `Next: ${naira(nextKobo)} by ${schedule[months]?.due}.`}
                              {fee > 0 ? ` Includes ${naira(fee)} registration.` : ""}
                            </p>
                          </div>
                          <p className="tnum shrink-0 text-xl font-bold tracking-[-0.02em] text-ink-950">{naira(todayKobo)}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {step === 3 && (
                  <ReviewStrip
                    onEdit={goTo}
                    rows={[
                      { label: "You", value: `${values.full_name} · ${values.email}`, step: 0 },
                      { label: "Home", value: [values.lga, values.state].filter(Boolean).join(", ") + (placeLabel ? ` · ${placeLabel.charAt(0).toLowerCase()}${placeLabel.slice(1)}` : ""), step: 1 },
                      {
                        label: "Emergency",
                        value: `${values.emergency_contact_name} · ${values.emergency_contact_phone}`,
                        step: 2,
                      },
                    ]}
                  />
                )}

                {step === 4 && (
                  <>
                    {!account && (
                      <div className="rounded-2xl border border-line bg-cream p-5 sm:p-6">
                        <p className="flex items-start gap-2 text-sm text-ink-600">
                          <Mail className="mt-0.5 size-4 shrink-0 text-ink-400" />
                          <span className="min-w-0">
                            You&apos;ll log in as <span className="break-all font-semibold text-ink-900">{values.email}</span>
                          </span>
                        </p>
                        <div className="mt-4 grid gap-5 sm:grid-cols-2">
                          <Field label="Choose a password" htmlFor="password" error={errors.password} hint="At least 8 characters.">
                            <PasswordInput
                              id="password"
                              autoComplete="new-password"
                              value={password}
                              onChange={(e) => {
                                setPassword(e.target.value);
                                setErrors((er) => ({ ...er, password: "" }));
                              }}
                              aria-invalid={!!errors.password}
                            />
                          </Field>
                          <Field label="Type it again" htmlFor="confirm_password" error={errors.confirm_password}>
                            <PasswordInput
                              id="confirm_password"
                              autoComplete="new-password"
                              value={confirm}
                              onChange={(e) => {
                                setConfirm(e.target.value);
                                setErrors((er) => ({ ...er, confirm_password: "" }));
                              }}
                              aria-invalid={!!errors.confirm_password}
                            />
                          </Field>
                        </div>
                        <PasswordMeter value={password} matches={!!confirm && confirm === password} />
                      </div>
                    )}

                    <div>
                      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-cream p-4">
                        <Checkbox
                          id="accept_terms"
                          className="mt-0.5"
                          checked={acceptTerms}
                          onCheckedChange={(c) => {
                            setAcceptTerms(c === true);
                            setErrors((er) => ({ ...er, accept_terms: "" }));
                          }}
                          aria-invalid={!!errors.accept_terms}
                        />
                        <span className="text-sm leading-relaxed text-ink-700">
                          I&apos;m 18 or older, and I&apos;ve read and accept the{" "}
                          <Link href="/terms" target="_blank" className="font-semibold text-forest-700 underline underline-offset-2">
                            terms and conditions
                          </Link>
                          , including the ₦500 late fee, the 30 November final payment date and the refund policy.
                        </span>
                      </label>
                      {errors.accept_terms && (
                        <p className="mt-2 text-[0.8125rem] font-medium text-danger-600" role="alert">
                          {errors.accept_terms}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Actions: pinned to the bottom of the screen on phones */}
            <div data-bottom-bar="lg" className="sticky bottom-0 z-10 -mx-4 mt-10 border-t border-line bg-paper/90 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
              {step < 4 ? (
                <div className="flex items-center justify-between gap-3">
                  {step > 0 ? (
                    <Button type="button" variant="ghost" onClick={() => goTo(step - 1)}>
                      <ArrowLeft /> Back
                    </Button>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-4">
                    <span className="hidden items-center gap-1.5 text-xs text-ink-400 lg:flex">
                      press Enter <CornerDownLeft className="size-3" />
                    </span>
                    <Button type="submit" size="lg" className="min-w-40 max-sm:px-5">
                      {step === 3 && main ? (
                        <span>
                          Continue
                          {/* short enough for a phone; the names have room on a larger screen */}
                          {lines.length > 1 && <span className="max-[374px]:hidden sm:hidden"> · {lines.length} packages</span>}
                          <span className="max-sm:hidden"> with {planName}</span>
                        </span>
                      ) : step === 3 && answer === "no" ? (
                        "Continue: register only"
                      ) : (
                        "Continue"
                      )}{" "}
                      <ArrowRight />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <Button
                    type="submit"
                    size="lg"
                    block
                    loading={submitting}
                    loadingLabel="Setting up your account…"
                    className="h-14 text-base"
                  >
                    <Lock /> Pay {naira(todayKobo)} {lines.length > 1 ? `and start ${lines.length} packages` : main ? `and start ${planName}` : "and open my account"}
                  </Button>
                  <div className="flex items-center justify-between gap-3">
                    <Button type="button" variant="ghost" size="sm" onClick={() => goTo(shown[shown.length - 2])}>
                      <ArrowLeft /> Back
                    </Button>
                    <p className="text-right text-xs text-ink-500">Paystack opens next · card, transfer or USSD</p>
                  </div>
                </div>
              )}
            </div>
          </form>
        </div>

        {/* Desktop: the account being made, beside the form */}
        <aside className="hidden lg:block">
          <div className="sticky top-8 space-y-4">
            <div className="animate-rise">
              <AccountCard
                packageName={onCard}
                year={main?.cycle_year ?? cycleYear}
                holder={values.full_name}
                readyMonth={lastMonth}
                place={placeLabel}
                sheen={step}
                priority
              />
            </div>
            <p className="px-1 text-center text-xs text-ink-400">{fee === 0 ? "You're registered, so there's no registration fee to pay." : "Your account number arrives the moment your payment clears."}</p>
            {receipt}
          </div>
        </aside>
      </div>
    </div>
  );
}

/**
 * The first choice: register only (₦3,000, the package comes later), or
 * register with a package (the fee and the first month in one payment).
 */
function StartChoice({
  value,
  onChange,
  feeKobo,
  error,
}: {
  value: "yes" | "no" | null;
  onChange: (v: "yes" | "no") => void;
  feeKobo: number;
  error?: string;
}) {
  const options = [
    { v: "no" as const, title: "Register only", price: naira(feeKobo), note: "Your dashboard today. Join a package later." },
    { v: "yes" as const, title: "With a package", price: `${naira(feeKobo)} + first month`, note: "Paid together, in one payment." },
  ];
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-ink-800">How would you like to start?</legend>
      <div role="radiogroup" id="path" tabIndex={-1} aria-label="How would you like to start?" className="mt-2.5 grid grid-cols-2 gap-2.5 outline-none max-[359px]:grid-cols-1">
        {options.map((o) => {
          const on = value === o.v;
          return (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.v)}
              className={cn(
                "relative flex flex-col rounded-2xl border bg-white p-3.5 pr-9 text-left outline-none transition-[border-color,box-shadow] focus-visible:ring-4 focus-visible:ring-forest-500/25 sm:p-4 sm:pr-10",
                on ? "border-forest-700 ring-2 ring-forest-700" : error ? "border-danger-500/60" : "border-line-strong hover:border-ink-300",
              )}
            >
              <span className="absolute right-3 top-3.5 sm:right-3.5 sm:top-4">
                <RadioDot active={on} />
              </span>
              <span className="text-[0.9375rem] font-semibold leading-snug text-ink-900">{o.title}</span>
              <span className="tnum mt-1 text-[0.9375rem] font-bold leading-snug text-forest-800">{o.price}</span>
              <span className="mt-1 text-[0.8125rem] leading-snug text-ink-500">{o.note}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <p className="mt-2 text-[0.8125rem] font-medium text-danger-600" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function RadioDot({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition",
        active ? "border-forest-600 bg-forest-600 text-cream" : "border-ink-200",
      )}
    >
      {active && <Check className="size-3" strokeWidth={3.5} />}
    </span>
  );
}

/** 2 = the hub names or sits in the customer's LGA, 1 = same state, 0 = elsewhere. */
function closeness(p: CollectionPoint, state: string, lga: string) {
  if (p.kind === "delivery") return 0;
  const where = `${p.name} ${p.address}`.toLowerCase();
  if (lga && where.includes(lga.toLowerCase().replace(/[-/].*$/, "").trim())) return 2;
  return state && p.state === state ? 1 : 0;
}

/** Errors for one chapter only, using the same rules the server applies. */
function stepErrors(step: number, values: Values, ignoreCollection: boolean) {
  const fields = CHAPTERS[step].fields as readonly string[];
  const r = detailsSchema.safeParse(values);
  if (r.success) return { ok: true, errors: {} as Record<string, string> };
  const all = fieldErrors(r.error);
  const errors: Record<string, string> = {};
  for (const f of fields) {
    if (ignoreCollection && f === "collection_point_id") continue;
    if (all[f]) errors[f] = all[f];
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

function ReviewStrip({ rows, onEdit }: { rows: { label: string; value: string; step: number }[]; onEdit: (s: number) => void }) {
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-cream">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-4 px-4 py-3">
          <span className="w-20 shrink-0 text-xs font-medium text-ink-400">{r.label}</span>
          <span className="min-w-0 flex-1 truncate text-sm text-ink-800">{r.value || "—"}</span>
          <button type="button" onClick={() => onEdit(r.step)} className="text-xs font-semibold text-forest-700 hover:text-forest-900">
            Edit
          </button>
        </div>
      ))}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-ink-500">{label}</span>
      <span className="tnum font-semibold text-ink-900">{value}</span>
    </div>
  );
}

function PasswordMeter({ value, matches }: { value: string; matches: boolean }) {
  if (!value) return null;
  const score = [value.length >= 8, /[A-Z]/.test(value) && /[a-z]/.test(value), /\d/.test(value), /[^A-Za-z0-9]/.test(value) || value.length >= 12].filter(Boolean).length;
  const labels = ["Too short", "Weak", "Fair", "Good", "Strong"];
  const colors = ["bg-danger-500", "bg-danger-500", "bg-ember-400", "bg-forest-400", "bg-forest-600"];
  const level = value.length < 8 ? 0 : score;
  return (
    <div className="mt-4 flex items-center gap-3">
      <div className="flex flex-1 gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors", i < level ? colors[level] : "bg-ink-100")} />
        ))}
      </div>
      <span className="flex shrink-0 items-center justify-end gap-1 whitespace-nowrap text-right text-xs font-medium text-ink-500">
        {matches && level > 0 ? (
          <>
            <Check className="size-3 text-forest-600" strokeWidth={3} /> Passwords match
          </>
        ) : (
          labels[level]
        )}
      </span>
    </div>
  );
}
