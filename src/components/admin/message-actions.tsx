"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setMessageHandled } from "@/app/admin/actions/messages";

export function MessageHandledButton({ id, handled }: { id: string; handled: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant={handled ? "ghost" : "secondary"}
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await setMessageHandled(id, !handled);
          if (!r.ok) toast.error(r.error);
        })
      }
    >
      {handled ? <RotateCcw /> : <Check />} {handled ? "Reopen" : "Mark as handled"}
    </Button>
  );
}
