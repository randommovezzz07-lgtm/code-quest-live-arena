import { describe, expect, it } from "vitest";
import {
  achievementsFor,
  deckAt,
  elapsedAt,
  isClosed,
  jokerRemovals,
  nextStreak,
  normalizeRoll,
  openQuestion,
  optionOrder,
  questionOrder,
  scoreAnswer,
  segmentAt,
  TIMELINE,
  type AnswerRecord,
} from "@/lib/game-rules";

const questions = TIMELINE.filter((s) => s.phase === "question");
const q = (n: number) => {
  const s = questions[n];
  if (!s) throw new Error("no question");
  return s;
};

describe("the shared clock", () => {
  it("runs 32 questions, 8 per deck, each for the full 25 seconds", () => {
    expect(questions).toHaveLength(32);
    expect(new Set(questions.map((s) => s.end - s.start))).toEqual(new Set([25_000]));
    for (const deck of ["output", "bug", "detective", "reverse"])
      expect(questions.filter((s) => deckAt(s.position) === deck)).toHaveLength(8);
  });
  it("stops while paused and carries on from the same moment", () => {
    const base = { startedMs: 1_000, pausedMs: 0, skippedMs: 0 };
    expect(elapsedAt({ ...base, pausedAtMs: 21_000 }, 90_000)).toBe(20_000);
    expect(elapsedAt({ ...base, pausedAtMs: null, pausedMs: 60_000 }, 81_000)).toBe(20_000);
  });
  it("closes answers after 25 seconds, and never while the question still counts as open", () => {
    const s = q(3);
    expect(openQuestion(s.end - 1)?.position).toBe(3);
    expect(isClosed(3, s.end - 1)).toBe(false);
    for (let t = s.start; t < s.end + 5_000; t += 100)
      expect(openQuestion(t)?.position === 3 && isClosed(3, t)).toBe(false);
    expect(openQuestion(s.end + 2_000)).toBeNull();
    expect(isClosed(3, s.end + 2_000)).toBe(true);
  });
  it("ends after the last question", () => {
    expect(segmentAt(q(31).end + 60_000).phase).toBe("finished");
  });
});

describe("scoring", () => {
  const a = { correct: true, difficulty: "easy" as const, remainingMs: 0, usedJoker: false, streak: 1 };
  it("gives nothing for a wrong answer", () => {
    expect(scoreAnswer({ ...a, correct: false, remainingMs: 25_000, streak: 9 })).toBe(0);
  });
  it("pays more for harder questions, faster answers and streaks", () => {
    expect(scoreAnswer(a)).toBe(100);
    expect(scoreAnswer({ ...a, difficulty: "moderate" })).toBe(200);
    expect(scoreAnswer({ ...a, difficulty: "hard" })).toBe(300);
    expect(scoreAnswer({ ...a, remainingMs: 25_000 })).toBe(150);
    expect(scoreAnswer({ ...a, streak: 3 })).toBe(120);
  });
  it("drops the speed bonus when the Joker was played", () => {
    expect(scoreAnswer({ ...a, remainingMs: 25_000, usedJoker: true })).toBe(100);
  });
  it("breaks a streak on a wrong or missed question", () => {
    expect(nextStreak(true, 5, 4, 4)).toBe(5);
    expect(nextStreak(true, 6, 4, 4)).toBe(1);
    expect(nextStreak(false, 5, 4, 4)).toBe(0);
  });
});

describe("roll numbers", () => {
  it("treats spacing and capitals as the same roll number", () => {
    expect(normalizeRoll(" 21cs 001 ")).toBe("21CS001");
  });
});

describe("question order", () => {
  const orders = Array.from({ length: 30 }, (_, i) => questionOrder(`player-${i}`));
  it("gives every player the same eight cards per deck", () => {
    for (const o of orders)
      for (let d = 0; d < 4; d++)
        expect(o.slice(d * 8, d * 8 + 8).sort((a, b) => a - b)).toEqual(Array.from({ length: 8 }, (_, i) => d * 8 + i));
  });
  it("deals them in an order that differs between players and stays put for each one", () => {
    expect(new Set(orders.map(String)).size).toBe(30);
    expect(new Set(orders.map((o) => o[0])).size).toBeGreaterThan(5);
    expect(questionOrder("player-3")).toEqual(orders[3]);
  });
});

describe("options and Joker", () => {
  it("shows all four options, in an order that differs between players", () => {
    const orders = Array.from({ length: 20 }, (_, i) => optionOrder(`player-${i}`, "q"));
    for (const o of orders) expect([...o].sort()).toEqual([0, 1, 2, 3]);
    expect(new Set(orders.map(String)).size).toBeGreaterThan(5);
  });
  it("removes two options and never the right one", () => {
    for (let i = 0; i < 40; i++) {
      const gone = jokerRemovals(`p${i}`, "q", i % 4);
      expect(new Set(gone).size).toBe(2);
      expect(gone).not.toContain(i % 4);
    }
  });
});

describe("achievements", () => {
  const run = (n: number, from = 0): AnswerRecord[] =>
    Array.from({ length: n }, (_, i) => ({ position: from + i, correct: true, difficulty: "easy" }));
  it("rewards a full deck, and Poker Face only without that deck's Joker", () => {
    const base = { answers: run(8), responseMs: 9_000, streak: 8 };
    expect(achievementsFor({ ...base, jokerDecks: [] })).toEqual(
      expect.arrayContaining(["clean_sweep", "poker_face", "hot_hand"]),
    );
    expect(achievementsFor({ ...base, jokerDecks: ["output"] })).not.toContain("poker_face");
  });
  it("gives nothing new for a wrong answer early in a deck", () => {
    expect(
      achievementsFor({
        answers: [{ position: 0, correct: false, difficulty: "hard" }],
        responseMs: 1_000,
        streak: 0,
        jokerDecks: [],
      }),
    ).toEqual([]);
  });
});
