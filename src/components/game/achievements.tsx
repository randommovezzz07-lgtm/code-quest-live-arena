import { Crosshair, Flame, Ghost, Home, Layers, Skull, Sparkles, Zap, type LucideIcon } from "lucide-react";

import { ACHIEVEMENT_KEYS, ACHIEVEMENTS, type AchievementKey } from "@/lib/game-rules";
import { cn } from "@/lib/utils";

export const ACHIEVEMENT_ICONS: Record<AchievementKey, LucideIcon> = {
  first_reveal: Sparkles,
  quick_draw: Zap,
  hot_hand: Flame,
  royal_run: Crosshair,
  hard_boiled: Skull,
  poker_face: Ghost,
  clean_sweep: Layers,
  full_house: Home,
};

export function AchievementGrid({ earned }: { earned: AchievementKey[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {ACHIEVEMENT_KEYS.map((key) => {
        const got = earned.includes(key);
        const Icon = ACHIEVEMENT_ICONS[key];
        return (
          <li
            key={key}
            className={cn("rounded-lg p-3", got ? "animate-pop bg-paper text-ink" : "border border-border text-muted-foreground")}
          >
            <Icon className={cn("mb-2 size-6", got && "text-wine")} aria-hidden="true" />
            <p className="font-bold">
              {ACHIEVEMENTS[key].name}
              {!got && <span className="sr-only"> (not earned)</span>}
            </p>
            <p className={cn("text-sm", got && "text-ink-soft")}>{ACHIEVEMENTS[key].text}</p>
          </li>
        );
      })}
    </ul>
  );
}
