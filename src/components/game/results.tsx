import { Link } from "@tanstack/react-router";
import { Check, X } from "lucide-react";

import { CodeBlock } from "@/components/code-block";
import { AchievementGrid } from "@/components/game/achievements";
import { Podium } from "@/components/game/podium";
import { Progress } from "@/components/game/progress";
import { Standings } from "@/components/game/standings";
import { Button } from "@/components/ui/button";
import { DECK_KEYS, DECKS, deckAt, PER_DECK, TOTAL_QUESTIONS, type Language } from "@/lib/game-rules";
import type { PlayerView, ReviewItem } from "@/lib/game-types";
import { cn } from "@/lib/utils";

export function Results({ view }: { view: PlayerView }) {
  const mine = view.standings.find((s) => s.id === view.me.id);
  const winner = view.standings[0];
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-center font-display text-5xl leading-[0.9] font-black uppercase sm:text-7xl">
        {winner?.id === view.me.id ? "You win the table" : "The final reveal"}
      </h1>
      <p className="mt-3 mb-10 text-center text-lg text-muted-foreground">{view.room.name}</p>
      <Podium rows={view.standings} />

      <div className="mt-14 grid gap-12 lg:grid-cols-2">
        <section>
          <h2 className="mb-4 font-display text-3xl font-black uppercase">Leaderboard</h2>
          <Standings rows={view.standings} meId={view.me.id} />
        </section>
        <section>
          <h2 className="mb-4 font-display text-3xl font-black uppercase">Your game</h2>
          <dl className="mb-6 grid grid-cols-3 gap-2">
            {[
              ["Place", mine ? `${mine.rank} of ${view.standings.length}` : "None"],
              ["Points", view.me.score.toLocaleString("en")],
              ["Solved", `${view.me.correct} of ${TOTAL_QUESTIONS}`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-secondary p-3">
                <dt className="text-sm text-muted-foreground">{k}</dt>
                <dd className="font-display text-2xl leading-tight font-black tabular-nums sm:text-3xl">{v}</dd>
              </div>
            ))}
          </dl>
          <Progress marks={view.marks} className="mb-8" />
          <h3 className="mb-3 text-lg font-bold">Achievements</h3>
          <AchievementGrid earned={view.achievements.map((a) => a.key)} />
        </section>
      </div>
      {view.review && view.review.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-3xl font-black uppercase">Correct answers</h2>
          <p className="mt-1 mb-6 text-muted-foreground">Open a question to see your answer and the right one.</p>
          <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-2">
            {DECK_KEYS.map((deck) => {
              const items = view.review?.filter((r) => deckAt(r.position) === deck) ?? [];
              return (
                items.length > 0 && (
                  <div key={deck} className="min-w-0">
                    <h3 className="mb-2 text-lg font-bold">{DECKS[deck].name}</h3>
                    <ul className="divide-y divide-border border-y border-border">
                      {items.map((r) => (
                        <Reviewed key={r.position} item={r} language={view.me.language} />
                      ))}
                    </ul>
                  </div>
                )
              );
            })}
          </div>
        </section>
      )}
      <div className="mt-12 text-center">
        <Button asChild variant="paper" size="xl">
          <Link to="/play">Join another room</Link>
        </Button>
      </div>
    </div>
  );
}

function Reviewed({ item: r, language }: { item: ReviewItem; language: Language }) {
  const text = cn("break-words whitespace-pre-wrap", r.optionsAreCode ? "font-mono text-[0.92rem]" : "font-medium");
  return (
    <li>
      <details>
        <summary className="grid cursor-pointer grid-cols-[1.5rem_1.25rem_minmax(0,1fr)_auto] items-center gap-2 rounded-sm py-3 focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring">
          <span className="font-display text-lg font-black tabular-nums">{(r.position % PER_DECK) + 1}</span>
          {r.solved ? (
            <Check className="size-5 text-solved-bright" aria-label="Solved" />
          ) : (
            <X className="size-5 text-wine-bright" aria-label={r.chosen === null ? "Not answered" : "Wrong"} />
          )}
          <span className="truncate">{r.prompt}</span>
          <span className="text-sm text-muted-foreground tabular-nums">+{r.points}</span>
        </summary>
        <div className="pb-5">
          <p className="mb-3 font-bold text-pretty">{r.prompt}</p>
          <CodeBlock code={r.code} language={language} />
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">Your answer</dt>
            <dd className={r.chosen === null ? "text-muted-foreground" : text}>{r.chosen ?? "None, time ran out"}</dd>
            <dt className="text-muted-foreground">Correct answer</dt>
            <dd className={cn(text, "text-solved-bright")}>{r.correct}</dd>
          </dl>
          <p className="mt-3 text-pretty">{r.explanation}</p>
        </div>
      </details>
    </li>
  );
}
