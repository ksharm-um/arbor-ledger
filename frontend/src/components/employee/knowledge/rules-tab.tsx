"use client";

import { useMemo, useState } from "react";
import { ArrowRight, BookOpen } from "lucide-react";
import { Button, Card, EmptyState, Select, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { GuardrailBadge, StatusChip, ruleParts } from "@/components/domain";
import { SegmentBar } from "@/components/fx";
import { readableText } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Rule, RuleStatus, TestRun } from "@/lib/types";

type StatusFilter = "all" | "published" | "proposed" | "rejected" | "rolled_back";

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "published", label: "Published" },
  { id: "proposed", label: "Proposed" },
  { id: "rejected", label: "Rejected" },
  { id: "rolled_back", label: "Rolled back" },
];

const STATUS_RANK: Record<RuleStatus, number> = { proposed: 0, approved: 1, published: 2, rolled_back: 3, rejected: 4 };

/** "A bill from Mitten Coffee Importers arrives" - the rule's condition without the leading "When". */
function conditionText(rule: Rule): string {
  const when = ruleParts(rule).when.replace(/^When\s+/i, "");
  return when.charAt(0).toUpperCase() + when.slice(1);
}

/** A single-choice filter: one track of toggle buttons (`aria-pressed`) that scrolls sideways when it does not fit. */
function SegmentFilter({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: string; label: string; count?: number | null }[];
  value: string;
  onChange: (id: string) => void;
  /** accessible name of the group */
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar -m-1 flex min-w-0 max-w-full overflow-x-auto p-1">
      <div className="inline-flex shrink-0 items-center gap-0.5 rounded-[var(--r-ctl)] border border-line bg-well p-0.5">
        {options.map((option) => {
          const active = option.id === value;
          const hasCount = option.count !== null && option.count !== undefined;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.id)}
              className={cn(
                "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[calc(var(--r-ctl)-2px)] px-2.5 text-[0.8125rem] font-medium leading-none transition-colors",
                active ? "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--line-2)]" : "text-ink-3 hover:bg-hover hover:text-ink",
              )}
            >
              {option.label}
              {hasCount ? (
                // ink-4 is the disabled colour: a count is information, so it stays readable (AA) when not pressed
                <span className={cn("font-mono text-[0.6875rem] tabular-nums", active ? "text-ink-2" : "text-ink-3")}>{option.count}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The rule's last test run as a segment bar plus "passed / total". */
function TestRunCell({ run }: { run: TestRun | null }) {
  if (!run) return <span className="whitespace-nowrap text-xs text-ink-3">Not tested</span>;
  const total = run.total || run.cases?.length || 0;
  if (total === 0) return <span className="whitespace-nowrap text-xs text-ink-3">No cases</span>;
  return (
    <span className="inline-flex h-5 items-center gap-2">
      {/* passed cases are filled in the ok tone, so a full pass reads at a glance against the empty track; a failure
          leaves its cell empty and is said in words, in the danger colour */}
      <SegmentBar size="xs" total={total} value={run.passed} tone="ok" label="Test run" className="w-12 shrink-0" />
      <span className={cn("whitespace-nowrap font-mono text-xs tabular-nums", run.failed > 0 ? "font-medium text-danger-fg" : "text-ink-3")}>
        {run.passed}/{total}
        {run.failed > 0 ? <span className="sr-only"> passed, {run.failed} failed</span> : null}
      </span>
    </span>
  );
}

function scopeName(rule: Rule): string {
  return rule.scope === "firm" ? "Firm-wide" : (rule.client_name ?? "Client");
}

export function RulesTab({
  rules,
  selectedId,
  onSelect,
}: {
  rules: Rule[];
  selectedId: string | null;
  onSelect: (ruleId: string) => void;
}) {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [scope, setScope] = useState("all");

  const clients = useMemo(() => {
    const seen = new Map<string, string>();
    for (const rule of rules) {
      if (rule.scope === "client" && rule.client_id) seen.set(rule.client_id, rule.client_name ?? rule.client_id);
    }
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rules]);

  // a client filter whose last rule disappeared falls back to every scope
  const activeScope = scope === "all" || scope === "firm" || clients.some(([id]) => id === scope) ? scope : "all";

  const inScope = rules.filter((rule) =>
    activeScope === "all" ? true : activeScope === "firm" ? rule.scope === "firm" : rule.scope === "client" && rule.client_id === activeScope,
  );
  const counts = {} as Record<StatusFilter, number>;
  for (const f of STATUS_FILTERS) counts[f.id] = f.id === "all" ? inScope.length : inScope.filter((r) => r.status === f.id).length;

  const rows = inScope
    .filter((rule) => status === "all" || rule.status === status)
    .sort((a, b) => (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9) || a.id.localeCompare(b.id, "en", { numeric: true }));

  const filtered = status !== "all" || activeScope !== "all";

  return (
    <Card padded={false} className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:px-5 @2xl:flex-row @2xl:items-center @2xl:justify-between">
        <SegmentFilter
          label="Filter rules by status"
          value={status}
          onChange={(id) => setStatus(id as StatusFilter)}
          options={STATUS_FILTERS.map((f) => ({ id: f.id, label: f.label, count: counts[f.id] }))}
        />
        <label className="flex shrink-0 items-center gap-2.5 text-[0.8125rem] font-medium text-ink-3">
          Scope
          <Select
            value={activeScope}
            onChange={(event) => setScope(event.target.value)}
            className="h-8 w-full sm:text-[0.8125rem] @2xl:w-60"
          >
            <option value="all">All scopes</option>
            <option value="firm">Firm-wide</option>
            {clients.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<BookOpen />}
          title={filtered ? "No rule matches these filters" : "No rules yet"}
          description={
            filtered ? "Try another status or scope." : "Rules appear here once the Learning Bot proposes one from a human correction."
          }
          action={
            filtered ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setStatus("all");
                  setScope("all");
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Table className="min-w-0 @2xl:min-w-[40rem]">
          {/* on narrow containers each row reads as one list item, so the column heads go */}
          <THead className="hidden @2xl:table-header-group">
            <Tr>
              <Th className="hidden w-[7.5rem] @2xl:table-cell">ID</Th>
              <Th className="pl-4 sm:pl-5 @2xl:pl-3">Rule</Th>
              <Th className="hidden @2xl:table-cell">Scope</Th>
              <Th className="hidden @5xl:table-cell">Class</Th>
              <Th className="hidden @5xl:table-cell">Tests</Th>
              <Th numeric className="hidden @2xl:table-cell">
                Applied
              </Th>
              <Th className="hidden w-[8.5rem] @2xl:table-cell">Status</Th>
            </Tr>
          </THead>
          <TBody>
            {rows.map((rule) => {
              const klass = rule.action.auto_validate ? "A" : "B";
              return (
                <Tr
                  key={rule.id}
                  onClick={() => onSelect(rule.id)}
                  selected={rule.id === selectedId}
                  aria-label={`Open ${rule.id}: ${readableText(rule.title)}`}
                >
                  <Td className="hidden whitespace-nowrap py-3 align-top @2xl:table-cell">
                    <span className="block font-mono text-xs leading-5 tracking-[-0.01em] text-ink-2">{rule.id}</span>
                    <span className="block font-mono text-[0.6875rem] leading-4 text-ink-3">v{rule.version}</span>
                  </Td>
                  <Td className="min-w-0 py-3 pl-4 pr-4 align-top sm:pl-5 sm:pr-5 @2xl:min-w-[18rem] @2xl:pl-3 @2xl:pr-3">
                    <span className="mb-1 flex items-center justify-between gap-3 @2xl:hidden">
                      <span className="font-mono text-[0.6875rem] leading-5 text-ink-3">
                        {rule.id} · v{rule.version}
                      </span>
                      <StatusChip kind="rule" status={rule.status} />
                    </span>
                    <span className="block font-medium leading-5 text-ink">{readableText(rule.title)}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-ink-3">
                      {conditionText(rule)}
                      <ArrowRight className="mx-1 inline h-3 w-3 -translate-y-px text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                      <span className="sr-only">then </span>
                      <span className="text-ink-2">
                        <span className="font-mono tabular-nums">{rule.action.account_code}</span> {rule.action.account_name}
                      </span>
                    </span>
                    {/* what the hidden columns hold, on narrower containers */}
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs leading-5 text-ink-3 @5xl:hidden">
                      <span className="@2xl:hidden">{scopeName(rule)}</span>
                      <GuardrailBadge klass={klass} compact={false} className="text-xs text-ink-3" />
                      <TestRunCell run={rule.test_results} />
                      <span className="tabular-nums @2xl:hidden">
                        {rule.times_applied === 0 ? "Not applied yet" : `Applied ${rule.times_applied.toLocaleString("en-US")}×`}
                      </span>
                    </span>
                  </Td>
                  <Td className="hidden whitespace-nowrap py-3 align-top leading-5 text-ink-2 @2xl:table-cell">{scopeName(rule)}</Td>
                  <Td className="hidden whitespace-nowrap py-3 align-top @5xl:table-cell">
                    <GuardrailBadge klass={klass} />
                  </Td>
                  <Td className="hidden py-3 align-top @5xl:table-cell">
                    <TestRunCell run={rule.test_results} />
                  </Td>
                  <Td numeric className="hidden py-3 align-top leading-5 @2xl:table-cell">
                    {rule.times_applied.toLocaleString("en-US")}
                  </Td>
                  <Td className="hidden whitespace-nowrap py-3 align-top @2xl:table-cell">
                    <StatusChip kind="rule" status={rule.status} />
                  </Td>
                </Tr>
              );
            })}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
