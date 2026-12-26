import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Confirm } from "@/components/admin/confirm";
import { RoomDialog } from "@/components/admin/room-form";
import { Button } from "@/components/ui/button";
import { useAdminKey } from "@/hooks/use-admin";
import { addRoom, dropRoom, getRooms } from "@/lib/admin.functions";
import type { RoomSummary } from "@/lib/game-types";

export const Route = createFileRoute("/admin/")({ component: Rooms });

const STATUS = { lobby: "Waiting to start", live: "Live now", paused: "Paused", finished: "Finished" } as const;
const day = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const players = (n: number) => (n === 1 ? "1 player" : `${n} players`);

function Rooms() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { key, signedIn } = useAdminKey();
  const load = useServerFn(getRooms);
  const create = useServerFn(addRoom);
  const drop = useServerFn(dropRoom);
  const list = useInfiniteQuery({
    queryKey: [...key, "rooms"],
    queryFn: ({ pageParam }) => load({ data: { offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (page) => page.next,
    enabled: signedIn,
    refetchInterval: 15_000,
  });
  const remove = useMutation({
    mutationFn: (roomId: string) => drop({ data: { roomId } }),
    onSuccess: () => client.invalidateQueries({ queryKey: [...key, "rooms"] }),
    onError: () => toast.error("The room could not be deleted. Try again."),
  });
  // A room made between two page loads shifts the rest, so the same one can arrive twice.
  const rooms = [...new Map(list.data?.pages.flatMap((p) => p.rooms).map((r) => [r.id, r])).values()];
  const open = rooms.filter((r) => r.status !== "finished");
  const done = rooms.filter((r) => r.status === "finished");
  const bin = (r: RoomSummary) => (
    <Confirm
      title={`Delete ${r.name}?`}
      text="Its players and results are deleted too. This cannot be undone."
      action="Delete room"
      onConfirm={() => remove.mutate(r.id)}
    >
      <Button variant="ghost" size="icon" aria-label={`Delete ${r.name}`} className="relative z-10 shrink-0">
        <Trash2 />
      </Button>
    </Confirm>
  );
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <h1 className="font-display text-6xl leading-[0.9] font-black uppercase sm:text-8xl">Your rooms</h1>
        <RoomDialog
          onSave={async (v) => {
            const room = await create({ data: v });
            void client.invalidateQueries({ queryKey: [...key, "rooms"] });
            await navigate({ to: "/admin/rooms/$roomId", params: { roomId: room.id } });
          }}
        >
          <Button size="xl">
            <Plus /> Create room
          </Button>
        </RoomDialog>
      </div>

      {list.isError && (
        <div role="alert" className="mt-8 flex flex-wrap items-center gap-4">
          <p>{list.data ? "This list may be out of date." : "Your rooms could not be loaded."}</p>
          <Button variant="secondary" onClick={() => void list.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {list.isPending && (
        <p role="status" className="mt-10 text-muted-foreground">
          Loading your rooms
        </p>
      )}
      {list.data && rooms.length === 0 && (
        <p className="mt-8 max-w-lg text-xl text-pretty text-muted-foreground">
          You have no rooms yet. Create one, share its join code, and start when your players are in.
        </p>
      )}

      {open.length > 0 && (
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {open.map((r) => (
            <li
              key={r.id}
              className="group relative animate-rise rounded-xl bg-paper p-5 text-ink shadow-stock transition-transform duration-300 hover:-translate-y-1 has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-wine">{STATUS[r.status]}</p>
                  <h2 className="truncate text-xl font-bold">
                    <Link
                      to="/admin/rooms/$roomId"
                      params={{ roomId: r.id }}
                      className="after:absolute after:inset-0 focus-visible:outline-hidden"
                    >
                      {r.name}
                    </Link>
                  </h2>
                </div>
                {bin(r)}
              </div>
              <p className="mt-5 font-display text-6xl leading-none font-black tracking-wider">{r.code}</p>
              <p className="mt-3 text-sm text-ink-soft">
                {r.players} of {r.maxPlayers} seats taken
              </p>
            </li>
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-3 font-display text-3xl font-black uppercase">Finished games</h2>
          <ul className="divide-y divide-border">
            {done.map((r) => (
              <li key={r.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3">
                <div className="min-w-0 gap-6 sm:grid sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-baseline">
                  <Link
                    to="/admin/rooms/$roomId"
                    params={{ roomId: r.id }}
                    className="block truncate rounded-sm text-lg font-bold after:absolute after:inset-0 hover:underline focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
                  >
                    {r.name}
                  </Link>
                  <p className="truncate">{r.winner ? `Won by ${r.winner}` : "No winner"}</p>
                  <p className="text-sm text-muted-foreground">
                    {players(r.players)}, {day.format(new Date(r.createdAt))}
                  </p>
                </div>
                {bin(r)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {list.hasNextPage && (
        <Button variant="secondary" className="mt-8" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
          {list.isFetchingNextPage ? "Loading" : "Show older rooms"}
        </Button>
      )}
    </>
  );
}
