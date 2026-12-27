// A tab left open keeps asking for the page files it started with. Once a new version is out, or the
// tab's access has run out, those files are refused and only a full reload gets current ones.
const KEY = "mystery-output:refreshed-at";
/** A second failure this soon after a refresh means refreshing does not help. */
export const RETRY_AFTER_MS = 30_000;

/** Chrome, Firefox and Safari each word a refused page file differently; the last is Vite's, for styles. */
const REFUSED =
  /^(Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS)/i;

export function isStalePage(error: unknown): boolean {
  return error instanceof Error && REFUSED.test(error.message);
}

/** Whether to refresh now, given when this tab last did. */
export function mayRefresh(last: number | null, now: number): boolean {
  return last === null || now - last > RETRY_AFTER_MS || last > now;
}

let refreshing = false;
/** Reloads the current address once. False means it was just tried, so tell the visitor instead. */
export function refreshStalePage(): boolean {
  // React can show the error screen again before the browser has left the page.
  if (refreshing) return true;
  try {
    const last = Number(sessionStorage.getItem(KEY)) || null;
    if (!mayRefresh(last, Date.now())) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Without storage a refresh could repeat forever.
    return false;
  }
  refreshing = true;
  window.location.reload();
  return true;
}
