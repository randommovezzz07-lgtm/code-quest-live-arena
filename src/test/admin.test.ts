import { describe, expect, it } from "vitest";

import type { MonitorPlayer } from "@/lib/game-types";
import { joinLink } from "@/lib/player-link";
import { resultsCsv } from "@/lib/results-csv";

const player = (name: string): MonitorPlayer => ({
  id: name,
  name,
  language: "sql",
  score: 450,
  correct: 3,
  rank: 1,
  achievements: 2,
  answered: 5,
  answeredNow: false,
  online: true,
});

describe("join links", () => {
  it("never sends players to a preview address they cannot open", () => {
    for (const here of [
      "http://localhost:8080/admin",
      "https://id-preview--dfe4467a.lovable.app/admin",
      "https://abc.lovableproject.com/admin",
    ])
      expect(joinLink(here, "ABC234")).toBe("https://code-quest-live-arena.lovable.app/play?code=ABC234");
  });
  it("keeps the site's own address once it has one", () => {
    expect(joinLink("https://quiz.example.com/admin/x", "ABC234")).toBe("https://quiz.example.com/play?code=ABC234");
  });
});

describe("the results file", () => {
  it("lists each player with their result", () => {
    expect(resultsCsv([player("Ana")]).split("\r\n")[1]).toBe("1,Ana,SQL,450,3,5,32,2");
  });
  it("keeps a roll number that looks like a number as typed", () => {
    const line = (n: string) => resultsCsv([player(n)]).split("\r\n")[1] ?? "";
    expect(line("0012")).toBe('1,"=""0012""",SQL,450,3,5,32,2');
    expect(line("21E05")).toContain('"=""21E05"""');
    expect(line("21CS001")).toContain("1,21CS001,SQL");
  });
  it("keeps a player's name from acting as a formula or breaking a column", () => {
    const line = (n: string) => resultsCsv([player(n)]).split("\r\n")[1] ?? "";
    expect(line("=1+1")).toContain("1,'=1+1,SQL");
    expect(line('Bo, "B"')).toContain('1,"Bo, ""B""",SQL');
  });
});
