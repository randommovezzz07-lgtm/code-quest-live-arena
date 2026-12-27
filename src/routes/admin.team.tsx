import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Confirm } from "@/components/admin/confirm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccess, useAdminKey } from "@/hooks/use-admin";
import { dropInvitation, getInvitations, sendInvitation } from "@/lib/admin.functions";

export const Route = createFileRoute("/admin/team")({
  head: () => ({ meta: [{ title: "Admin team | Mystery Output" }, { name: "robots", content: "noindex" }] }),
  component: Team,
});

function Team() {
  const access = useAccess();
  const { key } = useAdminKey();
  const client = useQueryClient();
  const owner = access.data?.owner ?? false;
  const load = useServerFn(getInvitations);
  const send = useServerFn(sendInvitation);
  const drop = useServerFn(dropInvitation);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const list = useQuery({ queryKey: [...key, "team"], queryFn: () => load(), enabled: owner });
  const refresh = () => client.invalidateQueries({ queryKey: [...key, "team"] });
  const invite = useMutation({
    mutationFn: (to: string) => send({ data: { email: to } }),
    onSuccess: (r) => {
      setNote({ ok: r.ok, text: r.message });
      if (r.ok) setEmail("");
      return refresh();
    },
    onError: () => setNote({ ok: false, text: "The invitation did not go through. Try again." }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => drop({ data: { id } }),
    onSuccess: refresh,
    onError: () => toast.error("That person could not be removed. Try again."),
  });
  if (!owner) return <p className="pt-12 text-lg text-muted-foreground">Only the owner can manage the admin team.</p>;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const to = email.trim().toLowerCase();
    if (!z.email().safeParse(to).success) return setNote({ ok: false, text: "Enter a full email address." });
    setNote(null);
    invite.mutate(to);
  };
  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-6xl leading-[0.9] font-black uppercase sm:text-8xl">Admin team</h1>
      <p className="mt-5 text-lg text-pretty text-muted-foreground">
        People you invite can create and run their own rooms. They cannot see yours or invite others.
      </p>
      <form onSubmit={submit} noValidate className="mt-8">
        <label htmlFor="invite" className="mb-2 block font-bold">
          Email address
        </label>
        <div className="flex flex-wrap gap-3">
          <Input
            id="invite"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-13 max-w-md flex-1 basis-60"
          />
          <Button type="submit" size="xl" disabled={invite.isPending}>
            {invite.isPending ? "Sending" : "Send invitation"}
          </Button>
        </div>
        {note && (
          <p role={note.ok ? "status" : "alert"} className={note.ok ? "mt-3 text-solved-bright" : "mt-3 font-medium text-wine-bright"}>
            {note.text}
          </p>
        )}
      </form>

      <h2 className="mt-12 mb-2 font-display text-3xl font-black uppercase">Invited people</h2>
      {list.isError ? (
        <div className="flex items-center gap-4">
          <p>The list could not be loaded.</p>
          <Button variant="secondary" onClick={() => void list.refetch()}>
            Try again
          </Button>
        </div>
      ) : !list.data ? (
        <p role="status" className="text-muted-foreground">
          Loading the team
        </p>
      ) : list.data.length === 0 ? (
        <p className="text-muted-foreground">Nobody yet. You are the only admin.</p>
      ) : (
        <ul className="divide-y divide-border">
          {list.data.map((i) => (
            <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 py-3">
              <div className="min-w-0">
                <p className="truncate font-bold">{i.email}</p>
                <p className="text-sm text-muted-foreground">{i.joined ? "Admin" : "Has not signed in yet"}</p>
              </div>
              {i.joined ? (
                <span />
              ) : (
                <Button variant="secondary" disabled={invite.isPending} onClick={() => invite.mutate(i.email)}>
                  Send again
                </Button>
              )}
              <Confirm
                title={`Remove ${i.email}?`}
                text={i.joined ? "They lose admin access straight away." : "Their invitation no longer makes them an admin."}
                action="Remove"
                onConfirm={() => remove.mutate(i.id)}
              >
                <Button variant="ghost" size="icon" aria-label={`Remove ${i.email}`}>
                  <Trash2 />
                </Button>
              </Confirm>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
