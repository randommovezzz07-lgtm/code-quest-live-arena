// Server-only admin work. Callers pass the signed-in user's own client; access is decided with it.
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

import { ANSWER_ALL, segmentAt, type AchievementKey } from "./game-rules";
import { clockOf, newRoomCode, settleStatus, standings } from "./game.server";
import type { RoomMonitor, RoomSummary } from "./game-types";

type UserClient = SupabaseClient<Database>;
export interface Caller {
  supabase: UserClient;
  userId: string;
}
type Role = Database["public"]["Enums"]["app_role"];
type RoomRow = Database["public"]["Tables"]["rooms"]["Row"];

function fail(where: string, error: { message: string }): never {
  console.error(`[admin] ${where}`, error);
  throw new Error("That did not go through. Please try again.");
}

export async function holds(caller: Caller, role: Role): Promise<boolean> {
  const { data, error } = await caller.supabase.rpc("has_role", { _user_id: caller.userId, _role: role });
  if (error) fail("role", error);
  return data === true;
}
async function demand(caller: Caller, role: Role) {
  if (!(await holds(caller, role))) throw new Error("This account cannot do that.");
}
/** Reads through the caller's own access rules, so another admin's room is simply not found. */
async function ownRoom(caller: Caller, roomId: string): Promise<RoomRow | null> {
  const { data, error } = await caller.supabase.from("rooms").select("*").eq("id", roomId).maybeSingle();
  if (error) fail("room", error);
  return data;
}
async function requireRoom(caller: Caller, roomId: string): Promise<RoomRow> {
  const room = await ownRoom(caller, roomId);
  if (!room) throw new Error("That room is not one of yours.");
  return room;
}

function roomClock(r: RoomRow): number {
  const ms = (t: string | null) => (t ? Date.parse(t) : null);
  return clockOf(
    {
      id: r.id,
      name: r.name,
      code: r.code,
      status: r.status,
      started_ms: ms(r.started_at),
      paused_at_ms: ms(r.paused_at),
      paused_ms: r.paused_ms,
      skipped_ms: r.skipped_ms,
      finished_at: r.finished_at,
    },
    Date.now(),
  );
}

export const ROOMS_PER_PAGE = 24;
export async function listRooms(caller: Caller, offset: number): Promise<{ rooms: RoomSummary[]; next: number | null }> {
  await demand(caller, "admin");
  const { data: found, error } = await caller.supabase
    .from("rooms")
    .select("*")
    .order("created_at", { ascending: false })
    .order("id")
    .range(offset, offset + ROOMS_PER_PAGE);
  if (error) fail("rooms", error);
  const rooms = found.slice(0, ROOMS_PER_PAGE);
  const { data: counts, error: countError } = await supabaseAdmin
    .from("rooms")
    .select("id, players(count)")
    .in(
      "id",
      rooms.map((r) => r.id),
    )
    .is("players.removed_at", null);
  if (countError) fail("player counts", countError);
  const seats = new Map(counts.map((c) => [c.id, c.players[0]?.count ?? 0]));
  return {
    next: found.length > ROOMS_PER_PAGE ? offset + ROOMS_PER_PAGE : null,
    rooms: await Promise.all(
      rooms.map(async (r) => {
        const status = await settleStatus(r.id, r.status, roomClock(r));
        const winner = status === "finished" ? (await standings(r.id, ANSWER_ALL, 0))[0] : undefined;
        return {
          id: r.id,
          name: r.name,
          code: r.code,
          status,
          players: seats.get(r.id) ?? 0,
          maxPlayers: r.max_players,
          createdAt: r.created_at,
          winner: winner && winner.score > 0 ? winner.name : null,
        };
      }),
    ),
  };
}

export interface RoomSettings {
  name: string;
  maxPlayers: number;
  allowLateJoin: boolean;
}
export async function updateRoom(caller: Caller, roomId: string, input: RoomSettings) {
  await requireRoom(caller, roomId);
  const { error } = await supabaseAdmin
    .from("rooms")
    .update({ name: input.name, max_players: input.maxPlayers, allow_late_join: input.allowLateJoin })
    .eq("id", roomId);
  if (error) fail("settings", error);
}

