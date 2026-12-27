import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { GAME_MS } from "@/lib/game-rules";

/** Calls `onRing` soon after anything in the room changes, at most once per `gap`. */
export function useRoomRing(roomId: string | undefined, onRing: () => void, gap = 1_500) {
  const ring = useRef(onRing);
  useEffect(() => {
    ring.current = onRing;
  });
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!roomId) return;
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let joined = false;
    const fire = () => {
      if (timer) return;
      // A little spread keeps a full room from asking at the same instant.
      const wait = Math.max(0, last + gap - Date.now()) + Math.random() * 200;
      timer = setTimeout(() => {
        timer = undefined;
        last = Date.now();
        ring.current();
      }, wait);
    };
    const channel = supabase
      .channel(`room:${roomId}`, { config: { private: true } })
      .on("broadcast", { event: "changed" }, fire)
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
        if (status !== "SUBSCRIBED") return;
        // Rings missed while disconnected are not replayed.
        if (joined) fire();
        joined = true;
      });
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [roomId, gap]);
  return connected;
}

/**
 * Fetches the room as it is from now on. A request already on its way may have been answered before
 * the change that called for this one, so it is left to finish and then asked again.
 */
export async function catchUp(client: QueryClient, queryKey: QueryKey, refetch: (o: { cancelRefetch: false }) => Promise<unknown>) {
  if (client.isFetching({ queryKey, exact: true })) await refetch({ cancelRefetch: false });
  await refetch({ cancelRefetch: false });
}

/** The room's clock on this screen. `at` is the performance.now() moment that `elapsedMs` was true. */
export function useRoomClock(elapsedMs: number, at: number, running: boolean): number {
  const [now, setNow] = useState(at);
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(performance.now());
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [running, at]);
  return running ? Math.min(GAME_MS, elapsedMs + Math.max(0, now - at)) : elapsedMs;
}

/** Runs a request and notes the moment its answer describes: halfway through the round trip. */
export async function stamped<T>(run: () => Promise<T>): Promise<{ data: T; at: number }> {
  const sent = performance.now();
  const data = await run();
  return { data, at: sent + (performance.now() - sent) / 2 };
}
