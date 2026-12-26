import { Link } from "@tanstack/react-router";
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";

import { lovable } from "@/integrations/lovable-client";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 54" className={cn("h-9 w-auto", className)} aria-hidden="true">
      <rect width="40" height="54" rx="6" className="fill-paper" />
      <path
        d="M11 20c0-6 4-9.500 9-9.500s9 3.500 9 8.500c0 7-8 7-8 13.500"
        className="fill-none stroke-wine"
        strokeWidth="6"
        strokeLinecap="square"
      />
      <rect x="15" y="40" width="14" height="6" className="fill-ink" />
    </svg>
  );
}

export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-4 sm:px-6">
      <Link
        to="/"
        className="flex min-w-0 items-center gap-3 rounded-md focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
      >
        <LogoMark className="shrink-0" />
        <span className="truncate font-display text-2xl leading-none font-black tracking-wide uppercase">
          Mystery Output
        </span>
      </Link>
      <div className="flex items-center gap-2">{children}</div>
    </header>
  );
}

/** Reads "Dashboard" once the admin is signed in. */
export const AdminLink = forwardRef<HTMLAnchorElement, Omit<ComponentPropsWithoutRef<"a">, "href" | "target">>((props, ref) => {
  const { data: session } = lovable.auth.useSession();
  return (
    <Link to="/admin" ref={ref} {...props}>
      {session ? "Dashboard" : "Admin login"}
    </Link>
  );
});
AdminLink.displayName = "AdminLink";
