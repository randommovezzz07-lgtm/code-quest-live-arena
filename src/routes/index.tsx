import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, RotateCw } from "lucide-react";
import { useRef, useState, type FormEvent, type PointerEvent } from "react";

import { SiteHeader } from "@/components/brand";
import { CodeBlock } from "@/components/code-block";
import { DECK_ART, JOKER_ART } from "@/components/deck-art";
import { CodeInput } from "@/components/game/code-input";
import { Button } from "@/components/ui/button";
import { DECK_KEYS, DECKS, type Deck, type Language } from "@/lib/game-rules";
import { cn } from "@/lib/utils";

const title = "Mystery Output, a live multiplayer coding quiz";
const description =
  "Join a room with a code and play 28 timed cards in SQL, Python, C or Java. Guess outputs, bust bugs and race the live leaderboard.";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const SAMPLES: Record<Deck, { language: Language; code: string; ask: string; answer: string }> = {
  output: {
    language: "java",
    code: 'System.out.println(\n  1 + 2 + "3"\n);',
    ask: "What does it print?",
    answer: "33. The sum happens first, then the text joins on.",
  },
  bug: {
    language: "c",
    code: 'int x = 3;\nif (x = 5)\n  printf("five");',
    ask: "Why does it print five?",
    answer: "A single = stores 5 in x instead of comparing.",
  },
  detective: {
    language: "python",
    code: "def f(s):\n  return s == s[::-1]",
    ask: "What does f check?",
    answer: "Whether s reads the same backwards.",
  },
  reverse: {
    language: "sql",
    code: "SELECT ____ FROM sales;\n-- rows: 20, 30, 40\n-- result: 90",
    ask: "What fills the blank?",
    answer: "SUM(amount).",
  },
};

