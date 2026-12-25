import { cn } from "@/lib/utils";

export function TimerRing({
  leftMs,
  totalMs,
  className,
  label = "seconds left",
}: {
  leftMs: number;
  totalMs: number;
  className?: string;
  label?: string;
}) {
  const share = Math.min(1, Math.max(0, leftMs / totalMs));
  const seconds = Math.ceil(leftMs / 1000);
  const hurry = totalMs >= 20_000 && seconds <= 5;
  return (
    <div className={cn("relative grid size-32 place-items-center", className)} role="timer" aria-label={`${seconds} ${label}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r="44" className="fill-none stroke-secondary" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r="44"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - share}
          className={cn("fill-none transition-[stroke] duration-300", hurry ? "stroke-wine-bright" : "stroke-paper")}
          strokeWidth="8"
        />
      </svg>
      <span
        key={hurry ? seconds : "calm"}
        className={cn("font-display text-[2.75em] leading-none font-black tabular-nums", hurry && "animate-pop text-wine-bright")}
      >
        {seconds}
      </span>
    </div>
  );
}