export async function createRoom(
  caller: Caller,
  input: RoomSettings,
): Promise<{ id: string; code: string }> {
  await demand(caller, "admin");
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data, error } = await supabaseAdmin
      .from("rooms")
      .insert({
        host_id: caller.userId,
        name: input.name,
        max_players: input.maxPlayers,
        allow_late_join: input.allowLateJoin,
        code: newRoomCode(),
      })
      .select("id, code")
      .single();
    if (data) return data;
    if (error.code !== "23505") fail("create", error);
  }
  throw new Error("Could not find a free join code. Please try again.");
}

export async function monitorRoom(caller: Caller, roomId: string): Promise<RoomMonitor | null> {
  const room = await ownRoom(caller, roomId);
  if (!room) return null;
  const elapsed = roomClock(room);
  const status = await settleStatus(room.id, room.status, elapsed);
  const rows = await standings(room.id, ANSWER_ALL, segmentAt(elapsed).position);
  const { data: feed, error } = await supabaseAdmin
    .from("player_achievements")
    .select("key, earned_at, player:players!inner(id, name, room_id, removed_at)")
    .eq("player.room_id", room.id)
    .is("player.removed_at", null)
    .order("earned_at", { ascending: false })
    .limit(12);
  if (error) fail("feed", error);
  const now = Date.now();
  return {
    room: {
      id: room.id,
      name: room.name,
      code: room.code,
      maxPlayers: room.max_players,
      allowLateJoin: room.allow_late_join,
    },
    status,
    elapsedMs: elapsed,
    players: rows.map((r) => ({
      id: r.player_id,
      name: r.name,
      language: r.language,
      score: r.score,
      correct: r.correct_count,
      rank: r.rank,
      achievements: r.achievement_count,
      answered: r.answered_count,
      answeredNow: r.answered_current,
      online: now - Date.parse(r.last_seen_at) < 35_000,
    })),
    feed: feed.map((f) => ({
      playerId: f.player.id,
      name: f.player.name,
      key: f.key as AchievementKey,
      earnedAt: f.earned_at,
    })),
  };
}

export type RoomAction = "start" | "pause" | "resume" | "next" | "finish";
export async function controlRoom(
  caller: Caller,
  roomId: string,
  action: RoomAction,
  /** For "next": where the step the admin was looking at starts, so a second click cannot skip two. */
  from?: number,
): Promise<{ ok: boolean; reason?: string }> {
  const room = await requireRoom(caller, roomId);
  if (action === "start") {
    const { error } = await supabaseAdmin.rpc("start_game", { p_room_id: roomId });
    if (!error) return { ok: true };
    if (error.message === "NO_PLAYERS") return { ok: false, reason: "Wait for at least one player to join." };
    if (error.message === "ALREADY_STARTED") return { ok: false, reason: "This game has already started." };
    fail("start", error);
  }
  if (action === "next") {
    if (room.status !== "live") return { ok: false, reason: "Resume the game first." };
    const elapsed = roomClock(room);
    const step = segmentAt(elapsed);
    const left = Math.round(step.end - elapsed);
    if (left <= 0 || (from !== undefined && from !== step.start)) return { ok: true };
    const { error } = await supabaseAdmin.rpc("skip_room", {
      p_room_id: roomId,
      p_ms: left,
      p_expected_skipped: room.skipped_ms,
    });
    if (error) fail("next", error);
    return { ok: true };
  }
  const { data, error } = await supabaseAdmin.rpc("control_room", { p_room_id: roomId, p_action: action });
  if (error) fail(action, error);
  return data ? { ok: true } : { ok: false, reason: "The game had already moved on." };
}

