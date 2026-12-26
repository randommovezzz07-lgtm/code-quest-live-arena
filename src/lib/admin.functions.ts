import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const roomId = z.uuid();
const settings = z.object({
  name: z.string().trim().min(1).max(60),
  maxPlayers: z.number().int().min(2).max(200),
  allowLateJoin: z.boolean(),
});

export const getAdminAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { holds } = await import("./admin.server");
    const [admin, owner] = await Promise.all([holds(context, "admin"), holds(context, "owner")]);
    return { admin, owner };
  });

export const getRooms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ offset: z.number().int().min(0) }).parse(d))
  .handler(async ({ context, data }) => {
    const { listRooms } = await import("./admin.server");
    return listRooms(context, data.offset);
  });

export const addRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => settings.parse(d))
  .handler(async ({ context, data }) => {
    const { createRoom } = await import("./admin.server");
    return createRoom(context, data);
  });

export const editRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => settings.extend({ roomId }).parse(d))
  .handler(async ({ context, data }) => {
    const { updateRoom } = await import("./admin.server");
    await updateRoom(context, data.roomId, data);
    return { ok: true };
  });

export const getRoomMonitor = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ roomId }).parse(d))
  .handler(async ({ context, data }) => {
    const { monitorRoom } = await import("./admin.server");
    return monitorRoom(context, data.roomId);
  });

export const runRoomAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        roomId,
        action: z.enum(["start", "pause", "resume", "next", "finish"]),
        from: z.number().int().min(0).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { controlRoom } = await import("./admin.server");
    return controlRoom(context, data.roomId, data.action, data.from);
  });

export const kickPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ roomId, playerId: z.uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { removePlayer } = await import("./admin.server");
    await removePlayer(context, data.roomId, data.playerId);
    return { ok: true };
  });

export const dropRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ roomId }).parse(d))
  .handler(async ({ context, data }) => {
    const { deleteRoom } = await import("./admin.server");
    await deleteRoom(context, data.roomId);
    return { ok: true };
  });

export const getInvitations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listInvitations } = await import("./admin.server");
    return listInvitations(context);
  });

export const sendInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: z.string().trim().toLowerCase().pipe(z.email()) }).parse(d))
  .handler(async ({ context, data }) => {
    const { inviteAdmin } = await import("./admin.server");
    return inviteAdmin(context, data.email, new URL(getRequest().url).origin);
  });

export const dropInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { removeInvitation } = await import("./admin.server");
    await removeInvitation(context, data.id);
    return { ok: true };
  });
