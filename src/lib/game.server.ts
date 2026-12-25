// Server-only game engine. Every function here runs with full data access, so callers verify first.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import {
  achievementsFor,
  CODE_ALPHABET,
  deckAt,
  elapsedAt,
  jokerRemovals,
  nextStreak,
  openQuestion,
  optionOrder,
  QUESTION_MS,
  scoreAnswer,
  segmentAt,
  solutionVisible,
  TIMELINE,
  TOTAL_QUESTIONS,
  type AchievementKey,
  type Deck,
  type Difficulty,
  type Language,
} from "./game-rules";
import type { Mark, PlayerState, QuestionView, RoomStatus, Standing } from "./game-types";

interface Snapshot {
  now_ms: number;
  player: {
    id: string;
    room_id: string;
    name: string;
    language: Language;
    streak: number;
    last_correct_position: number | null;
    removed_at: string | null;
  };
  room: {
    id: string;
    name: string;
    code: string;
    status: RoomStatus;
    started_ms: number | null;
    paused_at_ms: number | null;
    paused_ms: number;
    skipped_ms: number;
  };
  answers: { position: number; question_id: string; choice: number; is_correct: boolean; points: number }[];
  answered_decks: { position: number; difficulty: Difficulty }[];
  jokers: { deck: Deck; position: number; removed_options: number[] }[];
  achievements: { key: AchievementKey; position: number }[];
}

const QUESTION_STARTS = TIMELINE.filter((s) => s.phase === "question").map((s) => s.start);

export async function hashToken(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
export function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
}
export function newRoomCode(): string {
  // 240 is the largest multiple of the 30 characters below 256, so each is equally likely.
  let out = "";
  while (out.length < 6)
    for (const b of crypto.getRandomValues(new Uint8Array(12)))
      if (b < 240 && out.length < 6) out += CODE_ALPHABET[b % CODE_ALPHABET.length] ?? "";
  return out;
}

function fail(where: string, error: { message: string }): never {
  console.error(`[game] ${where}`, error);
  throw new Error("The game server could not finish that. Please try again.");
}

async function snapshot(token: string): Promise<Snapshot | null> {
  const { data, error } = await supabaseAdmin.rpc("player_snapshot", { p_token_hash: await hashToken(token) });
  if (error) fail("snapshot", error);
  return data as unknown as Snapshot | null;
}

export function clockOf(room: Snapshot["room"], nowMs: number): number {
  if (room.started_ms === null) return 0;
  return elapsedAt(
    { startedMs: room.started_ms, pausedAtMs: room.paused_at_ms, pausedMs: room.paused_ms, skippedMs: room.skipped_ms },
    nowMs,
  );
}

/** The clock can run out with nobody pressing End, so whoever looks first closes the room. */
export async function settleStatus(roomId: string, status: RoomStatus, elapsed: number): Promise<RoomStatus> {
  if (status !== "live" || segmentAt(elapsed).phase !== "finished") return status;
  const { error } = await supabaseAdmin.rpc("control_room", { p_room_id: roomId, p_action: "finish" });
  if (error) fail("finish", error);
  return "finished";
}

async function questionAt(roomId: string, language: Language, position: number) {
  const { data, error } = await supabaseAdmin
    .from("room_questions")
    .select("question:questions(*)")
    .eq("room_id", roomId)
    .eq("language", language)
    .eq("position", position)
    .single();
  if (error) fail("question", error);
  return data.question;
}

export async function standings(roomId: string, hideFrom: number, current: number) {
  const { data, error } = await supabaseAdmin.rpc("room_standings", {
    p_room_id: roomId,
    p_hide_from: hideFrom,
    p_current: current,
  });
  if (error) fail("standings", error);
  return data;
}

