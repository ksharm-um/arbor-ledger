"use client";

import { actorLabel } from "@/lib/bots";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { Download, FilterX, ScrollText, Search } from "lucide-react";
import { ActorChip, GuardrailBadge } from "@/components/domain";
import { Panel, RefText, Section } from "@/components/fx";
import { usePortal, useToast } from "@/components/providers/portal";
import { Button, EmptyState, ErrorState, Input, LoadingBlock, Select, Spinner, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { employeeApi } from "@/lib/api";
import { dateShort, dateTime, downloadCsv, readableText, timeOnly, titleCase, toDate } from "@/lib/format";
import { useApi, useDebounced } from "@/lib/hooks";
import type { ActivityEvent, EventKind } from "@/lib/types";
import { cn } from "@/lib/utils";

const LIMIT = 300;
const PAGE = 100;

const KINDS: { id: EventKind; label: string }[] = [
  { id: "handoff", label: "Handoff" },
  { id: "tool_call", label: "Tool call" },
  { id: "guardrail", label: "Guardrail" },
  { id: "approval", label: "Approval" },
  { id: "decision", label: "Decision" },
  { id: "webhook", label: "Webhook" },
  { id: "message", label: "Message" },
  { id: "learning", label: "Learning" },
  { id: "payment", label: "Payment" },
  { id: "upload", label: "Upload" },
  { id: "status", label: "Status" },
  { id: "system", label: "System" },
];
const KIND_LABEL = new Map<string, string>(KINDS.map((k) => [k.id, k.label]));

function matches(event: ActivityEvent, needle: string): boolean {
  if (!needle) return true;
  // the raw text and the text as shown (dates read "Nov 24" on screen), so either finds the event
  return [event.title, event.detail, readableText(event.title), readableText(event.detail), event.actor, event.actor_label, event.tool, event.workflow_id]
    .filter(Boolean)
    .some((text) => String(text).toLowerCase().includes(needle));
}

const DASH = <span className="text-ink-3">—</span>;
const DOT = (
  <span aria-hidden="true" className="text-ink-4">
    ·
  </span>
);

function kindLabel(event: ActivityEvent): string {
  return KIND_LABEL.get(event.kind) ?? titleCase(event.kind);
}

/** What happened in one line, and then its kind, tool (mono) and detail in a quieter line under it. */
function EventText({ event, wrap = false }: { event: ActivityEvent; wrap?: boolean }) {
  const title = readableText(event.title);
  const detail = readableText(event.detail);
  const full = [title, kindLabel(event), event.tool, detail].filter(Boolean).join(" · ");
  return (
    <>
      <p className={cn("text-[0.8125rem] leading-5 text-ink", !wrap && "truncate")} title={wrap ? undefined : full}>
        {title}
      </p>
      <p className={cn("text-xs leading-5 text-ink-3", wrap ? "line-clamp-2" : "truncate")} title={wrap ? undefined : full}>
        {kindLabel(event)}
        {event.tool ? (
          <>
            {" "}
            {DOT} <span className="font-mono tracking-[-0.01em] text-ink-2">{event.tool}</span>
          </>
        ) : null}
        {detail ? (
          <>
            {" "}
            {DOT} {detail}
          </>
        ) : null}
      </p>
    </>
  );
}

/** The client (a link to its 360) or "Firm", and the workflow id (a link to the workflow). */
function Target({ event, stacked = false }: { event: ActivityEvent; stacked?: boolean }) {
  return (
    <span className={cn("flex min-w-0", stacked ? "flex-col items-start" : "flex-wrap items-center gap-x-2.5")}>
      {event.client_id ? (
        <Link
          href={`/employee/clients/${encodeURIComponent(event.client_id)}`}
          // padding plus the same negative margin: a 28px hit area without moving the text
          className="-my-1 rounded-[4px] py-1 text-[0.8125rem] leading-5 text-ink-2 underline-offset-4 transition-colors hover:text-ink hover:underline"
        >
          {event.client_name ?? event.client_id}
        </Link>
      ) : (
        <span className="text-[0.8125rem] leading-5 text-ink-3">Firm</span>
      )}
      {event.workflow_id ? (
        <RefText href={`/employee/workflows/${encodeURIComponent(event.workflow_id)}`}>{event.workflow_id}</RefText>
      ) : null}
    </span>
  );
}

/**
 * Keyed by the filter signature, so "show more" starts over whenever the filters change.
 *
 * Where the panel is wide (56rem and up) the events are a table that fits it: time, actor, target and guardrail take
 * only the width their content needs, and the event takes the rest, on two lines (what happened; kind, tool and
 * detail). Narrower, each event is a list item: what happened, its detail, then when, who and where, with the
 * guardrail tile beside it. Nothing scrolls sideways at any width.
 */
function AuditTable({ rows }: { rows: ActivityEvent[] }) {
  const [visible, setVisible] = useState(PAGE);
  const shown = rows.slice(0, visible);
  return (
    <>
      <Table wrapperClassName="hidden @4xl:block">
        <THead>
          <Tr>
            <Th className="w-px whitespace-nowrap">Time</Th>
            <Th className="w-px whitespace-nowrap">Actor</Th>
            <Th>Event</Th>
            <Th className="w-px whitespace-nowrap">Target</Th>
            <Th className="w-px whitespace-nowrap">Guardrail</Th>
          </Tr>
        </THead>
        <TBody>
          {shown.map((event) => (
            <Tr key={event.id}>
              <Td className="w-px whitespace-nowrap py-2 align-top">
                <time
                  dateTime={event.ts}
                  title={event.ts}
                  className="flex flex-col font-mono text-xs leading-5 tabular-nums tracking-[-0.01em]"
                >
                  <span className="text-ink-2">{dateShort(event.ts)}</span>
                  <span className="text-ink-3">{timeOnly(event.ts)}</span>
                </time>
              </Td>
              <Td className="w-px whitespace-nowrap py-2 align-top">
                <ActorChip actor={event.actor} actorType={event.actor_type} label={event.actor_label || undefined} />
              </Td>
              {/* width: 100% with max-width: 0 lets this one column take the rest of the row and truncate */}
              <Td className="w-full max-w-0 py-2 align-top">
                <EventText event={event} />
              </Td>
              <Td className="w-px whitespace-nowrap py-2 align-top">
                <Target event={event} stacked />
              </Td>
              <Td className="w-px py-2 align-top">
                <span className="flex h-5 items-center">
                  {event.verdict ? <GuardrailBadge klass={event.verdict} compact /> : DASH}
                </span>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>

      <ul aria-label="Audit events" className="divide-y divide-line @4xl:hidden">
        {shown.map((event) => (
          <li key={event.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1">
              <EventText event={event} wrap />
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-ink-3">
                <time dateTime={event.ts} title={event.ts} className="font-mono tabular-nums tracking-[-0.01em]">
                  {dateTime(event.ts)}
                </time>
                {DOT}
                <ActorChip actor={event.actor} actorType={event.actor_type} label={event.actor_label || undefined} />
                {DOT}
                <Target event={event} />
              </div>
            </div>
            {event.verdict ? (
              <span className="flex h-5 shrink-0 items-center">
                <GuardrailBadge klass={event.verdict} compact />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {rows.length > visible ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 sm:px-5">
          <p className="text-xs tabular-nums text-ink-3">
            Showing {shown.length.toLocaleString("en-US")} of {rows.length.toLocaleString("en-US")}
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setVisible((v) => v + PAGE)}>
              Show {Math.min(PAGE, rows.length - visible)} more
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setVisible(rows.length)}>
              Show all
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Every event the control plane recorded, filterable by kind, client and text, exportable as it is filtered. */
export function AuditLogTab() {
  const { meta } = usePortal();
  const { toast } = useToast();
  const kindId = useId();
  const clientSelectId = useId();
  const [kind, setKind] = useState("");
  const [clientId, setClientId] = useState("");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounced(query, 150);
  const needle = debouncedQuery.trim().toLowerCase();

  const audit = useApi(
    () => employeeApi.audit({ limit: LIMIT, kind: kind || undefined, client_id: clientId || undefined }),
    { deps: [kind, clientId], topics: ["activity"], keepPrevious: false },
  );
  const clients = useApi(() => employeeApi.clients(), { topics: [], pollMs: 0 });

  const rows = useMemo(
    () =>
      (audit.data ?? [])
        .filter((event) => matches(event, needle))
        .sort((a, b) => (toDate(b.ts)?.getTime() ?? 0) - (toDate(a.ts)?.getTime() ?? 0)),
    [audit.data, needle],
  );
  const filtered = Boolean(kind || clientId || needle);
  const total = audit.data?.length ?? 0;
  const canExport = rows.length > 0 && query === debouncedQuery;

  const clearFilters = () => {
    setKind("");
    setClientId("");
    setQuery("");
  };

  const exportCsv = () => {
    if (!canExport) return;
    downloadCsv(`arbor-ledger-audit-log-${meta.today}`, [
      ["Time", "Actor", "Actor type", "Kind", "Title", "Detail", "Tool", "Guardrail class", "Client", "Client ID", "Workflow", "Handed to", "Evidence", "Client visible", "Event ID"],
      ...rows.map((e) => [
        e.ts,
        e.actor_type === "bot" ? actorLabel(e.actor_label || e.actor) : e.actor_label || e.actor,
        e.actor_type,
        e.kind,
        e.title,
        e.detail,
        e.tool,
        e.verdict,
        e.client_name,
        e.client_id,
        e.workflow_id,
        e.to_bot,
        e.evidence_refs.join(" "),
        e.client_visible ? "yes" : "no",
        e.id,
      ]),
    ]);
    toast({ title: `Exported ${rows.length.toLocaleString("en-US")} audit ${rows.length === 1 ? "event" : "events"}`, tone: "success" });
  };

  return (
    <Section
      title="Audit trail"
      description="Every bot tool call, handoff, guardrail verdict and human decision, newest first."
      action={
        <>
          <span className="flex items-center gap-2 text-xs tabular-nums text-ink-3" role="status">
            {audit.refreshing ? <Spinner className="h-3.5 w-3.5 text-accent-fg" /> : null}
            {audit.data ? (
              <span>
                {rows.length.toLocaleString("en-US")}
                {rows.length !== total ? ` of ${total.toLocaleString("en-US")}` : ""} {rows.length === 1 ? "event" : "events"}
                {total >= LIMIT ? ` (latest ${LIMIT})` : ""}
              </span>
            ) : null}
          </span>
          <Button size="sm" variant="secondary" icon={<Download />} onClick={exportCsv} disabled={!canExport}>
            Export CSV
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={kindId} className="sr-only">
          Kind
        </label>
        <Select id={kindId} value={kind} onChange={(e) => setKind(e.target.value)} className="w-auto min-w-[9.5rem] flex-[0_1_auto]">
          <option value="">All kinds</option>
          {KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </Select>
        <label htmlFor={clientSelectId} className="sr-only">
          Client
        </label>
        <Select
          id={clientSelectId}
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          disabled={clients.loading && !clients.data}
          className="w-auto min-w-[11rem] flex-[0_1_auto]"
        >
          <option value="">All clients</option>
          {(clients.data ?? []).map((row) => (
            <option key={row.client.id} value={row.client.id}>
              {row.client.name}
            </option>
          ))}
        </Select>
        <div className="relative min-w-[12rem] flex-1 @2xl:max-w-sm">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Title, detail, actor or tool"
            aria-label="Filter audit events by text"
            className="pl-8"
          />
        </div>
        <Button variant="ghost" icon={<FilterX />} onClick={clearFilters} disabled={!kind && !clientId && query === ""}>
          Clear
        </Button>
      </div>
      {clients.error && !clients.data ? (
        <p className="mt-2 text-xs leading-5 text-danger-fg">
          The client list could not be loaded, so the client filter is unavailable.{" "}
          <button type="button" className="rounded-[4px] font-medium underline underline-offset-2" onClick={() => void clients.refresh()}>
            Try again
          </button>
        </p>
      ) : null}

      {/* the panel is the size container the events lay out against */}
      <Panel padded={false} className="@container mt-4 overflow-hidden">
        {audit.loading && !audit.data ? (
          <div className="p-4 sm:p-5">
            <LoadingBlock rows={8} />
          </div>
        ) : audit.error && !audit.data ? (
          <div className="p-4 sm:p-5">
            <ErrorState error={audit.error} onRetry={() => void audit.refresh()} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ScrollText />}
            title={filtered ? "No events match these filters" : "No audit events yet"}
            description={
              filtered
                ? "Try a different kind or client, or clear the text filter."
                : "Events appear here as soon as a bot calls a tool, hands off work, or a person makes a decision."
            }
            action={
              filtered ? (
                <Button variant="secondary" size="sm" icon={<FilterX />} onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <AuditTable key={`${kind}|${clientId}|${needle}`} rows={rows} />
        )}
      </Panel>
    </Section>
  );
}
