import { DECK_ART } from "@/components/deck-art";
import { DECKS, PER_DECK, type Segment, deckAt } from "@/lib/game-rules";

/** The moments between questions: the opening count and each new deck. */
export function Stage({ segment, leftMs }: { segment: Segment; leftMs: number }) {
  const seconds = Math.ceil(leftMs / 1000);
  if (segment.phase === "countdown")
    return (
      <div className="grid min-h-[60vh] place-items-center text-center">
        <div>
          <p className="text-lg text-muted-foreground">The cards are dealt. Get ready.</p>
          <p key={seconds} className="animate-pop font-display text-[14rem] leading-none font-black tabular-nums">
            {seconds}
          </p>
        </div>
      </div>
    );
  const deck = deckAt(segment.position);
  return (
    <div className="mx-auto grid min-h-[60vh] max-w-4xl items-center gap-8 md:grid-cols-[minmax(0,18rem)_1fr]">
      <img
        src={DECK_ART[deck]}
        alt=""
        width={640}
        height={960}
        className="mx-auto w-48 animate-flip-in rounded-xl shadow-stock md:w-full"
      />
      <div className="animate-rise text-center [animation-delay:200ms] md:text-left">
        <p className="text-muted-foreground">Deck {segment.position / PER_DECK + 1} of 4, {PER_DECK} questions</p>
        <h1 className="mt-2 font-display text-6xl leading-[0.9] font-black uppercase sm:text-8xl">{DECKS[deck].name}</h1>
        <p className="mt-4 text-xl text-balance">{DECKS[deck].task}</p>
        <p className="mt-6 font-bold tabular-nums">First card in {seconds}</p>
      </div>
    </div>
  );
}
