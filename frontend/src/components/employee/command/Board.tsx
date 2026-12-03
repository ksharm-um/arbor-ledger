"use client";

import { Children, Fragment, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, CircleCheck, Hourglass } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { Marker } from "@/components/domain";
import { EmptyLine, Section } from "@/components/fx";
import { cn } from "@/lib/utils";
import type { Approval, PortfolioRow, Workflow } from "@/lib/types";
import { DecisionCard } from "./DecisionsQueue";
import { clientHref, requestsBeyond, type ClientRequests } from "./helpers";
import { WorkflowCard } from "./WorkflowCard";

type LaneTone = "amber" | "teal" | "blue" | "rose";

/** A client named in a sentence; the vertical padding gives the inline link a finger-sized hit area without moving the line. */
const CLIENT_LINK = "py-1.5 font-medium text-ink-2 underline-offset-2 transition-colors hover:text-ink hover:underline";

/**
 * One column of the board: a small title with its marker and count, then compact cards (and any closing lines), or
 * one dim line when the lane is empty.
 */
function Lane({
  title,
  tone,
  count,
  empty,
  footer,
  children,
}: {
  title: string;
  tone: LaneTone;
  count: number;
  empty: ReactNode;
  /** lines under the cards, counted in `count` */
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const cards = Children.toArray(children);
  return (
    <section aria-label={title} className="@container min-w-0">
      <h3 className="flex h-7 items-center gap-2 text-[0.8125rem] font-medium leading-5 text-ink">
        <Marker tone={count > 0 ? tone : "slate"} />
        <span className="truncate">{title}</span>
        <span className="font-mono text-xs tabular-nums text-ink-3">{count}</span>
      </h3>
      {count > 0 ? (
        <>
          {/* a lane as wide as the page (lanes stacked) lays its cards two-up */}
          {cards.length > 0 ? <div className="mt-2 grid gap-2.5 @lg:grid-cols-2">{cards}</div> : null}
          {footer}
        </>
      ) : (
        <div className="mt-1 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] leading-5 text-ink-3">{empty}</div>
      )}
    </section>
  );
}

function BrowseWorkflows() {
  return (
    <LinkButton size="sm" variant="ghost" href="/employee/workflows" className="-ml-2.5">
      Browse workflows
    </LinkButton>
  );
}

function requestsWord(n: number): string {
  return n === 1 ? "1 request is" : `${n} requests are`;
}

/** "Kerrytown Coffee Roasters", "A and B", "A, B and C", each name a link to the client. */
function ClientNames({ clients }: { clients: ClientRequests[] }) {
  return (
    <>
      {clients.map((c, index) => (
        <Fragment key={c.clientId}>
          {index > 0 ? (index === clients.length - 1 ? " and " : ", ") : null}
          <Link href={clientHref(c.clientId)} className={CLIENT_LINK}>
            {c.clientName}
          </Link>
        </Fragment>
      ))}
    </>
  );
}

/** One client's to-dos that no card on the board stands for, as a line under the waiting lane's cards. */
function RequestLine({ request }: { request: ClientRequests }) {
  const more = request.shown > 0 ? " more" : "";
  return (
    <p className="flex items-start gap-2 text-[0.8125rem] leading-5 text-ink-3">
      <Marker tone="blue" className="mt-[7px]" />
      <span className="min-w-0">
        {request.count === 1 ? `1${more} request is` : `${request.count}${more} requests are`} waiting on{" "}
        <Link href={clientHref(request.clientId)} className={CLIENT_LINK}>
          {request.clientName}
        </Link>
        .
      </span>
    </p>
  );
}

/**
 * The open work on the Command Center as three lanes, by whose move it is:
 *   Needs you        decisions for the employee (and any review workflow without its decision package)
 *   Running          workflows the bots are moving; a light on the card while a bot is on it
 *   Waiting / blocked work waiting on a client, and work a guardrail or an error has stopped. Client to-dos that no
 *                    workflow card stands for (a receipt asked for on its own) close the lane as one line per client,
 *                    so the lane agrees with the "Waiting on clients" figure and the portfolio.
 * An empty lane is one dim line; when all three are empty the board is a single line, which still names any client
 * to-dos that are open.
 */
export function WorkBoard({
  decisions,
  blocked,
  active,
  portfolio,
}: {
  decisions: Approval[];
  blocked: Workflow[];
  active: Workflow[];
  portfolio: PortfolioRow[];
}) {
  const decided = new Set(decisions.map((a) => a.workflow_id).filter((id): id is string => Boolean(id)));
  const review = active.filter((wf) => wf.status === "awaiting_employee" && !decided.has(wf.id));
  const running = active.filter((wf) => wf.status === "running" || wf.status === "queued");
  const waiting = active.filter((wf) => wf.status === "awaiting_client");
  // one card per workflow: a blocked workflow with its decision pending is that decision's card under "Needs you"
  const stopped = blocked.filter((wf) => !decided.has(wf.id));
  const held = [...stopped, ...waiting];
  const requests = requestsBeyond(portfolio, waiting);
  const requestCount = requests.reduce((sum, r) => sum + r.count, 0);
  const needsYou = decisions.length + review.length;
  const allClear = needsYou === 0 && running.length === 0 && held.length === 0;

  return (
    <Section
      title="Open work"
      action={
        <LinkButton size="sm" variant="ghost" href="/employee/workflows" iconRight={<ArrowRight />} className="-mr-2.5">
          All workflows
        </LinkButton>
      }
      contentClassName={allClear ? "pt-1.5" : undefined}
    >
      {allClear ? (
        // the action sits after the sentence when there is room and drops under it (aligned with the text) when not
        <div className="flex flex-wrap items-center justify-between gap-x-6">
          {requestCount === 0 ? (
            <EmptyLine icon={<CircleCheck />} className="min-w-0 flex-[1_1_22rem] [text-wrap:pretty]">
              All clear. Nothing is waiting on you, no bot is mid-task, and nothing is held up.
            </EmptyLine>
          ) : (
            <EmptyLine icon={<Hourglass />} className="min-w-0 flex-[1_1_22rem] [text-wrap:pretty]">
              Nothing is waiting on you and no bot is mid-task. {requestsWord(requestCount)} waiting on{" "}
              {requests.length <= 3 ? <ClientNames clients={requests} /> : `${requests.length} clients`}.
            </EmptyLine>
          )}
          <span className="pl-[1.625rem]">
            <BrowseWorkflows />
          </span>
        </div>
      ) : (
        <div className="@container">
          <div className="grid gap-x-4 gap-y-7 @3xl:grid-cols-3">
            <Lane
              title="Needs you"
              tone="amber"
              count={needsYou}
              empty={
                <>
                  <span>Nothing is waiting on you.</span>
                  <BrowseWorkflows />
                </>
              }
            >
              {decisions.map((approval) => (
                <DecisionCard key={approval.id} approval={approval} />
              ))}
              {review.map((wf) => (
                <WorkflowCard key={wf.id} workflow={wf} />
              ))}
            </Lane>
            <Lane title="Running" tone="teal" count={running.length} empty="No bots are working right now.">
              {running.map((wf) => (
                <WorkflowCard key={wf.id} workflow={wf} />
              ))}
            </Lane>
            <Lane
              title="Waiting on client / blocked"
              tone={stopped.length > 0 ? "rose" : "blue"}
              count={held.length + requestCount}
              empty="Nothing is waiting on a client or blocked."
              footer={
                requests.length > 0 ? (
                  // under the cards with the cards' gap; alone, where the empty line would sit
                  <div className={cn("space-y-1", held.length > 0 ? "mt-3" : "mt-2")}>
                    {requests.map((request) => (
                      <RequestLine key={request.clientId} request={request} />
                    ))}
                  </div>
                ) : null
              }
            >
              {held.map((wf) => (
                <WorkflowCard key={wf.id} workflow={wf} />
              ))}
            </Lane>
          </div>
        </div>
      )}
    </Section>
  );
}
