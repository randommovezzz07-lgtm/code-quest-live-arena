import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Download, Play, RotateCcw, Settings2 } from "lucide-react";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";

import { ControlDeck } from "@/components/admin/control-deck";
import { JoinPanel } from "@/components/admin/join-panel";
import { PlayerTable } from "@/components/admin/player-table";
import { RoomDialog } from "@/components/admin/room-form";
import { ACHIEVEMENT_ICONS } from "@/components/game/achievements";
import { Podium } from "@/components/game/podium";
import { Button } from "@/components/ui/button";
import { useAdminKey } from "@/hooks/use-admin";
import { catchUp, stamped, useRoomClock, useRoomRing } from "@/hooks/use-room";
import { addRoom, editRoom, getRoomMonitor, kickPlayer, runRoomAction } from "@/lib/admin.functions";
import { ACHIEVEMENTS, segmentAt } from "@/lib/game-rules";
import type { RoomMonitor } from "@/lib/game-types";
import { downloadCsv, resultsCsv } from "@/lib/results-csv";

export const Route = createFileRoute("/admin/rooms/$roomId")({
  head: () => ({ meta: [{ title: "Run a room | Mystery Output" }, { name: "robots", content: "noindex" }] }),
  component: RoomPage,
});

const isId = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

function RoomPage() {
  const { roomId } = Route.useParams();
  const { key, signedIn } = useAdminKey();
  const client = useQueryClient();
  const load = useServerFn(getRoomMonitor);
  const valid = isId(roomId);
  const queryKey = [...key, "room", roomId];
  const query = useQuery({
    queryKey,
    queryFn: () => stamped(() => load({ data: { roomId } })),
    enabled: signedIn && valid,
    // Changes ring at once; this beat keeps who is away up to date.
    refetchInterval: (q) => (q.state.data?.data?.status === "finished" ? false : 5_000),
    staleTime: 0,
  });
  const { refetch } = query;
  const refresh = useCallback(() => refetch({ cancelRefetch: false }), [refetch]);
  useRoomRing(query.data?.data?.room.id, () => void catchUp(client, queryKey, refetch), 1_000);

  if (!valid || query.data?.data === null)
    return (
      <div className="pt-12">
        <h1 className="font-display text-6xl leading-[0.9] font-black uppercase">Room not found</h1>
        <p className="mt-4 text-lg text-muted-foreground">It was deleted, or it belongs to another admin.</p>
        <Button asChild size="xl" className="mt-8">
          <Link to="/admin">Your rooms</Link>
        </Button>
      </div>
    );
  if (!query.data?.data)
    return query.isError ? (
      <div className="pt-12">
        <p className="text-lg">This room could not be loaded.</p>
        <Button className="mt-4" onClick={() => void refresh()}>
          Try again
        </Button>
      </div>
    ) : (
      <p role="status" className="pt-20 text-center text-muted-foreground">
        Opening the room
      </p>
    );
  return <RoomDesk view={query.data.data} at={query.data.at} offline={query.isError} reload={() => refetch()} />;
}

