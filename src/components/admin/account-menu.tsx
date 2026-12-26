import { ManageAccountButton, SignOutButton } from "@lovable.dev/lovable-auth-js";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { lovable } from "@/integrations/lovable-client";

export function AccountMenu() {
  const router = useRouter();
  const { data: session } = lovable.auth.useSession();
  if (!session) return null;
  const { user } = session;
  const label = user.name ?? user.email ?? "Admin";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-lg" className="rounded-full" aria-label={`Account: ${label}`}>
          <Avatar className="size-9">
            {user.image && <AvatarImage src={user.image} alt="" />}
            <AvatarFallback className="bg-paper font-bold text-ink">{label.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-2">
        <div className="px-2 pt-1 pb-3">
          <p className="truncate font-bold">{label}</p>
          {user.name && user.email && <p className="truncate text-sm text-muted-foreground">{user.email}</p>}
        </div>
        <ManageAccountButton client={lovable.auth} locale="en" onError={(e) => toast.error(e.message)}>
          <Button variant="ghost" className="w-full justify-start">
            Manage account
          </Button>
        </ManageAccountButton>
        <SignOutButton
          client={lovable.auth}
          callbackURL="/"
          onSignedOut={() => void router.invalidate()}
          onError={(e) => toast.error(e.message)}
        >
          <Button variant="ghost" className="w-full justify-start">
            Sign out
          </Button>
        </SignOutButton>
      </PopoverContent>
    </Popover>
  );
}