function Home() {
  return (
    <div className="min-h-screen overflow-x-clip">
      <SiteHeader>
        <Button asChild variant="ghost">
          <Link to="/admin">Admin login</Link>
        </Button>
      </SiteHeader>
      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-6 pb-20 sm:px-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:pt-10">
          <div>
            <h1 className="font-display text-[clamp(4.5rem,15vw,11.5rem)] leading-[0.8] font-black uppercase">
              Mystery
              <br />
              Output
            </h1>
            <p className="mt-8 max-w-xl text-xl text-pretty">
              A live coding quiz played like a card game. Everyone in the room gets the same card at the same moment, and
              thirty seconds to read it.
            </p>
            <JoinStrip />
          </div>
          <HeroCards />
        </section>

        <section className="bg-card py-20" aria-labelledby="decks">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 id="decks" className="font-display text-5xl font-black uppercase sm:text-6xl">
              Four decks, seven cards each
            </h2>
            <p className="mt-3 mb-10 text-lg text-muted-foreground">Turn one over to try a card.</p>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {DECK_KEYS.map((d) => (
                <FlipCard key={d} deck={d} />
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-x-16 gap-y-10 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <h2 className="font-display text-5xl leading-[0.95] font-black uppercase sm:text-6xl">How the points fall</h2>
          <dl className="divide-y divide-border text-lg">
            {[
              ["Solve a card", "100 points for easy, 200 for moderate, 300 for hard."],
              ["Be quick", "Up to half as much again, shrinking as the 30 seconds run down."],
              ["Keep going", "Each solve in a row adds another tenth, up to half."],
              ["Play the Joker", "One per deck. It removes two wrong answers and gives a hint, but the speed bonus is gone."],
            ].map(([k, v]) => (
              <div key={k} className="grid gap-1 py-4 first:pt-0 sm:grid-cols-[11rem_1fr]">
                <dt className="font-bold">{k}</dt>
                <dd className="text-muted-foreground">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-4 px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <p>Mystery Output</p>
          <nav className="flex gap-6">
            <Link to="/play" className="hover:text-foreground">
              Player login
            </Link>
            <Link to="/admin" className="hover:text-foreground">
              Admin login
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function JoinStrip() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const go = (e: FormEvent) => {
    e.preventDefault();
    void navigate({ to: "/play", search: code ? { code } : {} });
  };
  return (
    <form onSubmit={go} className="mt-8">
      <label htmlFor="home-code" className="mb-2 block font-bold">
        Got a join code?
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <CodeInput id="home-code" value={code} onChange={setCode} />
        <Button type="submit" size="xl" className="h-14 sm:h-16">
          Join the game <ArrowRight />
        </Button>
      </div>
    </form>
  );
}

function HeroCards() {
  const ref = useRef<HTMLDivElement>(null);
  const tilt = (e: PointerEvent) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || e.pointerType !== "mouse") return;
    ref.current?.style.setProperty("--tx", `${((e.clientX - box.left) / box.width - 0.5) * 16}deg`);
    ref.current?.style.setProperty("--ty", `${((e.clientY - box.top) / box.height - 0.5) * -14}deg`);
  };
  const rest = () => {
    ref.current?.style.setProperty("--tx", "0deg");
    ref.current?.style.setProperty("--ty", "0deg");
  };
  return (
    <div
      ref={ref}
      onPointerMove={tilt}
      onPointerLeave={rest}
      className="group relative mx-auto aspect-[2/3] w-[min(62vw,23rem)] [perspective:1100px]"
    >
      {[
        "-rotate-[16deg] -translate-x-[24%] group-hover:-rotate-[22deg] group-hover:-translate-x-[34%]",
        "-rotate-[8deg] -translate-x-[12%] group-hover:-rotate-[11deg] group-hover:-translate-x-[17%]",
        "rotate-[8deg] translate-x-[12%] group-hover:rotate-[11deg] group-hover:translate-x-[17%]",
        "rotate-[16deg] translate-x-[24%] group-hover:rotate-[22deg] group-hover:translate-x-[34%]",
      ].map((pose, i) => (
        <div key={i} className="absolute inset-0 animate-deal" style={{ animationDelay: `${i * 90}ms` }}>
          <div className={cn("card-back size-full origin-bottom rounded-2xl transition-transform duration-500", pose)} />
        </div>
      ))}
      <div className="absolute inset-0 animate-deal [animation-delay:380ms]">
        <img
          src={JOKER_ART}
          alt="The Joker card: a masked jester with a finger to its lips"
          width={640}
          height={960}
          fetchPriority="high"
          className="size-full rounded-2xl object-cover shadow-stock ring-4 ring-paper transition-transform duration-200 ease-out [transform:rotateY(var(--tx,0deg))_rotateX(var(--ty,0deg))]"
        />
      </div>
    </div>
  );
}

function FlipCard({ deck }: { deck: Deck }) {
  const [open, setOpen] = useState(false);
  const s = SAMPLES[deck];
  return (
    <div className="flip-scene mx-auto aspect-[2/3] w-full max-w-80">
      <div className={cn("flip-inner relative size-full", open && "[transform:rotateY(180deg)]")}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          tabIndex={open ? -1 : 0}
          aria-hidden={open}
          className="group flip-face absolute inset-0 overflow-hidden rounded-xl bg-paper text-left text-ink shadow-stock focus-visible:outline-hidden focus-visible:ring-4 focus-visible:ring-wine-bright"
        >
          <img
            src={DECK_ART[deck]}
            alt=""
            width={640}
            height={960}
            loading="lazy"
            className="size-full object-cover object-top pb-24 transition-transform duration-500 group-hover:scale-[1.04]"
          />
          <span className="absolute inset-x-0 bottom-0 bg-paper px-4 pt-3 pb-4">
            <span className="block font-display text-3xl leading-none font-black text-wine uppercase">{DECKS[deck].name}</span>
            <span className="mt-1.5 block text-sm leading-snug">{DECKS[deck].task}</span>
          </span>
        </button>
        <div
          inert={!open}
          className="flip-face absolute inset-0 flex [transform:rotateY(180deg)] flex-col rounded-xl bg-paper p-4 text-ink shadow-stock"
        >
          <p className="font-display text-2xl leading-none font-black text-wine uppercase">{DECKS[deck].name}</p>
          <p className="mt-3 mb-3 text-lg leading-snug font-bold">{s.ask}</p>
          <CodeBlock code={s.code} language={s.language} className="p-3 text-[0.8rem]" />
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer rounded-sm font-bold text-wine focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-wine-bright">
              Show the answer
            </summary>
            <p className="mt-2 text-base leading-snug">{s.answer}</p>
          </details>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-auto flex items-center gap-2 self-start rounded-sm py-1 text-sm font-bold focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-wine-bright"
          >
            <RotateCw className="size-4" /> Turn it back
          </button>
        </div>
      </div>
    </div>
  );
}
