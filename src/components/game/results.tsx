import { Link } from "@tanstack/react-router";

import { AchievementGrid } from "@/components/game/achievements";
import { Podium } from "@/components/game/podium";
import { Progress } from "@/components/game/progress";
import { Standings } from "@/components/game/standings";
import { Button } from "@/components/ui/button";
import { TOTAL_QUESTIONS } from "@/lib/game-rules";
import type { PlayerView } from "@/lib/game-types";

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
      <div className="mt-12 text-center">
        <Button asChild variant="paper" size="xl">
          <Link to="/play">Join another room</Link>
        </Button>
      </div>
    </div>
  );
}
