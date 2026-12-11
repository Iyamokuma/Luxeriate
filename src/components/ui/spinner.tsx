import { ARCS, MARK_SQUARE, crescentPath } from "@/lib/brand/logo-geometry";
import { cn } from "@/lib/utils";

const ARCS_D = ARCS.map(crescentPath).join("");
const VIEW = `${MARK_SQUARE.x} ${MARK_SQUARE.y} ${MARK_SQUARE.size} ${MARK_SQUARE.size}`;

/** The two arcs of the Luxuriate mark, turning: the app's small spinner. */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("size-4 animate-spin [animation-duration:0.9s]", className)} viewBox={VIEW} aria-hidden>
      <circle cx={758.5} cy={381} r={300} fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth={34} />
      <path fill="currentColor" d={ARCS_D} />
    </svg>
  );
}
