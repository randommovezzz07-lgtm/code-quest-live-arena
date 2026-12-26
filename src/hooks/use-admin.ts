import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { lovable } from "@/integrations/lovable-client";
import { getAdminAccess } from "@/lib/admin.functions";

/** Keyed by account, so nothing one admin loaded is shown to the next person on the same computer. */
export function useAdminKey() {
  const { data: session } = lovable.auth.useSession();
  return { signedIn: !!session, key: ["admin", session?.user.id ?? "nobody"] as const };
}

export function useAccess() {
  const { signedIn, key } = useAdminKey();
  const load = useServerFn(getAdminAccess);
  return useQuery({ queryKey: [...key, "access"], queryFn: () => load(), enabled: signedIn, staleTime: 60_000 });
}
