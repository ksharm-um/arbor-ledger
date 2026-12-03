/**
 * 404 for an address outside both portals (a mistyped link, an old bookmark): a way back to the landing page and into
 * either portal, in the landing page's dark theme. Unknown addresses under /client and /employee get their portal's
 * own 404 inside its shell (app/client/not-found.tsx, app/employee/not-found.tsx).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/shell/Logo";
import { CLIENT_DESTINATIONS, EMPLOYEE_DESTINATIONS, type Destination } from "@/components/shell/nav";
import { LinkButton } from "@/components/ui/button";
import { ThemeScope } from "@/lib/theme";

export const metadata: Metadata = { title: "Page not found · Arbor Ledger" };

/** "Home, To-do, Finances, Documents and Connect", from the navigation itself so the names always match. */
function pages(destinations: Destination[]): string {
  const labels = destinations.map((item) => item.label);
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}` : (labels[0] ?? "");
}

const DESTINATIONS = [
  { href: "/client", title: "Client portal", detail: pages(CLIENT_DESTINATIONS) },
  { href: "/employee", title: "Employee portal", detail: pages(EMPLOYEE_DESTINATIONS) },
];

export default function NotFound() {
  return (
    <ThemeScope theme="workspace" root className="flex min-h-dvh w-full flex-col bg-canvas text-ink">
      <header className="mx-auto w-full max-w-xl px-5 pt-5 sm:px-8 sm:pt-7">
        {/* a 40px-tall hit area around the 22px mark */}
        <Link href="/" aria-label="Arbor Ledger home" className="-mx-1.5 inline-flex h-10 items-center rounded-[var(--r-ctl)] px-1.5">
          <Logo />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 pb-20 pt-10 sm:px-8">
        <p className="ui-label">Error 404</p>
        <h1 className="ui-title mt-2 text-[calc(1.75rem*var(--title-scale))]">We could not find that page</h1>
        <p className="mt-3 text-sm leading-6 text-ink-2">
          The address may be mistyped, or the page may have moved. Pick a portal below, or start again from the landing page.
        </p>

        <ul className="mt-8 divide-y divide-line border-y border-line">
          {DESTINATIONS.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="group flex items-center justify-between gap-4 py-3.5">
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink underline-offset-4 group-hover:underline">{item.title}</span>
                  <span className="mt-0.5 block text-[0.8125rem] leading-5 text-ink-3">{item.detail}</span>
                </span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-7">
          <LinkButton href="/">Back to the landing page</LinkButton>
        </div>
      </main>
    </ThemeScope>
  );
}
