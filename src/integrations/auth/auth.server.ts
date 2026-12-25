// Created by the Lovable Auth integration. Edit to tune SDK options; it is
// only re-created when deleted.
import { createAuthServer, type AuthServer } from "@lovable.dev/lovable-auth-js/server";

import { AUTH_SETUP } from "@/integrations/auth/setup";

let instance: AuthServer | null = null;

export function getAuth(): AuthServer {
  if (!instance) {
    instance = createAuthServer({
      setup: AUTH_SETUP,
      trustRequestOrigin: true,
      errorURL: "/admin",
      hooks: {
        session: {
          create: {
            // Roles only add access, so a failed lookup signs the person in without one instead of locking them out.
            before: async ({ user }) => {
              try {
                const { claimInvitation } = await import("@/lib/admin.server");
                await claimInvitation(user);
              } catch (error) {
                console.error("Could not check the admin invitation", error);
              }
            },
          },
        },
      },
    });
  }
  return instance;
}
