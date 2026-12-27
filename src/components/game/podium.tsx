import { Crown } from "lucide-react";
import { useEffect, useRef } from "react";

import { LANGUAGES, TOTAL_QUESTIONS } from "@/lib/game-rules";
import type { Standing } from "@/lib/game-types";
import { cn } from "@/lib/utils";

const PLACES = [
  { rank: 2, step: "h-28 sm:h-36", delay: 1300, word: "Second" },
  { rank: 1, step: "h-40 sm:h-56", delay: 2500, word: "Winner" },
  { rank: 3, step: "h-20 sm:h-24", delay: 300, word: "Third" },
];

export function Podium({ rows }: { rows: Standing[] }) {
  const winner = rows[0];
  return (
    <div className="relative">
      <Confetti delay={2700} />
      <div className="mx-auto grid max-w-3xl grid-cols-3 items-end gap-2 sm:gap-5">
        {PLACES.map(({ rank, step, delay, word }) => {
          const r = rows[rank - 1];
          if (!r) return <div key={rank} />;
          return (
            <div key={rank} className="min-w-0 animate-rise" style={{ animationDelay: `${delay}ms` }}>
              <div
                className={cn(
                  "mx-auto mb-3 animate-flip-in rounded-lg bg-paper p-3 text-center text-ink shadow-stock sm:p-5",
                  rank === 1 ? "max-w-60" : "max-w-48",
                )}
                style={{ animationDelay: `${delay + 200}ms` }}
              >
                {rank === 1 && <Crown className="mx-auto mb-1 size-8 text-wine" aria-hidden="true" />}
                <p className="text-xs font-bold text-wine">{word}</p>
                <p className={cn("font-display leading-none font-black break-words", rank === 1 ? "text-2xl sm:text-4xl" : "text-xl sm:text-3xl")}>
                  {r.name}
                </p>
                <p className="mt-2 font-display text-xl leading-none font-black tabular-nums sm:text-2xl">{r.score.toLocaleString("en")}</p>
                <p className="mt-1 text-xs text-ink-soft">
                  {LANGUAGES[r.language].name}, {r.correct} of {TOTAL_QUESTIONS}
                </p>
              </div>
              <div className={cn("grid place-items-start justify-center rounded-t-lg bg-primary pt-3", step)}>
                <span className="font-display text-5xl leading-none font-black text-primary-foreground sm:text-7xl">{rank}</span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="sr-only" aria-live="polite">
        {winner ? `${winner.name} wins with ${winner.score} points.` : ""}
      </p>
    </div>
  );
}

/** Falling card confetti, drawn once. Skipped for people who prefer less motion. */
function Confetti({ delay }: { delay: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const style = getComputedStyle(document.documentElement);
    const inks = ["--paper", "--wine-bright", "--primary", "--paper-deep"].map((v) => style.getPropertyValue(v));
    let frame = 0;
    const wait = setTimeout(() => {
      const w = (canvas.width = window.innerWidth);
      const h = (canvas.height = window.innerHeight);
      const bits = Array.from({ length: 150 }, () => ({
        x: Math.random() * w,
        y: -Math.random() * h * 0.7 - 20,
        vx: (Math.random() - 0.5) * 1.6,
        vy: 2.5 + Math.random() * 3.5,
        turn: Math.random() * 6,
        spin: (Math.random() - 0.5) * 0.2,
        size: 7 + Math.random() * 7,
        ink: inks[Math.floor(Math.random() * inks.length)] ?? "white",
      }));
      const draw = () => {
        ctx.clearRect(0, 0, w, h);
        let alive = false;
        for (const b of bits) {
          b.x += b.vx;
          b.y += b.vy;
          b.turn += b.spin;
          if (b.y > h + 20) continue;
          alive = true;
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.turn);
          ctx.scale(Math.cos(b.turn * 2), 1);
          ctx.fillStyle = b.ink;
          ctx.fillRect(-b.size / 2, -b.size * 0.7, b.size, b.size * 1.4);
          ctx.restore();
        }
        if (alive) frame = requestAnimationFrame(draw);
        else ctx.clearRect(0, 0, w, h);
      };
      draw();
    }, delay);
    return () => {
      clearTimeout(wait);
      cancelAnimationFrame(frame);
    };
  }, [delay]);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-40 size-full" aria-hidden="true" />;
}
