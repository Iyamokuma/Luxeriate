"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, CircleAlert, Eye, EyeOff, LockKeyhole, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { requestPasswordReset, signIn, staffSignIn, updatePassword, type FormState } from "./actions";

export function PasswordInput(props: React.ComponentProps<typeof Input>) {
  const [show, setShow] = useState(false);
  return (
    <Input
      {...props}
      type={show ? "text" : "password"}
      suffix={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="flex size-8 items-center justify-center rounded-lg text-ink-400 transition hover:bg-sand hover:text-ink-700"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      }
    />
  );
}

export function Alert({ children, tone = "error" }: { children: React.ReactNode; tone?: "error" | "success" }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "flex items-start gap-2.5 rounded-2xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700"
          : "flex items-start gap-2.5 rounded-2xl border border-forest-200 bg-forest-50 px-4 py-3 text-sm text-forest-800"
      }
    >
      {tone === "error" ? <CircleAlert className="mt-0.5 size-4 shrink-0" /> : <MailCheck className="mt-0.5 size-4 shrink-0" />}
      <span>{children}</span>
    </div>
  );
}

/** The team's sign-in form at /admin. */
export function StaffLoginForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState<FormState, FormData>(staffSignIn, undefined);
  const signedOut = params.get("signed_out") === "1";
  const linkError = params.get("error") === "link";
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      {state?.error && <Alert>{state.error}</Alert>}
      {!state?.error && linkError && (
        <Alert>
          That link has expired or was already used.{" "}
          <Link href="/forgot-password?door=team" className="font-semibold underline">
            Send a new one
          </Link>
        </Alert>
      )}
      {!state?.error && signedOut && <Alert tone="success">You&apos;ve been signed out of the back office.</Alert>}
      <Field label="Work email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="username" inputMode="email" required placeholder="you@luxuriate-mart.org" />
      </Field>
      <Field
        label={
          <span className="flex w-full items-center justify-between">
            Password
            <Link href="/forgot-password?door=team" className="text-[0.8125rem] font-semibold text-forest-700 hover:underline">
              Forgot password?
            </Link>
          </span>
        }
        htmlFor="password"
      >
        <PasswordInput id="password" name="password" autoComplete="current-password" required placeholder="Your password" />
      </Field>
      <Button type="submit" size="lg" block loading={pending} loadingLabel="Signing you in…">
        Sign in to the back office <ArrowRight />
      </Button>
    </form>
  );
}

export function LoginForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, undefined);
  const linkError = params.get("error") === "link";
  const signedOut = params.get("signed_out") === "1";
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      {state?.error && <Alert>{state.error}</Alert>}
      {!state?.error && linkError && <Alert>That link has expired or was already used. Please request a new one.</Alert>}
      {!state?.error && signedOut && <Alert tone="success">You&apos;ve been signed out. See you soon.</Alert>}
      <Field label="Email address" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required placeholder="you@example.com" />
      </Field>
      <Field
        label={
          <span className="flex w-full items-center justify-between">
            Password
            <Link href="/forgot-password" className="text-[0.8125rem] font-semibold text-forest-700 hover:underline">
              Forgot password?
            </Link>
          </span>
        }
        htmlFor="password"
      >
        <PasswordInput id="password" name="password" autoComplete="current-password" required placeholder="Your password" />
      </Field>
      <Button type="submit" size="lg" block loading={pending} loadingLabel="Signing you in…">
        Log in <ArrowRight />
      </Button>
    </form>
  );
}

/**
 * "Forgot your password?" for every account. `?door=team` is the back-office
 * version (the owner and staff): it links back to /admin instead of /login.
 * The reset email itself works the same for everyone and signs the account in
 * at its own door.
 */
export function ForgotPanel() {
  const params = useSearchParams();
  const team = params.get("door") === "team";
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordReset, undefined);
  return (
    <>
      <Link
        href={team ? "/admin" : "/login"}
        className="mb-8 inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-900"
      >
        <ArrowLeft className="size-4" /> {team ? "Back to the back office sign-in" : "Back to log in"}
      </Link>
      {team && (
        <span className="mb-4 flex w-fit items-center gap-1.5 rounded-full bg-forest-900 px-2.5 py-1 font-mono text-[0.625rem] font-medium uppercase tracking-[0.16em] text-leaf-200">
          <LockKeyhole className="size-3" /> Back office
        </span>
      )}
      <h1 className="font-display text-4xl font-semibold tracking-tight text-ink-900">Forgot your password?</h1>
      <p className="mt-2 text-ink-500">
        {team
          ? "Enter your work email and we'll send you a link to choose a new password for the back office."
          : "Enter the email you registered with and we'll send you a link to choose a new one."}
      </p>
      <div className="mt-9">
        {state?.ok ? (
          <div className="space-y-5">
            <Alert tone="success">{state.message}</Alert>
            <p className="text-sm text-ink-500">
              No email after a few minutes? Check your spam folder, or{" "}
              <a href={team ? "/forgot-password?door=team" : "/forgot-password"} className="font-semibold text-forest-700 hover:underline">
                try again
              </a>
              .
            </p>
          </div>
        ) : (
          <form action={action} className="space-y-5">
            {state?.error && <Alert>{state.error}</Alert>}
            <Field label={team ? "Work email" : "Email address"} htmlFor="email">
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                defaultValue={params.get("email") ?? ""}
                placeholder={team ? "you@luxuriate-mart.org" : "you@example.com"}
              />
            </Field>
            <Button type="submit" size="lg" block loading={pending} loadingLabel="Sending your reset link…">
              Send reset link
            </Button>
          </form>
        )}
      </div>
    </>
  );
}

export function ResetForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState<FormState, FormData>(updatePassword, undefined);
  return (
    <form action={action} className="space-y-5">
      {/* the reset link signed the account in at its own door: team or customer */}
      <input type="hidden" name="door" value={params.get("door") === "team" ? "team" : "customer"} />
      {state?.error && <Alert>{state.error}</Alert>}
      <Field label="New password" htmlFor="password" hint="At least 8 characters.">
        <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm">
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required minLength={8} />
      </Field>
      <Button type="submit" size="lg" block loading={pending} loadingLabel="Saving your new password…">
        Save password
      </Button>
    </form>
  );
}
