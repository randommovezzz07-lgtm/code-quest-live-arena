const PUBLISHED = "https://code-quest-live-arena.lovable.app";

/** Preview addresses are private to the project's editors, so players always get the published one. */
export function playerSite(here: string): string {
  const { hostname, origin } = new URL(here);
  const label = hostname.split(".")[0] ?? "";
  const hidden =
    hostname === "localhost" || label.includes("--") || /(^|\.)lovableproject(-dev)?\.com$/.test(hostname);
  return hidden ? PUBLISHED : origin;
}
export const joinLink = (here: string, code: string) => `${playerSite(here)}/play?code=${code}`;
