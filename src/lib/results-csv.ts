import { LANGUAGES, TOTAL_QUESTIONS } from "./game-rules";
import type { MonitorPlayer } from "./game-types";

function cell(value: string | number): string {
  if (typeof value === "number") return String(value);
  // Players type their own names, and a spreadsheet would run one that starts like a formula.
  const safe = /^\s*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  // Without this, a spreadsheet turns roll number 0012 into 12 and 21E05 into 2100000.
  if (/^\d[\dE./-]*$/.test(safe)) return `"=""${safe}"""`;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
export function resultsCsv(players: MonitorPlayer[]): string {
  const rows: (string | number)[][] = [
    ["Rank", "Roll Number", "Language", "Points", "Solved", "Answered", "Questions", "Achievements"],
    ...players.map((p) => [
      p.rank,
      p.name,
      LANGUAGES[p.language].name,
      p.score,
      p.correct,
      p.answered,
      TOTAL_QUESTIONS,
      p.achievements,
    ]),
  ];
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
export function downloadCsv(csv: string, filename: string) {
  // The mark at the start makes Excel read accents and other scripts correctly.
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
