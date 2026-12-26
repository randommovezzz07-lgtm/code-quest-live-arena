import { Flag, Pause, Play, SkipForward } from "lucide-react";

import { Confirm } from "@/components/admin/confirm";
import { TimerRing } from "@/components/game/timer";
import { Button } from "@/components/ui/button";
import { DECK_KEYS, DECKS, deckAt, PER_DECK, TOTAL_QUESTIONS, type Segment } from "@/lib/game-rules";
import type { RoomMonitor } from "@/lib/game-types";
import { cn } from "@/lib/utils";

const DIFFICULTY = ["Easy", "Easy", "Easy", "Moderate", "Moderate", "Hard", "Hard"];

export function ControlDeck({
  view,
  segment,
  elapsed,
  busy,
  onAction,
}: {
  view: RoomMonitor;
  segment: Segment;
  elapsed: number;
  busy: boolean;
  onAction: (action: "pause" | "resume" | "next" | "finish") => void;
}) {
  const { phase, position } = segment;
  const paused = view.status === "paused";
  const answered = view.players.filter((p) => p.answeredNow).length;
  const last = position === TOTAL_QUESTIONS - 1;
  const line = paused
    ? "Paused. Players see the clock stopped."
    : phase === "countdown"
      ? "The game is about to begin"
      : phase === "intro"
        ? "Players are reading the deck's task"
        : phase === "reveal"
          ? "Players are seeing the answer"
          : `${answered} of ${view.players.length} have answered`;
  const skip =
    phase === "question" ? "End question" : phase === "reveal" ? (last ? "Show the winners" : "Next card") : "Skip ahead";
  return (
    <section className="rounded-xl border border-border bg-card p-5 sm:p-7" aria-label="Game controls">
      <div className="flex flex-wrap items-center gap-6">
        <TimerRing leftMs={segment.end - elapsed} totalMs={segment.end - segment.start} className="size-28" />
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="font-display text-4xl leading-none font-black uppercase sm:text-5xl">
            {phase === "countdown" ? "Get ready" : phase === "intro" ? DECKS[deckAt(position)].name : `Question ${position + 1} of ${TOTAL_QUESTIONS}`}
          </h2>
          {(phase === "question" || phase === "reveal") && (
            <p className="mt-2 font-bold">
              {DECKS[deckAt(position)].name}, {DIFFICULTY[position % PER_DECK]?.toLowerCase()}
            </p>
          )}
          <p className="mt-1 text-muted-foreground" role="status">
            {line}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {paused ? (
            <Button size="xl" disabled={busy} onClick={() => onAction("resume")}>
              <Play /> Resume
            </Button>
          ) : (
            <>
              <Button size="xl" disabled={busy} onClick={() => onAction("next")}>
                <SkipForward /> {skip}
              </Button>
              <Button size="xl" variant="secondary" disabled={busy} onClick={() => onAction("pause")}>
                <Pause /> Pause
              </Button>
            </>
          )}
          <Confirm
            title="End the game now?"
            text="The winners are announced from the points so far. You cannot continue this game afterwards."
            action="End game"
            onConfirm={() => onAction("finish")}
          >
            <Button size="xl" variant="ghost" disabled={busy}>
              <Flag /> End game
            </Button>
          </Confirm>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-4 gap-2 sm:gap-4" aria-hidden="true">
        {DECK_KEYS.map((deck, d) => (
          <div key={deck} className="min-w-0">
            <p className={cn("mb-1 hidden truncate text-xs sm:block", deckAt(position) === deck ? "font-bold" : "text-muted-foreground")}>
              {DECKS[deck].name}
            </p>
            <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
              {Array.from({ length: PER_DECK }, (_, i) => {
                const at = d * PER_DECK + i;
                const done = at < position || (at === position && phase === "reveal");
                const now = at === position && phase === "question";
                return (
                  <span
                    key={i}
                    className={cn("h-3 rounded-[2px] transition-colors duration-500", done ? "bg-paper" : now ? "bg-wine-bright" : "bg-secondary")}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
