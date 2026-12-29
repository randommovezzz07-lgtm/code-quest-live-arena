import { Award, Check, UserX } from "lucide-react";

import { Confirm } from "@/components/admin/confirm";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LANGUAGES } from "@/lib/game-rules";
import type { MonitorPlayer, RoomStatus } from "@/lib/game-types";

export function PlayerTable({
  players,
  status,
  asking,
  onRemove,
}: {
  players: MonitorPlayer[];
  status: RoomStatus;
  /** A question is on the table right now. */
  asking: boolean;
  onRemove: (p: MonitorPlayer) => void;
}) {
  const started = status !== "lobby";
  const over = status === "finished";
  const state = (p: MonitorPlayer) => {
    if (asking && p.answeredNow)
      return (
        <span className="flex items-center gap-1.5 font-bold text-solved-bright">
          <Check className="size-4" aria-hidden="true" /> Answered
        </span>
      );
    if (!p.online) return <span className="text-wine-bright">Away</span>;
    return <span className="text-muted-foreground">{asking ? "Thinking" : "Ready"}</span>;
  };
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {started && <TableHead className="w-10">#</TableHead>}
          <TableHead>Roll Number</TableHead>
          {!over && <TableHead>Status</TableHead>}
          {started && <TableHead className="hidden text-right sm:table-cell">Solved</TableHead>}
          {started && <TableHead className="hidden text-right sm:table-cell">Answered</TableHead>}
          {started && <TableHead className="text-right">Points</TableHead>}
          {!over && (
            <TableHead className="w-10">
              <span className="sr-only">Remove</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {players.map((p) => (
          <TableRow key={p.id} className="animate-rise">
            {started && <TableCell className="font-display text-xl font-black tabular-nums">{p.rank}</TableCell>}
            <TableCell className="max-w-40 sm:max-w-64">
              <span className="block truncate text-base font-bold">{p.name}</span>
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                {LANGUAGES[p.language].name}
                {p.achievements > 0 && (
                  <span className="flex items-center gap-0.5" title={`${p.achievements} achievements`}>
                    <Award className="size-3.5" aria-hidden="true" /> {p.achievements}
                  </span>
                )}
              </span>
            </TableCell>
            {!over && <TableCell>{state(p)}</TableCell>}
            {started && <TableCell className="hidden text-right tabular-nums sm:table-cell">{p.correct}</TableCell>}
            {started && <TableCell className="hidden text-right tabular-nums sm:table-cell">{p.answered}</TableCell>}
            {started && (
              <TableCell className="text-right font-display text-xl font-black tabular-nums">
                {p.score.toLocaleString("en")}
              </TableCell>
            )}
            {!over && (
              <TableCell>
                <Confirm
                  title={`Remove ${p.name}?`}
                  text="They leave the room now and lose their points. They can join again with the code while the room is open."
                  action="Remove player"
                  onConfirm={() => onRemove(p)}
                >
                  <Button variant="ghost" size="icon" aria-label={`Remove ${p.name}`}>
                    <UserX />
                  </Button>
                </Confirm>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
