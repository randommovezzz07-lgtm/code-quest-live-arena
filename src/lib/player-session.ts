// The seat a player holds in a room. The tab's own copy wins, so two tabs can hold two players;
// the browser copy lets someone who closed the tab sit back down.
export interface Seat {
  code: string;
  token: string;
  name: string;
}
const key = (code: string) => `mystery-output:${code}`;
const LAST = "mystery-output:last";

function read(store: Storage, k: string): Seat | null {
  try {
    const v = JSON.parse(store.getItem(k) ?? "null") as Partial<Seat> | null;
    return v?.token && v.code && v.name ? { code: v.code, token: v.token, name: v.name } : null;
  } catch {
    return null;
  }
}
export function saveSeat(seat: Seat) {
  try {
    const v = JSON.stringify(seat);
    sessionStorage.setItem(key(seat.code), v);
    localStorage.setItem(key(seat.code), v);
    localStorage.setItem(LAST, v);
  } catch {
    // Storage is blocked: the player keeps playing until the page closes.
  }
}
export function findSeat(code: string): Seat | null {
  try {
    const own = read(sessionStorage, key(code));
    if (own) return own;
    const kept = read(localStorage, key(code));
    if (kept) sessionStorage.setItem(key(code), JSON.stringify(kept));
    return kept;
  } catch {
    return null;
  }
}
export function lastSeat(): Seat | null {
  try {
    return read(localStorage, LAST);
  } catch {
    return null;
  }
}
export function dropSeat(code: string) {
  try {
    sessionStorage.removeItem(key(code));
    localStorage.removeItem(key(code));
    if (read(localStorage, LAST)?.code === code) localStorage.removeItem(LAST);
  } catch {
    // Nothing was stored.
  }
}
