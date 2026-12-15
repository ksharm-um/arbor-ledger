"use client";

/**
 * Client portal frame: a top navigation bar over one scrolling column (no sidebar), a tab bar on phones,
 * and the Ask Grok panel docked beside the content from `xl` up.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { MotionConfig, motion } from "motion/react";
import { MessageCircle } from "lucide-react";
import { useAssistant, usePortal } from "@/components/providers/portal";
import { clientApi } from "@/lib/api";
import { cn, dateFull, initials } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { ActivityEvent } from "@/lib/types";
import { DemoModeSwitch } from "./DemoModeSwitch";
import { GrokAssistant } from "./GrokAssistant";
import { Logo } from "./Logo";
import { CLIENT_DESTINATIONS } from "./nav";
import {
  AiModeChip,
  AskGrokToggle,
  Avatar,
  DateChip,
  NAV_GLIDE,
  NavCount,
  NotificationsBell,
  StatusRows,
  UserMenu,
  isActivePath,
  useScrollReset,
  type NavItem,
} from "./parts";

/** Where a client-visible activity item leads. */
function activityHref(event: ActivityEvent): string {
  if (event.kind === "approval") return "/client/todo";
  if (event.kind === "message") return "/client/connect";
  if (event.kind === "upload" || event.workflow_id) return "/client/documents";
  return "/client";
}

