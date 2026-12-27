import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it } from "vitest";

import { catchUp } from "@/hooks/use-room";

it("a change during a slow request still reaches the player", async () => {
  let room = "question";
  const client = new QueryClient();
  const queryKey = ["player", "one"];
  const observer = new QueryObserver(client, {
    queryKey,
    queryFn: async () => {
      const seen = room;
      await new Promise((r) => setTimeout(r, 20));
      return seen;
    },
  });
  const stop = observer.subscribe(() => undefined);
  await new Promise((r) => setTimeout(r, 5));
  room = "reveal";
  await catchUp(client, queryKey, (o) => observer.refetch(o));
  expect(observer.getCurrentResult().data).toBe("reveal");
  stop();
});