export async function playerState(token: string): Promise<PlayerState> {
  const snap = await snapshot(token);
  if (!snap) return { kind: "gone" };
  if (snap.player.removed_at) return { kind: "removed" };

  const { player, room } = snap;
  const elapsed = clockOf(room, snap.now_ms);
  const status = await settleStatus(room.id, room.status, elapsed);
  const seg = segmentAt(elapsed);
  const started = status !== "lobby";
  const over = status === "finished";
  const shown = (position: number) => over || solutionVisible(position, elapsed);
  const visible = snap.answers.filter((a) => shown(a.position));
  const reached = over ? TOTAL_QUESTIONS : started ? seg.position : 0;
  const hideFrom = over ? TOTAL_QUESTIONS : shown(reached) ? reached + 1 : reached;
  const asking = status === "live" && (seg.phase === "question" || seg.phase === "reveal");

  const [rows, raw] = await Promise.all([
    standings(room.id, hideFrom, reached),
    asking ? questionAt(room.id, player.language, seg.position) : null,
  ]);

  let question: QuestionView | null = null;
  if (raw) {
    const order = optionOrder(player.id, raw.id);
    const deck = deckAt(seg.position);
    const joker = snap.jokers.find((j) => j.deck === deck);
    const here = joker?.position === seg.position;
    const answer = snap.answers.find((a) => a.position === seg.position);
    question = {
      position: seg.position,
      deck,
      difficulty: raw.difficulty,
      prompt: raw.prompt,
      code: raw.code,
      options: order.map((i) => raw.options[i] ?? ""),
      optionsAreCode: raw.options_are_code,
      choice: answer ? order.indexOf(answer.choice) : null,
      joker: {
        state: here ? "here" : joker ? "spent" : "ready",
        hint: here ? raw.hint : null,
        removed: here ? joker.removed_options.map((i) => order.indexOf(i)) : [],
      },
      solution: shown(seg.position)
        ? {
            correct: order.indexOf(raw.correct_option),
            solved: answer?.is_correct ?? false,
            points: answer?.points ?? 0,
            explanation: raw.explanation,
          }
        : null,
    };
  }

  const marks: Mark[] = Array.from({ length: TOTAL_QUESTIONS }, (_, position) => {
    const answer = snap.answers.find((a) => a.position === position);
    if (!started) return "upcoming";
    if (shown(position)) {
      if (answer) return answer.is_correct ? "correct" : "wrong";
      // Ended early: questions nobody reached are not mistakes.
      return over && elapsed < (QUESTION_STARTS[position] ?? 0) ? "upcoming" : "missed";
    }
    if (answer) return "locked";
    return position === seg.position && asking ? "current" : "upcoming";
  });

  const list: Standing[] = rows.map((r) => ({
    id: r.player_id,
    name: r.name,
    language: r.language,
    score: r.score,
    correct: r.correct_count,
    rank: r.rank,
    achievements: r.achievement_count,
  }));
  let streak = 0;
  for (let p = hideFrom - 1; p >= 0 && visible.some((a) => a.position === p && a.is_correct); p--) streak++;

  return {
    kind: "ok",
    room: { id: room.id, name: room.name, code: room.code },
    status,
    elapsedMs: elapsed,
    me: {
      id: player.id,
      name: player.name,
      language: player.language,
      score: visible.reduce((sum, a) => sum + a.points, 0),
      correct: visible.filter((a) => a.is_correct).length,
      streak,
    },
    question,
    jokersUsed: snap.jokers.map((j) => j.deck),
    marks,
    achievements: snap.achievements
      .filter((a) => shown(a.position))
      .map((a) => ({ key: a.key, position: a.position })),
    standings: list,
    answeredNow: rows.filter((r) => r.answered_current).length,
  };
}

export type MoveResult = { ok: true } | { ok: false; reason: string };