/** The five destinations as text links; a surface pill glides to the active one. From `md` up. */
function TopNav({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <MotionConfig reducedMotion="user">
      <nav aria-label="Main" className="hidden md:block">
        <ul className="flex items-center gap-0.5">
          {items.map((item) => {
            const active = isActivePath(pathname, item.href, item.exact);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative inline-flex h-8 items-center gap-1.5 rounded-[var(--r-ctl)] px-2.5 text-[0.8125rem] font-medium transition-colors lg:px-3",
                    active ? "text-ink" : "text-ink-2 hover:bg-hover hover:text-ink",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="arbor-client-nav"
                      aria-hidden="true"
                      transition={NAV_GLIDE}
                      className="absolute inset-0 rounded-[var(--r-ctl)] bg-accent-soft"
                    />
                  ) : null}
                  {/* labels sit above the pill, so it passes behind them while it travels */}
                  <span className="relative z-[1]">{item.label}</span>
                  <NavCount count={item.count} label={item.countLabel} tone={item.countTone} className="relative z-[1]" />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </MotionConfig>
  );
}

/**
 * The link's name when it carries a count: the destination first, then the count ("To-do, 1 pending"). In the tab
 * bar the badge sits on the icon, before the label, so without it the link would read "1 pending to-dos To-do".
 */
function tabName(item: NavItem): string | undefined {
  return typeof item.count === "number" && item.count > 0 ? `${item.label}, ${item.count} pending` : undefined;
}

/** Phones: the same five destinations as a fixed tab bar that respects the safe area. */
function TabBar({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <MotionConfig reducedMotion="user">
      <nav
        aria-label="Main"
        data-tabbar=""
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <ul className="grid h-14 grid-cols-5">
          {items.map((item) => {
            const active = isActivePath(pathname, item.href, item.exact);
            const Icon = item.icon;
            return (
              <li key={item.href} className="min-w-0">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={tabName(item)}
                  className={cn(
                    "relative flex h-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium leading-none outline-offset-[-2px] transition-colors",
                    active ? "text-ink" : "text-ink-3",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="arbor-client-tabs"
                      aria-hidden="true"
                      transition={NAV_GLIDE}
                      className="absolute inset-x-[22%] -top-px h-0.5 rounded-full bg-accent"
                    />
                  ) : null}
                  <span className="relative">
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    <NavCount
                      count={item.count}
                      label={item.countLabel}
                      tone={item.countTone}
                      className="absolute -right-3 -top-1.5 ring-2 ring-canvas"
                    />
                  </span>
                  <span className="max-w-full truncate px-1">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </MotionConfig>
  );
}

export function ClientShell({ children }: { children: ReactNode }) {
  const { loginId, user, client } = usePortal();
  // Drop the outgoing activity, rows and open drawers before the next owner's first paint.
  const key = JSON.stringify([loginId, user.id, user.client_id, client?.id]);
  return <ClientWorkspace key={key}>{children}</ClientWorkspace>;
}

function ClientWorkspace({ children }: { children: ReactNode }) {
  const { client, user, meta } = usePortal();
  const assistant = useAssistant();
  const pathname = usePathname() ?? "";
  const scrollRef = useScrollReset<HTMLDivElement>();

  const todos = useApi(() => clientApi.todos(), { topics: ["approvals"] });
  const activity = useApi(() => clientApi.activity());

  const pendingTodos = todos.data ? todos.data.pending.length : null;

  const nav: NavItem[] = CLIENT_DESTINATIONS.map((item) =>
    item.href === "/client/todo" ? { ...item, count: pendingTodos, countLabel: "pending to-dos", countTone: "info" } : item,
  );

  const clientName = client?.name ?? user.name;

  return (
    <div data-portal="client" className="relative isolate h-dvh w-full overflow-hidden bg-canvas text-ink">
      {/* The one scroll container. The bar is pinned inside it, so pages scroll beneath the bar. */}
      <div
        ref={scrollRef}
        data-shell-scroll=""
        className="relative h-full overflow-y-auto overflow-x-hidden scroll-pt-[4.5rem] [--shell-top:3.5rem]"
      >
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/80 backdrop-blur-md">
          <div className="flex h-14 items-center gap-4 px-5 sm:px-8 md:grid md:grid-cols-[1fr_auto_1fr] md:px-6 lg:px-8">
            <div className="flex min-w-0 items-center">
              {/* a 36px-tall hit area around the 22px mark, so it is an easy target on phones */}
              <Link
                href="/client"
                aria-label="Arbor Ledger home"
                className="-mx-1.5 inline-flex h-9 shrink-0 items-center rounded-[var(--r-ctl)] px-1.5"
              >
                <Logo />
              </Link>
              <span aria-hidden="true" className="mx-3.5 hidden h-4 w-px shrink-0 bg-line-2 xl:block" />
              <span className="hidden min-w-0 truncate text-[0.8125rem] text-ink-2 xl:block" title={clientName}>
                {clientName}
              </span>
            </div>

            <TopNav items={nav} pathname={pathname} />

            <div className="ml-auto flex shrink-0 items-center gap-1.5 md:ml-0 md:justify-self-end">
              {/*
                What the bar has room for: a short date from lg, the full date from xl. How the bots are driven (the AI
                mode) is the firm's business, so the owner finds it in the account menu, not in the bar.
              */}
              <DateChip today={meta.today} short className="mr-2 hidden lg:inline xl:hidden" />
              <DateChip today={meta.today} className="mr-2 hidden xl:inline" />
              <NotificationsBell
                title="Recent activity"
                items={activity.data}
                loading={activity.loading}
                error={activity.error}
                onRetry={() => void activity.refresh()}
                storageKey={`arbor.notifications.client.${user.id}`}
                limit={8}
                hrefFor={activityHref}
                footer={{ href: "/client", label: "See everything on Home" }}
                emptyText="When the firm works on your books, updates show up here."
              />
              <AskGrokToggle active={assistant.isOpen} onClick={() => (assistant.isOpen ? assistant.close() : assistant.open())} />
              <div className="ml-1">
                <UserMenu portal="client" user={user} variant="avatar">
                  {(close) => (
                    <>
                      {client && (
                        <div className="border-b border-line px-3.5 py-3">
                          <p className="ui-label">Your controller</p>
                          <div className="mt-2 flex items-center gap-2.5">
                            <Avatar initials={initials(client.controller_name)} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[0.8125rem] font-medium leading-[1.125rem] text-ink">{client.controller_name}</p>
                              <p className="truncate text-xs leading-4 text-ink-3">{client.controller_title}</p>
                            </div>
                            <Link href="/client/connect" onClick={close} className="ui-btn ui-btn-secondary ui-btn-sm">
                              <span className="ui-btn-icon" aria-hidden="true">
                                <MessageCircle />
                              </span>
                              Message
                            </Link>
                          </div>
                        </div>
                      )}
                      {meta.hosted_demo && (
                        <div className="px-3.5 pt-2.5">
                          <p className="ui-label">Settings</p>
                          <DemoModeSwitch className="px-1" />
                        </div>
                      )}
                      <StatusRows
                        className="border-b border-line px-3.5 py-1"
                        rows={[
                          { label: meta.hosted_demo ? "Period" : "Books for", value: <span className="tabular-nums">{meta.period_label}</span> },
                          {
                            label: "Date",
                            title: "Demo date: all data is fictional and pinned to this day",
                            value: <span className="tabular-nums">{dateFull(meta.today)}</span>,
                          },
                          ...(!meta.hosted_demo ? [{ label: "AI mode", value: <AiModeChip ai={meta.ai} /> }] : []),
                        ]}
                      />
                    </>
                  )}
                </UserMenu>
              </div>
            </div>
          </div>
        </header>

        <div className="flex items-start">
          <main className="min-w-0 flex-1">
            <div className="@container mx-auto w-full max-w-6xl px-5 pb-28 pt-8 sm:px-8 sm:pt-12 md:pb-24">{children}</div>
          </main>
          <GrokAssistant portal="client" className="xl:sticky xl:top-14 xl:h-[calc(100dvh-3.5rem)]" />
        </div>
      </div>

      <TabBar items={nav} pathname={pathname} />
    </div>
  );
}
