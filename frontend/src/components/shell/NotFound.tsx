"use client";

/**
 * The 404 inside a portal: an address under /client or /employee that matches no page. It renders in the shell's
 * content column, so the navigation, search and Ask Grok stay where they are, and the tab says "Page not found".
 */
import { usePathname } from "next/navigation";
import { House } from "lucide-react";
import { LinkButton } from "@/components/ui";
import type { Portal } from "@/lib/types";
import { usePageTitle } from "./title";

const COPY: Record<Portal, { href: string; label: string; hint: string }> = {
  client: {
    href: "/client",
    label: "Back to Home",
    hint: "Pick a page from the navigation, or start again from Home.",
  },
  employee: {
    href: "/employee",
    label: "Back to Command Center",
    hint: "Pick a page from the navigation, or search for a client, workflow or document.",
  },
};

export function PortalNotFound({ portal }: { portal: Portal }) {
  const pathname = usePathname() ?? "";
  usePageTitle("Page not found");
  const copy = COPY[portal];

  return (
    <div className="mx-auto flex min-h-[min(32rem,60dvh)] w-full max-w-xl flex-col justify-center py-8">
      <p className="ui-label">Error 404</p>
      <h1 className="ui-title mt-2 text-[calc(1.5rem*var(--title-scale))]">We could not find that page</h1>
      <p className="mt-2.5 text-sm leading-6 text-ink-2">The address may be mistyped, or the page may have moved. {copy.hint}</p>
      <div className="mt-6">
        <LinkButton href={copy.href} icon={<House />}>
          {copy.label}
        </LinkButton>
      </div>
      <dl className="mt-8 border-t border-line pt-4">
        <dt className="ui-label">Address</dt>
        <dd className="mt-1.5 break-all font-mono text-xs leading-5 text-ink-3">{pathname}</dd>
      </dl>
    </div>
  );
}