function RoomDesk({
  view,
  at,
  offline,
  reload,
}: {
  view: RoomMonitor;
  at: number;
  offline: boolean;
  reload: () => Promise<unknown>;
}) {
  const { room, status, players } = view;
  const navigate = useNavigate();
  const client = useQueryClient();
  const { key } = useAdminKey();
  const act = useServerFn(runRoomAction);
  const kick = useServerFn(kickPlayer);
  const edit = useServerFn(editRoom);
  const create = useServerFn(addRoom);

  const elapsed = useRoomClock(view.elapsedMs, at, status === "live");
  const segment = segmentAt(elapsed);
  const started = status === "live" || status === "paused";
  const settings = { name: room.name, maxPlayers: room.maxPlayers, allowLateJoin: room.allowLateJoin };

  // The clock ran out here first: fetch the final result.
  const ended = status === "live" && segment.phase === "finished";
  useEffect(() => {
    if (!ended) return;
    void reload();
    const id = setInterval(() => void reload(), 1_000);
    return () => clearInterval(id);
  }, [ended, reload]);

  const control = useMutation({
    mutationFn: (action: "start" | "pause" | "resume" | "next" | "finish") =>
      act({ data: { roomId: room.id, action, ...(action === "next" ? { from: segment.start } : {}) } }),
    onSuccess: async (r) => {
      if (!r.ok) toast.error(r.reason ?? "That did not go through.");
      await reload();
    },
    onError: () => toast.error("That did not go through. Try again."),
  });
  const remove = useMutation({
    mutationFn: (p: { id: string; name: string }) => kick({ data: { roomId: room.id, playerId: p.id } }),
    onSuccess: async (_, p) => {
      toast(`${p.name} was removed.`);
      await reload();
    },
    onError: () => toast.error("The player could not be removed. Try again."),
  });
  const again = useMutation({
    mutationFn: () => create({ data: settings }),
    onSuccess: (r) => {
      void client.invalidateQueries({ queryKey: [...key, "rooms"] });
      return navigate({ to: "/admin/rooms/$roomId", params: { roomId: r.id } });
    },
    onError: () => toast.error("The new room could not be created. Try again."),
  });
  const save = () =>
    downloadCsv(resultsCsv(players), `${room.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "game"}-results.csv`);

  return (
    <>
      <Link
        to="/admin"
        className="inline-flex items-center gap-2 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" /> Your rooms
      </Link>
      <div className="mt-3 mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-5xl leading-[0.9] font-black break-words uppercase sm:text-7xl">{room.name}</h1>
          {started && (
            <p className="mt-3 text-muted-foreground">
              {room.allowLateJoin ? "Still open to join with " : "Closed to new players. Join code "}
              <span className="font-mono font-bold text-foreground">{room.code}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {status === "finished" ? (
            <>
              <Button size="xl" disabled={again.isPending} onClick={() => again.mutate()}>
                <RotateCcw /> {again.isPending ? "Creating the room" : "Play again"}
              </Button>
              {players.length > 0 && (
                <Button size="xl" variant="secondary" onClick={save}>
                  <Download /> Download results
                </Button>
              )}
            </>
          ) : (
            <RoomDialog
              initial={settings}
              onSave={async (v) => {
                await edit({ data: { roomId: room.id, ...v } });
                await reload();
              }}
            >
              <Button variant="secondary">
                <Settings2 /> Settings
              </Button>
            </RoomDialog>
          )}
        </div>
      </div>
      {offline && (
        <p role="alert" className="mb-6 rounded-lg bg-destructive px-4 py-3 font-bold text-destructive-foreground">
          Connection lost. Trying to reach the game again.
        </p>
      )}

      {status === "lobby" && (
        <>
          <JoinPanel code={room.code} />
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Button size="xl" disabled={players.length === 0 || control.isPending} onClick={() => control.mutate("start")}>
              <Play /> {control.isPending ? "Starting" : "Start the game"}
            </Button>
            <p className="text-muted-foreground">
              {players.length === 0 ? "You can start once a player has joined." : "Everyone gets the first card together."}
            </p>
          </div>
        </>
      )}
      {started && (
        <ControlDeck view={view} segment={segment} elapsed={elapsed} busy={control.isPending || ended} onAction={(a) => control.mutate(a)} />
      )}
      {status === "finished" && players.length > 0 && <Podium rows={players} />}

      <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className={view.feed.length === 0 ? "lg:col-span-2" : undefined}>
          <h2 className="mb-3 font-display text-3xl font-black uppercase">
            {status === "lobby" ? `Players, ${players.length} of ${room.maxPlayers}` : "Leaderboard"}
          </h2>
          {players.length > 0 ? (
            <PlayerTable
              players={players}
              status={status}
              asking={status === "live" && segment.phase === "question"}
              onRemove={(p) => remove.mutate(p)}
            />
          ) : (
            <p className="text-muted-foreground">Nobody is here yet. Players show up the moment they join.</p>
          )}
        </section>
        {view.feed.length > 0 && (
          <section>
            <h2 className="mb-3 font-display text-3xl font-black uppercase">Achievements</h2>
            <ul className="space-y-3">
              {view.feed.map((f) => {
                const Icon = ACHIEVEMENT_ICONS[f.key];
                return (
                  <li key={`${f.playerId}:${f.key}`} className="flex animate-rise items-center gap-3">
                    <Icon className="size-5 shrink-0 text-wine-bright" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{f.name}</span>
                      <span className="block text-sm text-muted-foreground">{ACHIEVEMENTS[f.key].name}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
