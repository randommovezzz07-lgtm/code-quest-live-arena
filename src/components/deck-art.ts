import bug from "@/assets/cards/bug.webp";
import detective from "@/assets/cards/detective.webp";
import joker from "@/assets/cards/joker.webp";
import output from "@/assets/cards/output.webp";
import reverse from "@/assets/cards/reverse.webp";
import type { Deck } from "@/lib/game-rules";

export const DECK_ART: Record<Deck, string> = { output, bug, detective, reverse };
export const JOKER_ART = joker;
