import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { LANGUAGE_KEYS, normalizeCode, normalizeRoll, ROLL_NUMBER, TOTAL_QUESTIONS } from "./game-rules";

const token = z.string().regex(/^[0-9a-f]{64}$/);
const language = z.enum(LANGUAGE_KEYS);
const position = z.number().int().min(0).max(TOTAL_QUESTIONS - 1);

export const joinGame = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        code: z.string().transform(normalizeCode).pipe(z.string().length(6)),
        rollNumber: z.string().transform(normalizeRoll).pipe(z.string().regex(ROLL_NUMBER)),
        language,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { joinRoom } = await import("./game.server");
    return joinRoom(data.code, data.rollNumber, data.language);
  });

export const getPlayerState = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const { playerState } = await import("./game.server");
    return playerState(data.token);
  });

export const sendAnswer = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, position, choice: z.number().int().min(0).max(3) }).parse(d))
  .handler(async ({ data }) => {
    const { submitAnswer } = await import("./game.server");
    return submitAnswer(data.token, data.position, data.choice);
  });

export const sendJoker = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, position }).parse(d))
  .handler(async ({ data }) => {
    const { playJoker } = await import("./game.server");
    return playJoker(data.token, data.position);
  });

export const setLanguage = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, language }).parse(d))
  .handler(async ({ data }) => {
    const { changeLanguage } = await import("./game.server");
    return changeLanguage(data.token, data.language);
  });

export const leaveGame = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, lobbyOnly: z.boolean().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { leaveRoom } = await import("./game.server");
    return leaveRoom(data.token, data.lobbyOnly);
  });
