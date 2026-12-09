import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A plain "Log out" button for every dashboard. It posts to /auth/signout,
 * which ends only this door's session: `team` for the back office, otherwise
 * the customer's.
 */
export function LogoutButton({
  team,
  tone = "light",
  compact,
  className,
}: {
  team?: boolean;
  /** "light" for pale headers, "dark" for the night sidebar */
  tone?: "light" | "dark";
  /** icon only on small screens */
  compact?: boolean;
  className?: string;
}) {
  return (
    <form action={team ? "/auth/signout?door=team" : "/auth/signout"} method="post" className={className}>
      <button
        type="submit"
        aria-label="Log out"
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-full px-3 text-[0.8125rem] font-semibold transition",
          tone === "light"
            ? "border border-line-strong bg-white text-ink-700 hover:border-danger-100 hover:bg-danger-50 hover:text-danger-700"
            : "w-full justify-center bg-white/[0.06] text-ink-200 ring-1 ring-inset ring-white/10 hover:bg-white/[0.12] hover:text-cream",
        )}
      >
        <LogOut className="size-4" />
        <span className={cn(compact && "sr-only sm:not-sr-only")}>Log out</span>
      </button>
    </form>
  );
}
