import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";

import { AdminLink, BackHome, SiteHeader } from "@/components/brand";
import { CodeInput } from "@/components/game/code-input";
import { LanguagePicker } from "@/components/game/language-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getPlayerState, joinGame } from "@/lib/game.functions";
import { normalizeCode, normalizeRoll, ROLL_NUMBER, TOTAL_QUESTIONS, type Language } from "@/lib/game-rules";
import { dropSeat, lastSeat, saveSeat, type Seat } from "@/lib/player-session";

const title = "Player login | Mystery Output";
const description = "Enter your roll number and the join code from your host, pick a language and take a seat.";

export const Route = createFileRoute("/play")({
  validateSearch: z.object({ code: z.union([z.string(), z.number()]).transform(String).optional() }),
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Play,
});

function Play() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const join = useServerFn(joinGame);
  const check = useServerFn(getPlayerState);
  const [rollNumber, setRollNumber] = useState("");
  const [code, setCode] = useState(normalizeCode(search.code ?? ""));
  const [language, setLanguage] = useState<Language | null>(null);
  const [error, setError] = useState<{ field: "rollNumber" | "code" | "language" | "form"; text: string } | null>(null);
  const [seat, setSeat] = useState<Seat | null>(null);

  // Offer the last seat only while its game can still be played.
  useEffect(() => {
    const last = lastSeat();
    if (!last) return;
    let gone = false;
    check({ data: { token: last.token } })
      .then((s) => {
        if (gone) return;
        if (s.kind === "ok" && s.status !== "finished") setSeat(last);
        else dropSeat(last.code);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [check]);

  const enter = useMutation({
    mutationFn: (v: { rollNumber: string; code: string; language: Language }) => join({ data: v }),
    onSuccess: (r, v) => {
      if (!r.ok) return setError({ field: r.field, text: r.reason });
      saveSeat({ code: v.code, token: r.token, name: v.rollNumber });
      return navigate({ to: "/room/$code", params: { code: v.code } });
    },
    onError: () => setError({ field: "form", text: "We could not reach the game. Check your connection and try again." }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!rollNumber) return setError({ field: "rollNumber", text: "Enter your roll number." });
    if (!ROLL_NUMBER.test(rollNumber))
      return setError({ field: "rollNumber", text: "Use only letters, numbers, dots, dashes and slashes." });
    if (code.length !== 6) return setError({ field: "code", text: "A join code has 6 letters and numbers." });
    if (!language) return setError({ field: "language", text: "Pick a language to play in." });
    setError(null);
    enter.mutate({ rollNumber, code, language });
  };
  const note = (field: string) =>
    error?.field === field && (
      <p role="alert" className="mt-2 font-medium text-wine-bright">
        {error.text}
      </p>
    );

  return (
    <div className="min-h-screen">
      <SiteHeader back={<BackHome />}>
        <Button asChild variant="ghost">
          <AdminLink />
        </Button>
      </SiteHeader>
      <main className="mx-auto max-w-3xl px-4 pt-8 pb-20 sm:px-6">
        <h1 className="font-display text-6xl leading-[0.9] font-black uppercase sm:text-8xl">Take a seat</h1>
        {seat && (
          <div className="mt-8 flex animate-rise flex-wrap items-center justify-between gap-3 rounded-lg bg-paper px-5 py-4 text-ink">
            <p>
              You still have a seat in <span className="font-mono font-bold">{seat.code}</span> as{" "}
              <span className="font-bold">{seat.name}</span>.
            </p>
            <Button asChild>
              <Link to="/room/$code" params={{ code: seat.code }}>
                Go back in
              </Link>
            </Button>
          </div>
        )}
        <form onSubmit={submit} noValidate className="mt-10 space-y-9">
          <div className="grid gap-8 sm:grid-cols-2">
            <div>
              <label htmlFor="roll-number" className="mb-2 block font-bold">
                Roll Number
              </label>
              <Input
                id="roll-number"
                value={rollNumber}
                maxLength={24}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) => setRollNumber(normalizeRoll(e.target.value))}
                aria-invalid={error?.field === "rollNumber"}
                className="h-14 text-lg sm:h-16"
              />
              {note("rollNumber")}
            </div>
            <div>
              <label htmlFor="code" className="mb-2 block font-bold">
                Join code
              </label>
              <CodeInput id="code" value={code} onChange={setCode} invalid={error?.field === "code"} />
              {note("code")}
            </div>
          </div>
          <div>
            <p className="mb-4 font-bold">Your language, for all {TOTAL_QUESTIONS} questions</p>
            <LanguagePicker value={language} onChange={setLanguage} />
            {note("language")}
          </div>
          <div>
            <Button type="submit" size="xl" disabled={enter.isPending} className="w-full sm:w-auto">
              {enter.isPending ? "Finding your room" : "Join the room"}
            </Button>
            {note("form")}
          </div>
        </form>
      </main>
    </div>
  );
}
