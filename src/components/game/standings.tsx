import { Award } from "lucide-react";

import { LANGUAGES } from "@/lib/game-rules";
import type { Standing } from "@/lib/game-types";
import { cn } from "@/lib/utils";

const ROW = 48;

/** Rows slide to their new place when the order changes. */
export function Standings({
  rows,
  meId,
  limit,
  className,
}: {
  rows: Standing[];
  meId?: string;
  limit?: number;
  className?: string;
}) {
  const top = limit ? rows.slice(0, limit) : rows;
  const me = meId ? rows.find((r) => r.id === meId) : undefined;
  const shown = me && !top.includes(me) ? [...top.slice(0, -1), me] : top;
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No players yet.</p>;
  return (
    <ol className={cn("relative", className)} style={{ height: shown.length * ROW }}>
      {[...shown]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((r) => (
          <li
            key={r.id}
            className={cn(
              "absolute inset-x-0 grid h-11 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-3 transition-transform duration-700 ease-out",
              r.id === meId ? "bg-paper text-ink" : "bg-secondary",
            )}
            style={{ transform: `translateY(${shown.indexOf(r) * ROW}px)` }}
          >
            <span className="font-display text-xl font-black tabular-nums">{r.rank}</span>
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="truncate font-bold">{r.name}</span>
              <span className={cn("shrink-0 text-xs", r.id === meId ? "text-ink-soft" : "text-muted-foreground")}>
                {LANGUAGES[r.language].name}
              </span>
              {r.achievements > 0 && (
                <span className="flex shrink-0 items-center gap-0.5 self-center text-xs" title={`${r.achievements} achievements`}>
                  <Award className="size-3.5" aria-hidden="true" />
                  {r.achievements}
                </span>
              )}
            </span>
            <span className="font-display text-xl font-black tabular-nums">{r.score.toLocaleString("en")}</span>
          </li>
        ))}
    </ol>
  );
}
