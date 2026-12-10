import type { Metadata } from "next";
import { Suspense } from "react";
import { Inbox, Mail, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/admin/page-header";
import { ListSkeleton } from "@/components/admin/skeletons";
import { SegmentFilter } from "@/components/admin/url-controls";
import { MessageHandledButton } from "@/components/admin/message-actions";
import { requireStaff } from "@/lib/auth";
import { formatDateTime, relativeTime, whatsappLink } from "@/lib/format";
import { firstParam } from "@/lib/utils";
import { topicLabel } from "@/app/(marketing)/contact/topics";

export const metadata: Metadata = { title: "Messages" };

type Message = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  topic: string;
  message: string;
  user_id: string | null;
  emailed: boolean;
  handled_at: string | null;
  created_at: string;
};

export default function MessagesPage(props: PageProps<"/admin/messages">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <MessagesContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function MessagesContent({ searchParams }: { searchParams: PageProps<"/admin/messages">["searchParams"] }) {
  const sp = await searchParams;
  const session = await requireStaff("customers.view");
  const view = firstParam(sp.view) ?? "";
  const { data, error } = await session.supabase.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(300);
  const all = (data ?? []) as Message[];
  const open = all.filter((m) => !m.handled_at);
  const rows = view === "handled" ? all.filter((m) => m.handled_at) : view === "all" ? all : open;

  return (
    <div className="space-y-6">
      <PageHeader title="Messages" description="What people send through the contact form on the website. Each one is also emailed to the business inbox." />
      <SegmentFilter
        param="view"
        options={[
          { value: "", label: "To answer", count: open.length },
          { value: "handled", label: "Handled", count: all.length - open.length },
          { value: "all", label: "All", count: all.length },
        ]}
      />
      {error ? (
        <Card>
          <EmptyState icon={<Inbox />} title="Messages aren't switched on yet" description="They appear here once the latest database update is applied." />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Inbox />}
            title={view === "" ? "Nothing to answer" : "No messages here"}
            description={view === "" ? "New messages from the contact form show up here." : "Messages you mark as handled show up here."}
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {rows.map((m) => (
            <li key={m.id}>
              <Card className="p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="text-[1.0625rem] font-semibold text-ink-900">{m.full_name}</span>
                      <Badge size="sm" tone="forest">
                        {topicLabel(m.topic)}
                      </Badge>
                      {m.user_id && <Badge size="sm">Customer</Badge>}
                      {m.handled_at && (
                        <Badge size="sm" tone="neutral">
                          Handled
                        </Badge>
                      )}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-500">
                      <a href={`mailto:${m.email}?subject=${encodeURIComponent("Re: your message to Luxuriate")}`} className="inline-flex items-center gap-1.5 hover:text-forest-700">
                        <Mail className="size-3.5" /> {m.email}
                      </a>
                      {m.phone && (
                        <>
                          <a href={`tel:${m.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1.5 hover:text-forest-700">
                            <Phone className="size-3.5" /> {m.phone}
                          </a>
                          <a href={whatsappLink(m.phone)} target="_blank" rel="noreferrer" className="font-medium text-forest-700 hover:underline">
                            WhatsApp
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                  <p className="text-sm text-ink-400" title={formatDateTime(m.created_at)}>
                    {relativeTime(m.created_at)}
                  </p>
                </div>
                <p className="mt-4 whitespace-pre-wrap rounded-2xl bg-sand/60 px-4 py-3 text-[0.9375rem] leading-relaxed text-ink-800">{m.message}</p>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-ink-400">{m.emailed ? "Also sent to the business inbox" : "Not emailed; answer it from here"}</p>
                  <MessageHandledButton id={m.id} handled={Boolean(m.handled_at)} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
