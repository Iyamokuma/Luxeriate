"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { PhoneInput } from "@/components/ui/country-picker";
import { Field, Input } from "@/components/ui/input";
import { PlaceFields } from "@/components/ui/place-fields";
import { PasswordInput } from "@/app/(auth)/auth-form";
import { prettyPhone } from "@/lib/phone";
import { changePassword, updateProfile, type ProfileState } from "../actions";

type Initial = {
  full_name: string;
  phone: string;
  whatsapp: string;
  address: string;
  state: string;
  lga: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
};

export function ProfileForms({ email, initial }: { email: string; initial: Initial }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(updateProfile, undefined);
  const [pw, pwAction, pwPending] = useActionState<ProfileState, FormData>(changePassword, undefined);
  const [place, setPlace] = useState({ state: initial.state, lga: initial.lga });
  const [phones, setPhones] = useState({
    phone: prettyPhone(initial.phone),
    whatsapp: prettyPhone(initial.whatsapp),
    emergency_contact_phone: prettyPhone(initial.emergency_contact_phone),
  });
  const setPhone = (k: keyof typeof phones) => (v: string) => setPhones((p) => ({ ...p, [k]: v }));
  const fe = state?.fieldErrors ?? {};
  const pe = pw?.fieldErrors ?? {};

  useEffect(() => {
    if (state?.ok) toast.success("Your details have been saved.");
    if (state?.error) toast.error(state.error);
  }, [state]);
  useEffect(() => {
    if (pw?.ok) toast.success("Your password has been changed.");
    if (pw?.error) toast.error(pw.error);
  }, [pw]);

  return (
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <Card>
        <form
          onSubmit={(e) => {
            // not `action`, which empties the boxes after every try
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            startTransition(() => action(data));
          }}
        >
          <CardHeader>
            <CardTitle>Your details</CardTitle>
            <p className="text-sm text-ink-500">Signed in as {email}</p>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" htmlFor="full_name" error={fe.full_name} className="sm:col-span-2">
              <Input id="full_name" name="full_name" defaultValue={initial.full_name} aria-invalid={!!fe.full_name} />
            </Field>
            <Field label="Phone number" htmlFor="phone" error={fe.phone}>
              <PhoneInput id="phone" name="phone" value={phones.phone} onChange={setPhone("phone")} invalid={!!fe.phone} />
            </Field>
            <Field label="WhatsApp number" htmlFor="whatsapp" error={fe.whatsapp}>
              <PhoneInput id="whatsapp" name="whatsapp" value={phones.whatsapp} onChange={setPhone("whatsapp")} invalid={!!fe.whatsapp} />
            </Field>
            <Field label="Home address" htmlFor="address" error={fe.address} className="sm:col-span-2">
              <Input id="address" name="address" defaultValue={initial.address} aria-invalid={!!fe.address} />
            </Field>
            <PlaceFields state={place.state} lga={place.lga} onChange={(next) => setPlace((p) => ({ ...p, ...next }))} errors={fe} named />
            <Field label="Emergency contact name" htmlFor="emergency_contact_name" error={fe.emergency_contact_name}>
              <Input id="emergency_contact_name" name="emergency_contact_name" defaultValue={initial.emergency_contact_name} />
            </Field>
            <Field label="Emergency contact phone" htmlFor="emergency_contact_phone" error={fe.emergency_contact_phone}>
              <PhoneInput id="emergency_contact_phone" name="emergency_contact_phone" value={phones.emergency_contact_phone} onChange={setPhone("emergency_contact_phone")} invalid={!!fe.emergency_contact_phone} />
            </Field>
          </CardContent>
          <CardFooter className="justify-end">
            <Button type="submit" loading={pending}>
              Save changes
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Card className="self-start">
        <form action={pwAction}>
          <CardHeader>
            <CardTitle>Change password</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Current password" htmlFor="current" error={pe.current}>
              <PasswordInput id="current" name="current" autoComplete="current-password" />
            </Field>
            <Field label="New password" htmlFor="password" error={pe.password}>
              <PasswordInput id="password" name="password" autoComplete="new-password" />
            </Field>
            <Field label="Confirm new password" htmlFor="confirm" error={pe.confirm}>
              <PasswordInput id="confirm" name="confirm" autoComplete="new-password" />
            </Field>
          </CardContent>
          <CardFooter className="justify-end">
            <Button type="submit" variant="secondary" loading={pwPending}>
              Update password
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
