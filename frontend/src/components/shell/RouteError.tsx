"use client";

/**
 * Fallback for a page that threw while rendering. The portal layouts sit above the error boundary, so the
 * navigation, the bar and Ask Grok stay usable and every other page is one click away. It takes its theme from the
 * portal it is shown in (paper for the client portal, console for the employee portal).
 */
import { useEffect } from "react";
import { House, RefreshCw } from "lucide-react";
import { Button, LinkButton } from "@/components/ui";
import type { Portal } from "@/lib/types";
import { ArborMark } from "./Logo";

const HOME: Record<Portal, { href: string; label: string }> = {
  client: { href: "/client", label: "Back to Home" },
  employee: { href: "/employee", label: "Back to Command Center" },
};

/** The message a thrown value carries, if any. */
function detailOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  if (typeof error === "object" && error !== null && "message" in error) return String((error as { message: unknown }).message);
  return "An unexpected error occurred.";
}

export function RouteError({ portal, error, retry }: { portal: Portal; error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("A page failed to render", error);
  }, [error]);

  const home = HOME[portal];

  return (
    <div className="mx-auto flex min-h-[min(32rem,60dvh)] w-full max-w-xl flex-col justify-center py-8">
      <ArborMark size={28} />
      <h1 className="ui-title mt-6 text-[calc(1.5rem*var(--title-scale))]">This page hit a problem</h1>
      <p className="mt-2.5 text-sm leading-6 text-ink-2">
        Nothing was lost: your data is safe on the server. Try the page again, or carry on from another page.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button icon={<RefreshCw />} onClick={() => retry()}>
          Try again
        </Button>
        <LinkButton href={home.href} variant="secondary" icon={<House />}>
          {home.label}
        </LinkButton>
      </div>
      <dl role="alert" className="mt-8 border-t border-line pt-4">
        <dt className="ui-label">The page could not be displayed</dt>
        <dd className="mt-1.5 break-words font-mono text-xs leading-5 text-ink-3">{detailOf(error)}</dd>
      </dl>
    </div>
  );
}
