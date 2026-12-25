import { LANGUAGE_KEYS, LANGUAGES, type Language } from "@/lib/game-rules";
import { cn } from "@/lib/utils";

const GLYPH: Record<Language, string> = { sql: "*", python: ":", c: "&", java: "{}" };

export function LanguagePicker({
  value,
  onChange,
  columns = "grid-cols-2 sm:grid-cols-4",
}: {
  value: Language | null;
  onChange: (l: Language) => void;
  columns?: string;
}) {
  return (
    <fieldset className={cn("grid gap-3", columns)}>
      <legend className="sr-only">Programming language</legend>
      {LANGUAGE_KEYS.map((l) => (
        <label
          key={l}
          className={cn(
            "relative cursor-pointer overflow-hidden rounded-lg p-3.5 transition-[translate,background-color,color] duration-200 has-focus-visible:ring-3 has-focus-visible:ring-ring",
            value === l ? "-translate-y-1.5 bg-paper text-ink shadow-stock" : "bg-secondary hover:-translate-y-1 hover:bg-accent",
          )}
        >
          <input
            type="radio"
            name="language"
            value={l}
            checked={value === l}
            onChange={() => onChange(l)}
            className="sr-only"
          />
          <span
            aria-hidden="true"
            className={cn("absolute top-1 right-3 font-mono text-3xl font-bold", value === l ? "text-wine" : "text-input")}
          >
            {GLYPH[l]}
          </span>
          <span className="block font-display text-3xl leading-none font-black">{LANGUAGES[l].name}</span>
          <span className={cn("mt-6 block text-xs", value === l ? "text-ink-soft" : "text-muted-foreground")}>
            {LANGUAGES[l].blurb}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
