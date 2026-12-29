export const LANGUAGES = {
  sql: { name: "SQL", blurb: "Queries, joins and NULLs" },
  python: { name: "Python", blurb: "Lists, slices and closures" },
  c: { name: "C", blurb: "Pointers, memory and bits" },
  java: { name: "Java", blurb: "Objects, strings and streams" },
} as const;
export type Language = keyof typeof LANGUAGES;
export const LANGUAGE_KEYS = ["sql", "python", "c", "java"] as const satisfies readonly Language[];

export const DECKS = {
  output: { name: "Output Hunter", task: "Read the code. Name exactly what it prints." },
  bug: { name: "Bug Buster", task: "Something is broken. Find the cause or the fix." },
  detective: { name: "Code Detective", task: "Work out what a piece of code is really for." },
  reverse: { name: "Reverse Engineer", task: "You get the output. Fill in the missing code." },
} as const;
export type Deck = keyof typeof DECKS;
export const DECK_KEYS = ["output", "bug", "detective", "reverse"] as const satisfies readonly Deck[];

export type Difficulty = "easy" | "moderate" | "hard";
export const BASE_POINTS: Record<Difficulty, number> = { easy: 100, moderate: 200, hard: 300 };

/** The database function start_game deals each deck exactly 2 easy, 4 moderate and 2 hard questions. */
export const PER_DECK = 8;
export const TOTAL_QUESTIONS = 32;
/** Hide nothing: past every question. */
export const ANSWER_ALL = TOTAL_QUESTIONS;
export const COUNTDOWN_MS = 5_000;
export const INTRO_MS = 6_000;
export const QUESTION_MS = 25_000;
export const REVEAL_MS = 9_000;
/** Answers sent at the buzzer may land this late; the question closes and scores count once it has passed. */
export const GRACE_MS = 1_000;

export function deckAt(position: number): Deck {
  return DECK_KEYS[Math.min(3, Math.max(0, Math.floor(position / PER_DECK)))] ?? "output";
}

// ---- The shared clock -----------------------------------------------------
export type Phase = "countdown" | "intro" | "question" | "reveal" | "finished";
export interface Segment {
  phase: Phase;
  position: number;
  start: number;
  end: number;
}

/** The whole game as one fixed schedule, so every player and the server agree without messages. */
export const TIMELINE: readonly Segment[] = (() => {
  const out: Segment[] = [];
  let at = 0;
  const add = (phase: Phase, position: number, length: number) => {
    out.push({ phase, position, start: at, end: at + length });
    at += length;
  };
  add("countdown", 0, COUNTDOWN_MS);
  for (let p = 0; p < TOTAL_QUESTIONS; p++) {
    if (p % PER_DECK === 0) add("intro", p, INTRO_MS);
    add("question", p, QUESTION_MS);
    add("reveal", p, REVEAL_MS);
  }
  return out;
})();
export const GAME_MS = TIMELINE[TIMELINE.length - 1]?.end ?? 0;

export function segmentAt(elapsed: number): Segment {
  return (
    TIMELINE.find((s) => elapsed < s.end) ?? {
      phase: "finished",
      position: TOTAL_QUESTIONS,
      start: GAME_MS,
      end: GAME_MS,
    }
  );
}

export interface RoomTimes {
  startedMs: number;
  pausedAtMs: number | null;
  pausedMs: number;
  skippedMs: number;
}
export function elapsedAt(t: RoomTimes, nowMs: number): number {
  return Math.max(0, (t.pausedAtMs ?? nowMs) - t.startedMs - t.pausedMs + t.skippedMs);
}

/** The question whose answers are still being taken, or null. */
export function openQuestion(elapsed: number): { position: number; remainingMs: number } | null {
  const s = segmentAt(elapsed);
  if (s.phase === "question") return { position: s.position, remainingMs: s.end - elapsed };
  if (s.phase === "reveal" && elapsed - s.start < GRACE_MS) return { position: s.position, remainingMs: 0 };
  return null;
}
/** Its answers are final. The correct option itself stays hidden until the game is over. */
export function isClosed(position: number, elapsed: number): boolean {
  const s = segmentAt(elapsed);
  if (s.phase === "finished" || position < s.position) return true;
  return position === s.position && s.phase === "reveal" && elapsed - s.start >= GRACE_MS;
}

