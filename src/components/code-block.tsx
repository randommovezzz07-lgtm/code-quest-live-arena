import { Fragment } from "react";

import type { Language } from "@/lib/game-rules";
import { cn } from "@/lib/utils";

const WORDS: Record<Language, string> = {
  sql: "select from where order by group having join left on as and or not in is null count sum avg max min distinct limit desc asc case when then else end between exists like delete over partition rank row_number coalesce nullif all union",
  python:
    "def return if else elif for while in not and or import from lambda yield try except finally print range True False None global is as class len sorted reduce",
  c: "int char float double void unsigned return if else for while switch case break continue default static sizeof const struct printf scanf",
  java: "int char float double void boolean return if else for while switch case break continue default static class extends new public private this try finally String Integer List Map Set instanceof",
};
const SETS = Object.fromEntries(
  Object.entries(WORDS).map(([k, v]) => [k, new Set(v.split(" "))]),
) as Record<Language, Set<string>>;

function pattern(language: Language) {
  const comment = language === "sql" ? "--.*" : language === "python" ? "#.*" : "//.*";
  return new RegExp(`(${comment})|("[^"\\n]*"|'[^'\\n]*')|(____)|(\\b\\d+(?:\\.\\d+)?\\b)|([A-Za-z_]\\w*)`, "g");
}

export function CodeBlock({ code, language, className }: { code: string; language: Language; className?: string }) {
  return (
    <pre
      tabIndex={0}
      className={cn(
        "overflow-x-auto rounded-md bg-ink p-4 font-mono text-[0.9rem] leading-relaxed text-paper focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-wine-bright",
        className,
      )}
    >
      <code>
        {code.split("\n").map((line, i) => (
          <Fragment key={i}>
            {i > 0 && "\n"}
            {paint(line, language)}
          </Fragment>
        ))}
      </code>
    </pre>
  );
}

function paint(line: string, language: Language) {
  const out = [];
  let at = 0;
  for (const m of line.matchAll(pattern(language))) {
    if (m.index > at) out.push(line.slice(at, m.index));
    const [text, comment, string, blank, number, word] = m;
    const known = word && SETS[language].has(language === "sql" ? word.toLowerCase() : word);
    const style = comment
      ? "text-muted-foreground"
      : string
        ? "text-solved-bright"
        : blank
          ? "rounded-sm bg-wine-bright px-2 text-transparent"
          : number
            ? "text-ring"
            : known
              ? "font-bold text-wine-bright"
              : "";
    out.push(
      <span key={m.index} className={style}>
        {text}
      </span>,
    );
    at = m.index + text.length;
  }
  out.push(line.slice(at));
  return out;
}