export async function submitAnswer(token: string, position: number, shownChoice: number): Promise<MoveResult> {
  const snap = await snapshot(token);
  if (!snap || snap.player.removed_at) return { ok: false, reason: "You are no longer in this room." };
  const { player, room } = snap;
  if (room.status !== "live") return { ok: false, reason: "The game is not running right now." };
  const open = openQuestion(clockOf(room, snap.now_ms));
  if (!open || open.position !== position) return { ok: false, reason: "Time ran out on that one." };
  if (snap.answers.some((a) => a.position === position)) return { ok: true };

  const question = await questionAt(room.id, player.language, position);
  const choice = optionOrder(player.id, question.id)[shownChoice];
  const joker = snap.jokers.find((j) => j.position === position);
  if (choice === undefined || joker?.removed_options.includes(choice))
    return { ok: false, reason: "That option is off the table." };

  const correct = choice === question.correct_option;
  const streak = nextStreak(correct, position, player.streak, player.last_correct_position);
  const responseMs = Math.round(Math.min(QUESTION_MS, Math.max(0, QUESTION_MS - open.remainingMs)));
  const history = snap.answers.map((a) => ({
    position: a.position,
    correct: a.is_correct,
    difficulty: snap.answered_decks.find((d) => d.position === a.position)?.difficulty ?? "easy",
  }));
  const { data, error } = await supabaseAdmin.rpc("commit_answer", {
    p_player_id: player.id,
    p_position: position,
    p_question_id: question.id,
    p_choice: choice,
    p_correct: correct,
    p_points: scoreAnswer({
      correct,
      difficulty: question.difficulty,
      remainingMs: open.remainingMs,
      usedJoker: joker !== undefined,
      streak,
    }),
    p_response_ms: responseMs,
    p_streak: streak,
    p_achievements: achievementsFor({
      answers: [...history, { position, correct, difficulty: question.difficulty }],
      responseMs,
      streak,
      jokerDecks: snap.jokers.map((j) => j.deck),
    }),
  });
  if (error) fail("answer", error);
  return data ? { ok: true } : { ok: false, reason: "That answer did not count. The game had moved on." };
}

export async function playJoker(token: string, position: number): Promise<MoveResult> {
  const snap = await snapshot(token);
  if (!snap || snap.player.removed_at) return { ok: false, reason: "You are no longer in this room." };
  const { player, room } = snap;
  const open = room.status === "live" ? openQuestion(clockOf(room, snap.now_ms)) : null;
  if (!open || open.position !== position || open.remainingMs <= 0)
    return { ok: false, reason: "Too late to play the Joker here." };
  if (snap.answers.some((a) => a.position === position))
    return { ok: false, reason: "You already answered this one." };
  const deck = deckAt(position);
  if (snap.jokers.some((j) => j.deck === deck))
    return { ok: false, reason: "This deck's Joker is already played." };
  const question = await questionAt(room.id, player.language, position);
  const { error } = await supabaseAdmin.from("jokers").insert({
    player_id: player.id,
    deck,
    position,
    removed_options: jokerRemovals(player.id, question.id, question.correct_option),
  });
  if (error && error.code !== "23505") fail("joker", error);
  return { ok: true };
}

const JOIN_ERRORS: Record<string, string> = {
  ROOM_NOT_FOUND: "No room has that code. Check it with your host.",
  ROOM_FINISHED: "That game has already finished.",
  ROOM_STARTED: "That game has started and is closed to new players.",
  ROOM_FULL: "That room is full.",
  NAME_TAKEN: "Someone in this room already has that name. Pick another.",
};
export async function joinRoom(
  code: string,
  name: string,
  language: Language,
): Promise<{ ok: true; token: string } | { ok: false; reason: string; field: "code" | "name" }> {
  const token = newToken();
  const { error } = await supabaseAdmin.rpc("join_room", {
    p_code: code,
    p_name: name,
    p_language: language,
    p_token_hash: await hashToken(token),
  });
  if (!error) return { ok: true, token };
  const reason = JOIN_ERRORS[error.message];
  if (!reason) fail("join", error);
  return { ok: false, reason, field: error.message === "NAME_TAKEN" ? "name" : "code" };
}

export async function changeLanguage(token: string, language: Language): Promise<MoveResult> {
  const snap = await snapshot(token);
  if (!snap || snap.player.removed_at) return { ok: false, reason: "You are no longer in this room." };
  if (snap.room.status !== "lobby") return { ok: false, reason: "The cards are dealt, so your language is locked." };
  const { error } = await supabaseAdmin.from("players").update({ language }).eq("id", snap.player.id);
  if (error) fail("language", error);
  return { ok: true };
}

export async function leaveRoom(token: string): Promise<MoveResult> {
  const snap = await snapshot(token);
  if (!snap || snap.player.removed_at || snap.room.status === "finished") return { ok: true };
  const { error } = await supabaseAdmin
    .from("players")
    .update({ removed_at: new Date().toISOString() })
    .eq("id", snap.player.id);
  if (error) fail("leave", error);
  return { ok: true };
}
