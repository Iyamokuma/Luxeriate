import { redirect } from "next/navigation";

/** "Register only" is a choice inside Join us now. */
export default function RegisterPage() {
  redirect("/join");
}
