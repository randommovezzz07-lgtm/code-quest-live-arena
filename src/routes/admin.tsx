import { SignInButton, SignOutButton } from "@lovable.dev/lovable-auth-js";
import { createFileRoute, Link, Outlet, useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { z } from "zod";

import { AccountMenu } from "@/components/admin/account-menu";
import { BackHome, SiteHeader } from "@/components/brand";
import { DECK_ART } from "@/components/deck-art";
import { Button } from "@/components/ui/button";
import { useAccess } from "@/hooks/use-admin";
import { lovable } from "@/integrations/lovable-client";
import { DECK_KEYS } from "@/lib/game-rules";
import { cn } from "@/lib/utils";

const title = "Admin login | Mystery Output";
const description = "Sign in to create rooms, share join codes and run live Mystery Output games.";

export const Route = createFileRoute("/admin")({
  validateSearch: z.object({ error: z.string().optional(), error_description: z.string().optional() }),
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const { data: session } = lovable.auth.useSession();
  return session ? <SignedIn who={session.user.email ?? session.user.name ?? "this account"} /> : <Login />;
}

function Login() {
  const router = useRouter();
  const search = Route.useSearch();
  const [problem, setProblem] = useState<string | null>(null);
  const failed = search.error ? (search.error_description ?? "Sign-in did not complete. Please try again.") : null;
  const message = problem ?? failed;
  return (
    <div className="min-h-screen overflow-x-clip">
      <SiteHeader back={<BackHome />}>
        <Button asChild variant="ghost">
          <Link to="/play">Player login</Link>
        </Button>
      </SiteHeader>
      <main className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-12 pb-20 sm:px-6 lg:min-h-[75vh] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div>
          <h1 className="font-display text-7xl leading-[0.85] font-black uppercase sm:text-9xl">Admin login</h1>
          <p className="mt-6 max-w-lg text-xl text-pretty">
            Create rooms, hand out join codes, watch every player and run the clock.
          </p>
          <SignInButton
            client={lovable.auth}
            callbackURL="/admin"
            errorCallbackURL="/admin"
            locale="en"
            onSignedIn={() => void router.invalidate()}
            onError={(e) => setProblem(e.message)}
          >
            <Button size="xl" className="mt-8">
              Sign in as admin
            </Button>
          </SignInButton>
          {message && (
            <p role="alert" className="mt-4 font-medium text-wine-bright">
              {message}
            </p>
          )}
          <p className="mt-6 max-w-lg text-muted-foreground">
            Only the owner and the people they invite can get in. Invited? Open the link in your email first.
          </p>
        </div>
        <div className="relative mx-auto hidden aspect-[2/3] w-64 lg:block" aria-hidden="true">
          {DECK_KEYS.map((deck, i) => (
            <img
              key={deck}
              src={DECK_ART[deck]}
              alt=""
              width={640}
              height={960}
              className={cn(
                "absolute inset-0 size-full origin-bottom animate-deal rounded-xl object-cover shadow-stock ring-4 ring-paper",
                ["-translate-x-1/3 -rotate-[18deg]", "-translate-x-[12%] -rotate-6", "translate-x-[12%] rotate-6", "translate-x-1/3 rotate-[18deg]"][i],
              )}
              style={{ animationDelay: `${i * 90}ms` }}
            />
          ))}
        </div>
      </main>
    </div>
  );
}

const tab =
  "rounded-md px-3 py-2 text-sm font-bold text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring";

function SignedIn({ who }: { who: string }) {
  const router = useRouter();
  const access = useAccess();
  const admin = access.data?.admin ?? false;
  return (
    <div className="min-h-screen">
      <SiteHeader>
        {admin && (
          <nav className="hidden items-center sm:flex" aria-label="Admin">
            <Tabs owner={access.data?.owner ?? false} />
          </nav>
        )}
        <AccountMenu />
      </SiteHeader>
      {admin && (
        <nav className="flex px-1 sm:hidden" aria-label="Admin">
          <Tabs owner={access.data?.owner ?? false} />
        </nav>
      )}
      <main className="mx-auto max-w-7xl px-4 pt-6 pb-20 sm:px-6">
        {admin ? (
          <Outlet />
        ) : access.data ? (
          <Message title="Not an admin yet">
            <p>
              You are signed in as <span className="font-bold text-foreground">{who}</span>, which has no admin access. Ask the
              owner to invite this address, then sign in again.
            </p>
            <SignOutButton client={lovable.auth} callbackURL="/" onSignedOut={() => void router.invalidate()}>
              <Button size="xl" className="mt-8">
                Sign out
              </Button>
            </SignOutButton>
          </Message>
        ) : access.isError ? (
          <Message title="No connection">
            <p>We could not check your admin access.</p>
            <Button size="xl" className="mt-8" onClick={() => void access.refetch()}>
              Try again
            </Button>
          </Message>
        ) : (
          <p role="status" className="pt-20 text-center text-muted-foreground">
            Opening your dashboard
          </p>
        )}
      </main>
    </div>
  );
}

function Tabs({ owner }: { owner: boolean }) {
  return (
    <>
      <Link to="/admin" activeOptions={{ exact: true, includeSearch: false }} activeProps={{ className: "text-foreground" }} className={tab}>
        Rooms
      </Link>
      {owner && (
        <Link to="/admin/team" activeProps={{ className: "text-foreground" }} className={tab}>
          Admin team
        </Link>
      )}
    </>
  );
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl pt-12 text-lg text-muted-foreground">
      <h1 className="mb-5 font-display text-6xl leading-[0.9] font-black text-foreground uppercase">{title}</h1>
      {children}
    </div>
  );
}
