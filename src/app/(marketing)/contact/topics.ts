/** What a contact message is about; the keys are stored with each message. */
export const CONTACT_TOPICS = [
  { value: "packages", label: "Packages" },
  { value: "payments", label: "Payments" },
  { value: "delivery", label: "Collection or delivery" },
  { value: "account", label: "My account" },
  { value: "general", label: "Something else" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["value"];

export const topicLabel = (v: string) => CONTACT_TOPICS.find((t) => t.value === v)?.label ?? "Something else";