export async function removePlayer(caller: Caller, roomId: string, playerId: string) {
  await requireRoom(caller, roomId);
  const { error } = await supabaseAdmin
    .from("players")
    .update({ removed_at: new Date().toISOString() })
    .eq("id", playerId)
    .eq("room_id", roomId)
    .is("removed_at", null);
  if (error) fail("remove player", error);
}

export async function deleteRoom(caller: Caller, roomId: string) {
  const { error } = await caller.supabase.from("rooms").delete().eq("id", roomId);
  if (error) fail("delete room", error);
}

// ---- Admin team (owner only) --------------------------------------------------
export interface Invitation {
  id: string;
  email: string;
  joined: boolean;
  createdAt: string;
}
export async function listInvitations(caller: Caller): Promise<Invitation[]> {
  await demand(caller, "owner");
  const { data, error } = await caller.supabase
    .from("admin_invitations")
    .select("id, email, used_at, created_at")
    .order("created_at", { ascending: false })
    .order("id")
    .limit(500);
  if (error) fail("invitations", error);
  return data.map((i) => ({ id: i.id, email: i.email, joined: i.used_at !== null, createdAt: i.created_at }));
}

export async function inviteAdmin(
  caller: Caller,
  email: string,
  origin: string,
): Promise<{ ok: boolean; message: string }> {
  await demand(caller, "owner");
  const { data: existing, error: readError } = await supabaseAdmin
    .from("admin_invitations")
    .select("id, used_at")
    .eq("email", email)
    .maybeSingle();
  if (readError) fail("invite", readError);
  if (existing?.used_at) return { ok: false, message: "That person is already an admin." };
  if (!existing) {
    const { error } = await supabaseAdmin.from("admin_invitations").insert({ email, invited_by: caller.userId });
    if (error && error.code !== "23505") fail("invite", error);
  }

  const { IdentityError } = await import("@lovableapis/identity");
  const { getIdentity } = await import("./identity.server");
  try {
    await getIdentity().inviteUser({ email, origin });
    return { ok: true, message: `Invitation sent to ${email}. The link works for 7 days.` };
  } catch (error) {
    const reason = error instanceof IdentityError ? error.reason : undefined;
    if (reason === "EMAIL_ALREADY_EXISTS")
      return { ok: true, message: `${email} already has an account and becomes an admin at their next sign-in.` };
    console.error("[admin] invitation email", error);
    if (reason === "ORIGIN_NOT_PUBLISHED")
      return {
        ok: false,
        message: "Saved, but no email was sent. Publish the site, then send the invitation again from its published address.",
      };
    return { ok: false, message: "Saved, but the email could not be sent. Try sending it again in a moment." };
  }
}

export async function removeInvitation(caller: Caller, id: string) {
  await demand(caller, "owner");
  const { data, error } = await supabaseAdmin
    .from("admin_invitations")
    .delete()
    .eq("id", id)
    .select("user_id")
    .maybeSingle();
  if (error) fail("remove invitation", error);
  if (!data?.user_id || data.user_id === caller.userId) return;
  const { error: roleError } = await supabaseAdmin
    .from("user_roles")
    .delete()
    .eq("user_id", data.user_id)
    .eq("role", "admin");
  if (roleError) fail("remove admin", roleError);
}

/** Runs at sign-in: a person the owner invited becomes an admin once, and only by that exact address. */
export async function claimInvitation(user: { id: string; email?: string | null }) {
  const email = user.email?.trim().toLowerCase();
  if (!email) return;
  const { data, error } = await supabaseAdmin
    .from("admin_invitations")
    .select("id")
    .eq("email", email)
    .is("used_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!data) return;
  const { error: roleError } = await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: user.id, role: "admin" }, { onConflict: "user_id,role", ignoreDuplicates: true });
  if (roleError) throw roleError;
  const { error: usedError } = await supabaseAdmin
    .from("admin_invitations")
    .update({ used_at: new Date().toISOString(), user_id: user.id })
    .eq("id", data.id);
  if (usedError) throw usedError;
}
