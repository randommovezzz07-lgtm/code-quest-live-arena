import { useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export interface RoomSettings {
  name: string;
  maxPlayers: number;
  allowLateJoin: boolean;
}

/** Creates a room, or changes one when `initial` is given. `onSave` rejects when it did not work. */
export function RoomDialog({
  initial,
  onSave,
  children,
}: {
  initial?: RoomSettings;
  onSave: (v: RoomSettings) => Promise<unknown>;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-dvh overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-4xl leading-none font-black uppercase">
            {initial ? "Room settings" : "Create a room"}
          </DialogTitle>
          <DialogDescription>
            {initial ? "Changes apply straight away." : "You get a join code as soon as the room is ready."}
          </DialogDescription>
        </DialogHeader>
        <Fields initial={initial} onSave={onSave} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Fields({
  initial,
  onSave,
  onDone,
}: {
  initial: RoomSettings | undefined;
  onSave: (v: RoomSettings) => Promise<unknown>;
  onDone: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [max, setMax] = useState(String(initial?.maxPlayers ?? 50));
  const [late, setLate] = useState(initial?.allowLateJoin ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: "name" | "max" | "form"; text: string } | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const maxPlayers = Number(max);
    if (!name.trim()) return setError({ field: "name", text: "Give the room a name." });
    if (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 200)
      return setError({ field: "max", text: "Choose from 2 to 200 players." });
    setError(null);
    setBusy(true);
    try {
      await onSave({ name: name.trim(), maxPlayers, allowLateJoin: late });
      onDone();
    } catch {
      setError({ field: "form", text: "That did not save. Please try again." });
      setBusy(false);
    }
  };
  const note = (field: string) =>
    error?.field === field && (
      <p role="alert" className="mt-2 font-medium text-wine-bright">
        {error.text}
      </p>
    );
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="mt-2 space-y-6">
      <div>
        <label htmlFor="room-name" className="mb-2 block font-bold">
          Room name
        </label>
        <Input
          id="room-name"
          value={name}
          maxLength={60}
          autoComplete="off"
          aria-invalid={error?.field === "name"}
          onChange={(e) => setName(e.target.value)}
        />
        {note("name")}
      </div>
      <div>
        <label htmlFor="room-max" className="mb-2 block font-bold">
          Most players
        </label>
        <Input
          id="room-max"
          type="number"
          inputMode="numeric"
          min={2}
          max={200}
          value={max}
          aria-invalid={error?.field === "max"}
          onChange={(e) => setMax(e.target.value)}
          className="w-32"
        />
        {note("max")}
      </div>
      <div className="flex items-center justify-between gap-6">
        <label htmlFor="room-late">
          <span className="block font-bold">Let players join late</span>
          <span className="block text-sm text-muted-foreground">They start at the card everyone else is on.</span>
        </label>
        <Switch id="room-late" checked={late} onCheckedChange={setLate} />
      </div>
      <div>
        <Button type="submit" size="xl" disabled={busy} className="w-full">
          {initial ? (busy ? "Saving" : "Save settings") : busy ? "Creating the room" : "Create room"}
        </Button>
        {note("form")}
      </div>
    </form>
  );
}