// ---- Scoring --------------------------------------------------------------
export interface ScoreInput {
  correct: boolean;
  difficulty: Difficulty;
  remainingMs: number;
  usedJoker: boolean;
  /** Streak including this answer. */
  streak: number;
}
export function scoreAnswer(a: ScoreInput): number {
  if (!a.correct) return 0;
  const base = BASE_POINTS[a.difficulty];
  const share = Math.min(1, Math.max(0, a.remainingMs / QUESTION_MS));
  const speed = a.usedJoker ? 0 : Math.round(base * 0.5 * share);
  const streak = Math.round(base * 0.1 * Math.min(5, Math.max(0, a.streak - 1)));
  return base + speed + streak;
}
/** A streak survives only when the question just before was solved too, so a missed one breaks it. */
export function nextStreak(correct: boolean, position: number, streak: number, lastCorrect: number | null): number {
  if (!correct) return 0;
  return lastCorrect === position - 1 ? streak + 1 : 1;
}

// ---- Achievements -----------------------------------------------------------
export const ACHIEVEMENTS = {
  first_reveal: { name: "First Reveal", text: "Solve your first question" },
  quick_draw: { name: "Quick Draw", text: "Solve one in under 5 seconds" },
  hot_hand: { name: "Hot Hand", text: "Solve 5 in a row" },
  royal_run: { name: "Royal Run", text: "Solve 10 in a row" },
  hard_boiled: { name: "Hard Boiled", text: "Solve 5 hard questions" },
  poker_face: { name: "Poker Face", text: "Solve 5 in a deck without its Joker" },
  clean_sweep: { name: "Clean Sweep", text: `Solve all ${PER_DECK} in a deck` },
  full_house: { name: "Full House", text: "Solve 4 or more in every deck" },
} as const;
export type AchievementKey = keyof typeof ACHIEVEMENTS;
export const ACHIEVEMENT_KEYS = Object.keys(ACHIEVEMENTS) as AchievementKey[];

export interface AnswerRecord {
  position: number;
  correct: boolean;
  difficulty: Difficulty;
}
export function achievementsFor(input: {
  answers: AnswerRecord[];
  responseMs: number;
  streak: number;
  jokerDecks: Deck[];
}): AchievementKey[] {
  const { answers } = input;
  const last = answers[answers.length - 1];
  if (!last?.correct) return deckClosers(answers, input.jokerDecks);
  const solved = answers.filter((a) => a.correct);
  const per = DECK_KEYS.map((d) => solved.filter((a) => deckAt(a.position) === d).length);
  const got: AchievementKey[] = ["first_reveal"];
  if (input.responseMs < 5_000) got.push("quick_draw");
  if (input.streak >= 5) got.push("hot_hand");
  if (input.streak >= 10) got.push("royal_run");
  if (solved.filter((a) => a.difficulty === "hard").length >= 5) got.push("hard_boiled");
  if (per.some((n) => n === PER_DECK)) got.push("clean_sweep");
  if (per.every((n) => n >= 4)) got.push("full_house");
  return [...got, ...deckClosers(answers, input.jokerDecks)];
}
/** Judged on the last card of a deck, because the Joker can still be played before it. */
function deckClosers(answers: AnswerRecord[], jokerDecks: Deck[]): AchievementKey[] {
  const last = answers[answers.length - 1];
  if (!last || last.position % PER_DECK !== PER_DECK - 1) return [];
  const deck = deckAt(last.position);
  const solved = answers.filter((a) => a.correct && deckAt(a.position) === deck).length;
  return solved >= 5 && !jokerDecks.includes(deck) ? ["poker_face"] : [];
}

// ---- Question and option order -----------------------------------------------------------
function hash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  let s = hash(seed);
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}
/**
 * Each player meets the cards of a deck in their own order.
 * At index `position` is the place in the room's deal of the card they get then.
 */
export function questionOrder(playerId: string): number[] {
  return DECK_KEYS.flatMap((deck, d) =>
    seededShuffle(
      Array.from({ length: PER_DECK }, (_, i) => d * PER_DECK + i),
      `${playerId}:${deck}`,
    ),
  );
}
/** Each player sees the options in their own order, so letters cannot be called across the room. */
export function optionOrder(playerId: string, questionId: string): number[] {
  return seededShuffle([0, 1, 2, 3], `${playerId}:${questionId}`);
}
export function jokerRemovals(playerId: string, questionId: string, correct: number): number[] {
  return seededShuffle([0, 1, 2, 3].filter((i) => i !== correct), `joker:${playerId}:${questionId}`).slice(0, 2);
}

/** No look-alikes, and no E: in a link, "12E345" would be read as a number. */
export const CODE_ALPHABET = "ABCDFGHJKMNPQRSTUVWXYZ23456789";
export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

/** One spelling per roll number, so "21cs 001" and "21CS001" are the same player. */
export const normalizeRoll = (raw: string) => raw.toUpperCase().replace(/\s+/g, "").slice(0, 24);
export const ROLL_NUMBER = /^[A-Z0-9][A-Z0-9./_-]*$/;
