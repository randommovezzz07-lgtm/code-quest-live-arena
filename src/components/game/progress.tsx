import { DECK_KEYS, DECKS, PER_DECK } from "@/lib/game-rules";
import type { Mark } from "@/lib/game-types";
import { cn } from "@/lib/utils";

const LOOK: Record<Mark, string> = {
  correct: "bg-solved-bright",
  wrong: "bg-wine-bright",
  missed: "bg-transparent ring-1 ring-inset ring-wine-bright",
  locked: "bg-paper",
  current: "bg-paper/50",
  upcoming: "bg-secondary",
};
const WORD: Record<Mark, string> = {
  correct: "solved",
  wrong: "wrong",
  missed: "missed",
  locked: "locked in",
  current: "now",
  upcoming: "to come",
};

export function Progress({ marks, className }: { marks: Mark[]; className?: string }) {
  const done = marks.filter((m) => m !== "upcoming" && m !== "current").length;
  const playing = marks.some((m) => m === "current" || m === "locked");
  const at = marks.filter((m) => m !== "upcoming").length - 1;
  return (
    <div className={cn("grid grid-cols-4 gap-2 sm:gap-4", className)} role="img" aria-label={`${done} of ${marks.length} questions done`}>
      {DECK_KEYS.map((deck, d) => {
        const own = marks.slice(d * PER_DECK, (d + 1) * PER_DECK);
        const active = playing && Math.floor(at / PER_DECK) === d;
        return (
          <div key={deck} className="min-w-0">
            <p className={cn("mb-1 hidden truncate text-xs sm:block", active ? "font-bold text-foreground" : "text-muted-foreground")}>
              {DECKS[deck].name}
            </p>
            <div className="grid grid-cols-8 gap-0.5 sm:gap-1">
              {own.map((m, i) => (
                <span key={i} title={WORD[m]} className={cn("h-3 rounded-[2px] transition-colors duration-500 sm:h-4", LOOK[m])} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
