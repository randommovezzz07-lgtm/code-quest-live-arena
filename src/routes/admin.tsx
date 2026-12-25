import { SignInButton, SignOutButton } from "@lovable.dev/lovable-auth-js";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { SiteHeader } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable-client";

const title = "Admin login | Mystery Output";
const description = "Sign in to host Mystery Output games.";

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
  component: Admin,
});

function Admin() {
  const router = useRouter();
  const search = Route.useSearch();
  const { data: session } = lovable.auth.useSession();
  const [problem, setProblem] = useState<string | null>(null);
  const failed = search.error ? (search.error_description ?? "Sign-in did not complete. Please try again.") : null;
  const message = problem ?? (session ? null : failed);
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 pt-16 pb-20 sm:px-6">
        <h1 className="font-display text-6xl leading-[0.9] font-black uppercase sm:text-8xl">Admin login</h1>
        {session ? (
          <>
            <p className="mt-6 text-lg">
              Signed in as <span className="font-bold">{session.user.name ?? session.user.email ?? "admin"}</span>.
            </p>
            <p className="mt-2 text-lg text-muted-foreground">
              The room dashboard is not finished yet, so rooms cannot be created from here.
            </p>
            <SignOutButton client={lovable.auth} callbackURL="/" onSignedOut={() => void router.invalidate()} onError={(e) => setProblem(e.message)}>
              <Button variant="secondary" size="xl" className="mt-8">
                Sign out
              </Button>
            </SignOutButton>
          </>
        ) : (
          <>
            <p className="mt-6 text-lg text-muted-foreground">For the owner and the people they invite.</p>
            <SignInButton
              client={lovable.auth}
              callbackURL="/admin"
              errorCallbackURL="/admin"
              locale="en"
              onSignedIn={() => void router.invalidate()}
              onError={(e) => setProblem(e.message)}
            >
              <Button size="xl" className="mt-8">
                Sign in
              </Button>
            </SignInButton>
          </>
        )}
        {message && (
          <p role="alert" className="mt-4 font-medium text-wine-bright">
            {message}
          </p>
        )}
      </main>
    </div>
  );
}
