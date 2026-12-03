"use client";

/** Employee portal frame: navigation rail, command bar with the search palette, content area and the Ask Grok panel. */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRightLeft, CirclePause, MessagesSquare } from "lucide-react";
import { useAssistant, usePortal } from "@/components/providers/portal";
import { employeeApi } from "@/lib/api";
import { dateFull } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { ActivityEvent } from "@/lib/types";
import { DemoModeSwitch } from "./DemoModeSwitch";
import { GlobalSearch } from "./GlobalSearch";
import { GrokAssistant } from "./GrokAssistant";
import { Logo } from "./Logo";
import { EMPLOYEE_DESTINATIONS } from "./nav";
import {
  AiModeChip,
  AskGrokToggle,
  Marker,
  MenuButton,
  NotificationsBell,
  ShellContent,
  Sidebar,
  SidebarNav,
  StatusRows,
  TopBar,
  UserMenu,
  type NavItem,
} from "./parts";

function handoffHref(event: ActivityEvent): string {
  return event.workflow_id ? `/employee/workflows/${encodeURIComponent(event.workflow_id)}` : "/employee/workforce";
}

export function EmployeeShell({ children }: { children: ReactNode }) {
  const { user, meta } = usePortal();
  const assistant = useAssistant();
  const [menuOpen, setMenuOpen] = useState(false);

  const approvals = useApi(() => employeeApi.approvals("pending"), { topics: ["approvals"] });
  const handoffs = useApi(() => employeeApi.handoffs(12), { topics: ["activity", "workflows", "bots", "approvals"] });

  // Only decisions that wait on an employee count here; client authorizations sit in the client's To-do.
  const pendingDecisions = approvals.data
    ? approvals.data.filter((approval) => approval.status === "pending" && approval.audience === "employee").length
    : null;

  const nav: NavItem[] = EMPLOYEE_DESTINATIONS.map((item) =>
    item.href === "/employee"
      ? { ...item, count: pendingDecisions, countLabel: "pending decisions", countTone: "warn" }
      : item,
  );

  const closeMenu = () => setMenuOpen(false);

  return (
    <div data-portal="employee" className="relative isolate flex h-dvh w-full overflow-hidden bg-canvas text-ink">
      <Sidebar open={menuOpen} onClose={closeMenu} label="Employee portal navigation">
        <div className="flex h-12 shrink-0 items-center border-b border-line px-4">
          <Link
            href="/employee"
            onClick={closeMenu}
            aria-label="Arbor Ledger home"
            title={meta.firm_name}
            className="-mx-1.5 inline-flex h-9 items-center rounded-[var(--r-ctl)] px-1.5"
          >
            <Logo />
          </Link>
        </div>

        <SidebarNav items={nav} onNavigate={closeMenu} />

        <div className="shrink-0 border-t border-line">
          {meta.hosted_demo && (
            <div className="px-3 pt-1">
              <Link href="/client" onClick={closeMenu} className="flex min-h-10 items-center gap-2 rounded-[var(--r-ctl)] px-2 text-xs font-medium text-ink hover:bg-hover">
                <ArrowRightLeft size={15} aria-hidden="true" />
                Switch to client
              </Link>
              <DemoModeSwitch className="px-2" />
            </div>
          )}
          <StatusRows
            className="px-5 py-1"
            rows={[
              { label: "Period", value: <span className="truncate tabular-nums">{meta.period_label}</span> },
              ...(!meta.hosted_demo ? [{ label: "AI mode", value: <AiModeChip ai={meta.ai} href="/employee/admin" /> }] : []),
              {
                label: "Date",
                title: "Demo date: all data is fictional and pinned to this day",
                value: <span className="truncate tabular-nums">{dateFull(meta.today)}</span>,
              },
            ]}
          />
          <div className="border-t border-line p-2">
            <UserMenu portal="employee" user={user} />
          </div>
        </div>
      </Sidebar>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar>
          <MenuButton onClick={() => setMenuOpen(true)} expanded={menuOpen} />
          <GlobalSearch className="max-w-md" />
          <div className="hidden min-w-0 flex-1 sm:block" />
          {meta.system_paused && (
            <Link
              href="/employee/workforce"
              title="Emergency pause is on: no bot starts new work. Open Bots to resume."
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[var(--r-ctl)] px-2 text-xs font-medium text-danger-fg transition-colors hover:bg-danger-soft"
            >
              <CirclePause className="h-4 w-4 sm:hidden" strokeWidth={1.75} aria-hidden="true" />
              <Marker tone="danger" className="hidden sm:inline-block" />
              <span className="hidden sm:inline">Bots paused</span>
              <span className="sr-only sm:hidden">Bots paused</span>
            </Link>
          )}
          <Link href="/employee/messages" aria-label="Messages" title="Messages" className="ui-iconbtn shrink-0"><MessagesSquare size={18} /></Link>
          <NotificationsBell
            title="Bot handoffs"
            items={handoffs.data}
            loading={handoffs.loading}
            error={handoffs.error}
            onRetry={() => void handoffs.refresh()}
            storageKey={`arbor.notifications.employee.${user.id}`}
            limit={12}
            hrefFor={handoffHref}
            footer={{ href: "/employee/workforce", label: "Open the live handoff feed" }}
            showClient
            emptyText="Handoffs between bots appear here as workflows run."
          />
          <AskGrokToggle active={assistant.isOpen} onClick={() => (assistant.isOpen ? assistant.close() : assistant.open())} />
        </TopBar>
        <ShellContent>{children}</ShellContent>
      </div>

      <GrokAssistant portal="employee" />
    </div>
  );
}
