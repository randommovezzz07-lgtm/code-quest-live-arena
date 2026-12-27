import { Check, Lock, X } from "lucide-react";
import { useEffect } from "react";

import { CodeBlock } from "@/components/code-block";
import { JOKER_ART } from "@/components/deck-art";
import { DECKS, PER_DECK, type Language } from "@/lib/game-rules";
import type { QuestionView } from "@/lib/game-types";
import { cn } from "@/lib/utils";

const LETTERS = ["A", "B", "C", "D"];
const PIPS = { easy: 1, moderate: 2, hard: 3 };

export function QuestionCard({
  question: q,
  language,
  picked,
  open,
  onPick,
}: {
  question: QuestionView;
  language: Language;
  picked: number | null;
  open: boolean;
  onPick: (choice: number) => void;
}) {
  const canPick = open && picked === null && !q.solution;
  useEffect(() => {
    if (!canPick) return;
    const press = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toUpperCase();
      const i = "ABCD".includes(k) && k.length === 1 ? "ABCD".indexOf(k) : ["1", "2", "3", "4"].indexOf(k);
      if (i >= 0 && !q.joker.removed.includes(i)) onPick(i);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [canPick, onPick, q.joker.removed]);

  return (
    <div>
      <article className="animate-deal rounded-xl bg-paper p-4 text-ink shadow-stock sm:p-7">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="font-display text-2xl font-black text-wine uppercase">{DECKS[q.deck].name}</p>
          <div className="flex items-center gap-4 text-sm font-bold">
            <span className="flex items-center gap-1.5 capitalize">
              {q.difficulty}
              <span className="flex gap-0.5" aria-hidden="true">
                {[1, 2, 3].map((n) => (
                  <span key={n} className={cn("size-2 rotate-45", n <= PIPS[q.difficulty] ? "bg-wine" : "bg-paper-deep")} />
                ))}
              </span>
            </span>
            <span className="tabular-nums">
              {(q.position % PER_DECK) + 1} of {PER_DECK}
            </span>
          </div>
        </header>
        <h1 className="mt-4 text-xl leading-snug font-bold text-pretty sm:text-2xl">{q.prompt}</h1>
        <CodeBlock code={q.code} language={language} className="mt-4 max-h-[46vh]" />
        {q.joker.hint && (
          <p className="mt-4 animate-rise rounded-md bg-wine px-4 py-3 text-primary-foreground">
            <span className="font-bold">Joker: </span>
            {q.joker.hint}
          </p>
        )}
      </article>

      <div className="mt-4 grid gap-3 sm:grid-cols-2" role="group" aria-label="Answers">
        {q.options.map((text, i) => {
          const removed = q.joker.removed.includes(i);
          const chosen = picked === i;
          const right = q.solution?.correct === i;
          const wrong = q.solution && chosen && !right;
          return (
            <button
              key={i}
              type="button"
              disabled={!canPick || removed}
              onClick={() => onPick(i)}
              aria-pressed={chosen}
              style={{ animationDelay: `${120 + i * 70}ms` }}
              className={cn(
                "grid min-h-16 animate-deal grid-cols-[2rem_minmax(0,1fr)_1.5rem] items-center gap-3 rounded-lg bg-paper px-4 py-3 text-left text-ink shadow-stock transition-[translate,background-color,color,opacity] duration-200 focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-wine-bright",
                canPick && !removed && "hover:-translate-y-1.5 hover:bg-primary-foreground",
                chosen && !q.solution && "-translate-y-1 bg-wine text-primary-foreground",
                picked !== null && !chosen && !q.solution && "opacity-55",
                removed && "opacity-25",
                q.solution && !right && !wrong && "opacity-45",
                right && "bg-solved text-primary-foreground",
                wrong && "animate-shake bg-destructive text-destructive-foreground",
              )}
            >
              <span className="font-display text-3xl leading-none font-black">{LETTERS[i]}</span>
              <span
                className={cn(
                  "text-base leading-snug break-words whitespace-pre-wrap",
                  q.optionsAreCode ? "font-mono text-[0.92rem]" : "font-medium",
                  removed && "line-through",
                )}
              >
                {text}
                {right && <span className="sr-only"> (correct answer)</span>}
                {wrong && <span className="sr-only"> (your answer, wrong)</span>}
              </span>
              {right ? <Check className="size-6" /> : wrong ? <X className="size-6" /> : chosen ? <Lock className="size-5" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function JokerCard({
  state,
  disabled,
  pending,
  onPlay,
}: {
  state: "ready" | "here" | "spent";
  disabled: boolean;
  pending: boolean;
  onPlay: () => void;
}) {
  const text =
    state === "ready"
      ? "Removes two wrong answers and gives a hint. No speed bonus on this question."
      : state === "here"
        ? "Played on this question."
        : "Already played. The next deck brings a new one.";
  return (
    <button
      type="button"
      onClick={onPlay}
      disabled={state !== "ready" || disabled || pending}
      className={cn(
        "group grid w-full grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-4 rounded-lg border border-border bg-card p-3 text-left transition-[translate,background-color] duration-200 focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring enabled:hover:-translate-y-1 enabled:hover:bg-accent",
        state === "spent" && "opacity-50",
      )}
    >
      <img
        src={JOKER_ART}
        alt=""
        width={640}
        height={960}
        className={cn(
          "w-full rounded-md ring-2 ring-paper transition-transform duration-300 group-enabled:group-hover:-rotate-6",
          state === "spent" && "grayscale",
        )}
      />
      <span>
        <span className="block font-display text-2xl leading-none font-black uppercase">
          {pending ? "Playing" : state === "ready" ? "Play the Joker" : "Joker"}
        </span>
        <span className="mt-1.5 block text-sm text-muted-foreground">{text}</span>
      </span>
    </button>
  );
}
