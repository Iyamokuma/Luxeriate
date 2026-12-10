import "server-only";
import type { Session } from "@/lib/auth";

/** What the sign-up form pre-fills for someone who is already signed in. */
export function accountFromSession(session: Session | null) {
  const p = session?.profile;
  if (!session || !p) return null;
  return {
    full_name: p.full_name,
    email: session.email,
    phone: p.phone ?? "",
    whatsapp: p.whatsapp ?? "",
    address: p.address ?? "",
    state: p.state ?? "",
    lga: p.lga ?? "",
    emergency_contact_name: p.emergency_contact_name ?? "",
    emergency_contact_phone: p.emergency_contact_phone ?? "",
    preferred_collection_point_id: p.preferred_collection_point_id ?? null,
    preferred_delivery_state: p.preferred_delivery_state ?? null,
  };
}
