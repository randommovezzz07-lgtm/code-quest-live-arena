import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { LanguagePicker } from "@/components/game/language-picker";
import { setLanguage } from "@/lib/game.functions";
import { LANGUAGES, type Language } from "@/lib/game-rules";
import type { PlayerView } from "@/lib/game-types";
import { cn } from "@/lib/utils";

export function Lobby({ view, token, refresh }: { view: PlayerView; token: string; refresh: () => void }) {
  const change = useServerFn(setLanguage);
  const swap = useMutation({
    mutationFn: (language: Language) => change({ data: { token, language } }),
    onSuccess: (r) => {
      if (!r.ok) toast.error(r.reason);
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <section>
        <h1 className="font-display text-5xl leading-[0.9] font-black uppercase sm:text-7xl">
          You're in, <span className="break-words text-wine-bright">{view.me.name}</span>
        </h1>
        <p className="mt-4 max-w-prose text-lg">
          The game starts when your host presses start. Keep this page open, and everyone gets the first card together.
        </p>
        <h2 className="mt-10 mb-3 text-lg font-bold">
          {view.standings.length === 1 ? "1 player at the table" : `${view.standings.length} players at the table`}
        </h2>
        <ul className="flex flex-wrap gap-2.5">
          {view.standings.map((p) => (
            <li
              key={p.id}
              className={cn(
                "max-w-full animate-deal rounded-md px-3.5 py-2",
                p.id === view.me.id ? "bg-paper text-ink" : "bg-secondary",
              )}
            >
              <span className="block truncate font-bold">{p.name}</span>
              <span className={cn("text-xs", p.id === view.me.id ? "text-ink-soft" : "text-muted-foreground")}>
                {LANGUAGES[p.language].name}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="mb-1 text-lg font-bold">Your language</h2>
        <p className="mb-4 text-sm text-muted-foreground">You can switch until the game starts.</p>
        <LanguagePicker
          value={swap.isPending ? swap.variables : view.me.language}
          onChange={(l) => l !== view.me.language && swap.mutate(l)}
          columns="grid-cols-2"
        />
      </section>
    </div>
  );
}
