import type { AchievementKey, Deck, Difficulty, Language } from "./game-rules";

export type RoomStatus = "lobby" | "live" | "paused" | "finished";

export interface Standing {
  id: string;
  /** The roll number the player logged in with. */
  name: string;
  language: Language;
  score: number;
  correct: number;
  rank: number;
  achievements: number;
}
export type Mark = "correct" | "wrong" | "missed" | "locked" | "current" | "upcoming";

export interface QuestionView {
  position: number;
  deck: Deck;
  difficulty: Difficulty;
  prompt: string;
  code: string;
  options: string[];
  optionsAreCode: boolean;
  choice: number | null;
  joker: { state: "ready" | "here" | "spent"; hint: string | null; removed: number[] };
  /** Time is up and the answer, or the blank, is final. */
  closed: boolean;
}
export interface ReviewItem {
  position: number;
  prompt: string;
  code: string;
  optionsAreCode: boolean;
  /** The player's own answer, null when time ran out. */
  chosen: string | null;
  correct: string;
  solved: boolean;
  points: number;
  explanation: string;
}
export interface PlayerView {
  kind: "ok";
  room: { id: string; name: string; code: string };
  status: RoomStatus;
  elapsedMs: number;
  me: { id: string; name: string; language: Language; score: number; correct: number; streak: number };
  question: QuestionView | null;
  jokersUsed: Deck[];
  marks: Mark[];
  achievements: { key: AchievementKey; position: number }[];
  standings: Standing[];
  answeredNow: number;
  /** The correct answers, sent only once the game has ended. */
  review: ReviewItem[] | null;
}
export type PlayerState = PlayerView | { kind: "gone" } | { kind: "removed" };

export interface RoomSummary {
  id: string;
  name: string;
  code: string;
  status: RoomStatus;
  players: number;
  maxPlayers: number;
  createdAt: string;
  winner: string | null;
}
export interface MonitorPlayer extends Standing {
  answered: number;
  answeredNow: boolean;
  online: boolean;
}
export interface RoomMonitor {
  room: { id: string; name: string; code: string; maxPlayers: number; allowLateJoin: boolean };
  status: RoomStatus;
  elapsedMs: number;
  players: MonitorPlayer[];
  feed: { playerId: string; name: string; key: AchievementKey; earnedAt: string }[];
}
