import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { LogOut } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { BackLabel, SiteHeader } from "@/components/brand";
import { ACHIEVEMENT_ICONS } from "@/components/game/achievements";
import { Lobby } from "@/components/game/lobby";
import { Progress } from "@/components/game/progress";
import { JokerCard, QuestionCard } from "@/components/game/question";
import { Results } from "@/components/game/results";
import { Stage } from "@/components/game/stage";
import { Standings } from "@/components/game/standings";
import { TimerRing } from "@/components/game/timer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { catchUp, stamped, useRoomClock, useRoomRing } from "@/hooks/use-room";
import { lovable } from "@/integrations/lovable-client";
import { getPlayerState, leaveGame, sendAnswer, sendJoker } from "@/lib/game.functions";
import { ACHIEVEMENTS, GRACE_MS, normalizeCode, segmentAt } from "@/lib/game-rules";
import type { PlayerView } from "@/lib/game-types";
import { dropSeat, findSeat, type Seat } from "@/lib/player-session";

export const Route = createFileRoute("/room/$code")({
  head: () => ({
    meta: [
      { title: "Your room | Mystery Output" },
      { name: "description", content: "Your seat in a live Mystery Output game." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Mystery Output" },
      { property: "og:description", content: "A live multiplayer coding quiz." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Room,
});

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 pt-20 text-center">
        <h1 className="font-display text-6xl leading-[0.9] font-black uppercase">{title}</h1>
        <div className="mt-5 text-lg text-muted-foreground">{children}</div>
        <Button asChild size="xl" className="mt-8">
          <Link to="/play">Join a room</Link>
        </Button>
      </main>
    </div>
  );
}

function Loading() {
  return (
    <div className="grid min-h-screen place-items-center" role="status">
      <div className="text-center">
        <div className="card-back mx-auto h-48 w-32 animate-pulse rounded-lg" />
        <p className="mt-5 text-muted-foreground">Finding your seat</p>
      </div>
    </div>
  );
}

function Room() {
  const code = normalizeCode(Route.useParams().code);
  const [seat, setSeat] = useState<Seat | null | undefined>(undefined);
  useEffect(() => setSeat(findSeat(code)), [code]);
  if (seat === undefined) return <Loading />;
  if (seat === null)
    return <Notice title="No seat here">This browser has not joined room {code}. Log in with your roll number and the code.</Notice>;
  return <Table seat={seat} key={seat.token} />;
}

function Table({ seat }: { seat: Seat }) {
  const fetchState = useServerFn(getPlayerState);
  const client = useQueryClient();
  // Settles that a player has no account; until it is known, every request first asks for a sign-in token.
  lovable.auth.useSession();
  const [roomId, setRoomId] = useState<string>();
  const [lobby, setLobby] = useState(true);
  // Before the query: it asks for its interval while it is being created.
  const connected = useRef(false);
  const query = useQuery({
    queryKey: ["player", seat.token],
    queryFn: () => stamped(() => fetchState({ data: { token: seat.token } })),
    refetchInterval: (q) => {
      const s = q.state.data?.data;
      if (s && (s.kind !== "ok" || s.status === "finished")) return false;
      // The slow beat keeps the seat marked online; the fast one covers a lost live connection.
      return connected.current ? 12_000 : 3_000;
    },
    retry: 3,
    staleTime: 0,
  });
  const { refetch } = query;
  const refresh = useCallback(() => void catchUp(client, ["player", seat.token], refetch), [client, refetch, seat.token]);
  const live = useRoomRing(roomId, refresh, lobby ? 500 : 1_500);
  useEffect(() => {
    connected.current = live;
  }, [live]);

  const state = query.data?.data;
  const view = state?.kind === "ok" ? state : null;
  useEffect(() => {
    if (!view) return;
    setRoomId(view.room.id);
    setLobby(view.status === "lobby");
  }, [view]);

  if (!query.data) {
    if (query.isError)
      return (
        <div className="grid min-h-screen place-items-center px-4 text-center">
          <div>
            <p className="text-lg">We lost the connection to the game.</p>
            <Button className="mt-4" onClick={refresh}>
              Try again
            </Button>
          </div>
        </div>
      );
    return <Loading />;
  }
  if (state?.kind === "removed")
    return <Notice title="You left the table">You are no longer in this room. You can join again with another roll number or code.</Notice>;
  if (!view) return <Notice title="Room closed">The host has closed room {seat.code}.</Notice>;
  return <Game view={view} at={query.data.at} seat={seat} refresh={refresh} offline={query.isError} />;
}

function Game({
  view,
  at,
  seat,
  refresh,
  offline,
}: {
  view: PlayerView;
  at: number;
  seat: Seat;
  refresh: () => void;
  offline: boolean;
}) {
  const elapsed = useRoomClock(view.elapsedMs, at, view.status === "live");
  const segment = segmentAt(elapsed);
  const left = segment.end - elapsed;
  const q = view.question?.position === segment.position ? view.question : null;

  // Everyone's clock turns the page by itself; the server is asked only for what the new page needs.
  const settled = segment.phase === "reveal" && elapsed - segment.start > GRACE_MS + 60;
  const missing =
    view.status === "live" &&
    ((segment.phase === "question" && !q) || (settled && !q?.closed) || segment.phase === "finished");
  useEffect(() => {
    if (!missing) return;
    refresh();
    const id = setInterval(refresh, 700);
    return () => clearInterval(id);
  }, [missing, refresh]);

  useTabWarning(view.status === "live");

  // Tell the player about achievements at the reveal, once each.
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    const keys = view.achievements.map((a) => a.key);
    if (known.current)
      for (const key of keys) {
        if (known.current.has(key)) continue;
        const Icon = ACHIEVEMENT_ICONS[key];
        toast(ACHIEVEMENTS[key].name, { description: ACHIEVEMENTS[key].text, icon: <Icon className="size-5" /> });
      }
    known.current = new Set(keys);
  }, [view.achievements]);

  const answer = useServerFn(sendAnswer);
  const joker = useServerFn(sendJoker);
  const [picked, setPicked] = useState<{ position: number; choice: number } | null>(null);
  const send = useMutation({
    mutationFn: (v: { position: number; choice: number }) => answer({ data: { token: seat.token, ...v } }),
    retry: 2,
    onSuccess: (r) => {
      if (!r.ok) {
        toast.error(r.reason);
        setPicked(null);
      }
      refresh();
    },
    onError: () => {
      toast.error("Your answer did not get through. Try again.");
      setPicked(null);
    },
  });
  const play = useMutation({
    mutationFn: (position: number) => joker({ data: { token: seat.token, position } }),
    onSuccess: (r) => {
      if (!r.ok) toast.error(r.reason);
      refresh();
    },
    onError: () => toast.error("The Joker did not get through. Try again."),
  });
  const { mutate } = send;
  const position = q?.position ?? -1;
  const pick = useCallback(
    (choice: number) => {
      setPicked({ position, choice });
      mutate({ position, choice });
    },
    [mutate, position],
  );
  const chosen = q ? (q.choice ?? (picked?.position === q.position ? picked.choice : null)) : null;
  const asking = segment.phase === "question";
  const total = segment.end - segment.start;

  return (
    <div className="min-h-screen">
      <SiteHeader
        back={
          view.status === "lobby" ? (
            <LobbyBack seat={seat} refresh={refresh} />
          ) : view.status !== "finished" ? (
            <GameBack />
          ) : undefined
        }
      >
        <span className="hidden max-w-52 truncate text-muted-foreground sm:block">{view.room.name}</span>
        {view.status !== "finished" && <Leave seat={seat} />}
      </SiteHeader>
      {offline && (
        <p role="status" className="bg-destructive px-4 py-2 text-center font-bold text-destructive-foreground">
          Connection lost. Trying to reach the game again.
        </p>
      )}
      <main className="mx-auto max-w-7xl px-4 pt-4 pb-16 sm:px-6">
        {view.status === "lobby" && <Lobby view={view} token={seat.token} refresh={refresh} />}
        {view.status === "finished" && <Results view={view} />}
        {view.status === "paused" && (
          <div className="grid min-h-[60vh] place-items-center text-center">
            <div className="animate-rise">
              <div className="card-back mx-auto h-60 w-40 rounded-xl" />
              <h1 className="mt-8 font-display text-6xl font-black uppercase">Paused</h1>
              <p className="mt-2 text-lg text-muted-foreground">Your host stopped the clock. No time is lost.</p>
            </div>
          </div>
        )}
        {view.status === "live" && (
          <>
            <Progress marks={view.marks} className="mb-6" />
            {segment.phase === "countdown" || segment.phase === "intro" ? (
              <Stage segment={segment} leftMs={left} />
            ) : (
              <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
                <div className="min-w-0">
                  {/* Phones keep the clock in sight while the code scrolls. */}
                  <div className="sticky top-0 z-20 -mx-4 mb-4 flex items-center gap-4 bg-background px-4 py-2 lg:hidden">
                    <TimerRing leftMs={left} totalMs={total} className="size-14 text-[0.55rem]" />
                    <p className="min-w-0 flex-1 text-sm">{status(asking, chosen !== null, view)}</p>
                    <p className="font-display text-2xl font-black tabular-nums">{view.me.score.toLocaleString("en")}</p>
                  </div>
                  {q ? (
                    <QuestionCard
                      key={q.position}
                      question={q}
                      language={view.me.language}
                      picked={chosen}
                      open={asking && left > 0}
                      onPick={pick}
                    />
                  ) : (
                    <div className="card-back h-[26rem] animate-pulse rounded-xl" role="status" aria-label="Dealing the next card" />
                  )}
                  {q?.closed && <Closed answered={q.choice !== null} />}
                </div>
                <aside className="space-y-6 lg:sticky lg:top-4">
                  <div className="hidden items-center gap-5 lg:flex">
                    <TimerRing leftMs={left} totalMs={total} label={asking ? "seconds left" : "seconds to the next card"} />
                    <div>
                      <p className="font-display text-5xl leading-none font-black tabular-nums">
                        {view.me.score.toLocaleString("en")}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {view.me.streak > 1 ? `points, ${view.me.streak} in a row` : "points"}
                      </p>
                      <p className="mt-2 text-sm">{status(asking, chosen !== null, view)}</p>
                    </div>
                  </div>
                  {q && (
                    <JokerCard
                      state={q.joker.state}
                      disabled={!asking || chosen !== null}
                      pending={play.isPending}
                      onPlay={() => play.mutate(q.position)}
                    />
                  )}
                  <section>
                    <h2 className="mb-3 text-lg font-bold">Leaderboard</h2>
                    <Standings rows={view.standings} meId={view.me.id} limit={6} />
                  </section>
                </aside>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function status(asking: boolean, locked: boolean, view: PlayerView): string {
  const n = view.standings.length;
  if (!asking) return "Next card coming up";
  if (!locked) return "Pick one answer";
  return n > 1 ? `Locked in. ${view.answeredNow} of ${n} have answered` : "Locked in";
}

function Closed({ answered }: { answered: boolean }) {
  return (
    <div className="mt-4 animate-rise rounded-lg border border-border bg-card p-5" role="status">
      <p className="font-display text-3xl leading-none font-black uppercase">
        {answered ? "Answer saved" : "Time ran out"}
      </p>
      <p className="mt-2 text-lg text-pretty">
        {!answered && "This one was submitted without an answer. "}
        The correct answers are shown when the game ends.
      </p>
    </div>
  );
}

/** Warns a player who comes back after switching to another tab during the game. */
function useTabWarning(playing: boolean) {
  const count = useRef(0);
  useEffect(() => {
    if (!playing) return;
    let left = false;
    const change = () => {
      if (document.hidden) left = true;
      else if (left) {
        left = false;
        count.current += 1;
        toast.warning(`Warning ${count.current}: you left the game tab`, {
          id: "tab-warning",
          description: "Stay on this page until the game ends. The clock keeps running while you are away.",
          duration: 10_000,
        });
      }
    };
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, [playing]);
}

/** Nothing is at stake before the start, so going back frees the seat for another try at the login. */
function LobbyBack({ seat, refresh }: { seat: Seat; refresh: () => void }) {
  const navigate = useNavigate();
  const leave = useServerFn(leaveGame);
  const go = useMutation({
    mutationFn: () => leave({ data: { token: seat.token, lobbyOnly: true } }),
    onSuccess: (r) => {
      if (!r.ok) {
        toast(r.reason);
        return refresh();
      }
      dropSeat(seat.code);
      return navigate({ to: "/play", search: { code: seat.code } });
    },
    onError: () => toast.error("Could not go back. Try again."),
  });
  return (
    <Button variant="ghost" className="-ml-3 px-3" disabled={go.isPending} onClick={() => go.mutate()}>
      <BackLabel />
    </Button>
  );
}

/** Every way off the page during a game, the browser's own Back included, asks first and keeps the seat. */
function GameBack() {
  const { status, proceed, reset } = useBlocker({
    shouldBlockFn: () => true,
    enableBeforeUnload: false,
    withResolver: true,
  });
  return (
    <>
      <Button asChild variant="ghost" className="-ml-3 px-3">
        <Link to="/play">
          <BackLabel />
        </Link>
      </Button>
      <AlertDialog open={status === "blocked"} onOpenChange={(open) => !open && reset?.()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave the game screen?</AlertDialogTitle>
            <AlertDialogDescription>
              The game keeps running, and questions you miss count as unanswered. Your seat and points are kept, and you
              can go back in from the player login.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep playing</AlertDialogCancel>
            <AlertDialogAction onClick={() => proceed?.()}>Go back</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Leave({ seat }: { seat: Seat }) {
  const navigate = useNavigate();
  const leave = useServerFn(leaveGame);
  const go = useMutation({
    mutationFn: () => leave({ data: { token: seat.token } }),
    onSuccess: () => {
      dropSeat(seat.code);
      return navigate({ to: "/play", ignoreBlocker: true });
    },
    onError: () => toast.error("Could not leave the room. Try again."),
  });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost">
          <LogOut /> Leave
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave this room?</AlertDialogTitle>
          <AlertDialogDescription>
            You give up your seat and your points. To only step away, keep your seat and close the page instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Stay</AlertDialogCancel>
          <AlertDialogAction onClick={() => go.mutate()}>Leave the room</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
