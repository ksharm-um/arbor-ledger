"use client";

import { Fragment, useMemo, useState } from "react";
import { Braces, ChevronDown, Search, Wrench } from "lucide-react";
import { BotAvatar } from "@/components/domain";
import { Panel } from "@/components/fx";
import { Button, CopyButton, EmptyState, ErrorState, Input, LoadingBlock, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { BOTS, BOT_ORDER } from "@/lib/bots";
import { cn } from "@/lib/format";
import type { BotId, ToolSpec } from "@/lib/types";
import { GuardrailText } from "./guardrail-text";
import { CodeText, ScrollFade } from "./parts";

/** The registry's own group order; any other group the API returns follows alphabetically. */
const GROUP_ORDER = ["Context & intake", "Accounting & reports", "Cash & billing", "Communications", "Workflow & learning"];
const COLUMNS = 5;

function groupRank(group: string): number {
  const index = GROUP_ORDER.indexOf(group);
  return index === -1 ? GROUP_ORDER.length : index;
}

function orderedBots(bots: BotId[]): BotId[] {
  return [...bots].sort((a, b) => BOT_ORDER.indexOf(a) - BOT_ORDER.indexOf(b));
}

function parameterNames(parameters: Record<string, unknown>): { name: string; required: boolean }[] {
  const props = parameters?.properties;
  if (!props || typeof props !== "object") return [];
  const required = Array.isArray(parameters.required) ? (parameters.required as unknown[]).map(String) : [];
  return Object.keys(props as Record<string, unknown>).map((name) => ({ name, required: required.includes(name) }));
}

/** One tool: its row, and under it the parameter schema while that is open. */
function ToolRows({ tool }: { tool: ToolSpec }) {
  const [open, setOpen] = useState(false);
  const params = parameterNames(tool.parameters);
  const schema = JSON.stringify(tool.parameters ?? {}, null, 2);
  const hasSchema = tool.parameters && Object.keys(tool.parameters).length > 0;
  const panelId = `tool-schema-${tool.name}`;

  return (
    <>
      <Tr>
        <Td className="whitespace-nowrap align-top">
          <code className="font-mono text-[0.8125rem] font-medium leading-5 text-ink">{tool.name}</code>
        </Td>
        <Td className="align-top">
          <div className="flex min-w-[10.5rem] flex-wrap items-center gap-1 py-px" aria-label={`Bots allowed to call ${tool.name}`} role="group">
            {tool.bots.length === 0 ? (
              <span className="text-xs leading-5 text-ink-3">No bot in scope</span>
            ) : (
              orderedBots(tool.bots).map((bot) => <BotAvatar key={bot} bot={bot} size="sm" />)
            )}
          </div>
        </Td>
        <Td className="min-w-[13.5rem] max-w-[17rem] align-top">
          <GuardrailText text={tool.guardrail} />
        </Td>
        <Td className="min-w-[16rem] align-top text-[0.8125rem] leading-5 text-ink-2">
          <CodeText text={tool.description} />
        </Td>
        <Td className="whitespace-nowrap py-1.5 text-right align-top">
          {hasSchema ? (
            <Button
              size="sm"
              variant="ghost"
              icon={<Braces />}
              iconRight={<ChevronDown className={cn("transition-transform", open && "rotate-180")} />}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen((v) => !v)}
            >
              Parameters
            </Button>
          ) : null}
        </Td>
      </Tr>
      {open ? (
        <tr>
          <td colSpan={COLUMNS} className="border-b border-line bg-well px-5 py-3">
            <div id={panelId}>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <p className="min-w-0 text-xs leading-5 text-ink-3">
                  {params.length === 0 ? (
                    "This function takes no arguments."
                  ) : (
                    <>
                      Arguments:{" "}
                      {params.map((p, i) => (
                        <Fragment key={p.name}>
                          {i > 0 ? ", " : null}
                          <code className="font-mono text-ink">{p.name}</code>
                          {p.required ? <span className="text-ink-2"> (required)</span> : null}
                        </Fragment>
                      ))}
                    </>
                  )}
                </p>
                <CopyButton value={schema} label="Copy schema" />
              </div>
              <pre className="mt-2.5 max-h-64 overflow-auto rounded-[var(--r-ctl)] border border-line bg-canvas p-3 font-mono text-[0.6875rem] leading-5 text-ink-2">
                {schema}
              </pre>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}

/** Every controlled business function a bot may call, as one table grouped the way the registry groups them. */
export function ToolRegistry({
  tools,
  loading,
  error,
  onRetry,
}: {
  tools: ToolSpec[] | undefined;
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();

  const groups = useMemo(() => {
    const matches = (tools ?? []).filter((tool) => {
      if (!needle) return true;
      const botNames = tool.bots.map((b) => BOTS[b]?.name ?? b).join(" ");
      return `${tool.name} ${tool.group} ${tool.description} ${tool.guardrail} ${botNames}`.toLowerCase().includes(needle);
    });
    const byGroup = new Map<string, ToolSpec[]>();
    for (const tool of matches) {
      const key = tool.group || "Other";
      byGroup.set(key, [...(byGroup.get(key) ?? []), tool]);
    }
    return [...byGroup.entries()].sort((a, b) => groupRank(a[0]) - groupRank(b[0]) || a[0].localeCompare(b[0]));
  }, [tools, needle]);

  if (loading && !tools) {
    return (
      <Panel>
        <LoadingBlock rows={8} />
      </Panel>
    );
  }
  if (error && !tools) return <ErrorState error={error} onRetry={onRetry} />;
  if (!tools || tools.length === 0) {
    return (
      <Panel>
        <EmptyState
          icon={<Wrench />}
          title="The tool registry is empty"
          description="No controlled business functions are registered, so bots cannot act on anything."
        />
      </Panel>
    );
  }

  return (
    <Panel padded={false}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-3 sm:px-5">
        <p className="min-w-0 max-w-2xl flex-[1_1_20rem] text-[0.8125rem] leading-5 text-ink-3">
          Bots can only propose through these <span className="font-medium tabular-nums text-ink">{tools.length}</span>{" "}
          functions. Backend code validates and executes each call; the numbered tiles show which bots may call it.
        </p>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-4" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter tools or bots"
            aria-label="Filter tools"
            className="h-8 pl-8"
          />
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<Search />}
          title="No tool matches that filter"
          description={`Nothing in the registry matches "${query.trim()}".`}
          action={
            <Button variant="secondary" size="sm" onClick={() => setQuery("")}>
              Clear filter
            </Button>
          }
        />
      ) : (
        <ScrollFade last>
          <Table wrapperClassName="max-h-[min(44rem,76dvh)] overflow-y-auto overscroll-contain">
            <THead>
              <Tr>
                <Th>Tool</Th>
                <Th>Bots</Th>
                <Th>Guardrail</Th>
                <Th>What it does</Th>
                <Th className="text-right">
                  <span className="sr-only">Schema</span>
                </Th>
              </Tr>
            </THead>
            {groups.map(([group, items], index) => (
              <TBody key={group}>
                <tr>
                  <th
                    colSpan={COLUMNS}
                    scope="colgroup"
                    className={cn(
                      "border-b border-line bg-well px-5 py-2 text-left text-xs font-medium leading-4 text-ink-2",
                      index > 0 && "border-t",
                    )}
                  >
                    {group}
                    <span className="ml-2 font-normal tabular-nums text-ink-3">
                      {items.length} tool{items.length === 1 ? "" : "s"}
                    </span>
                  </th>
                </tr>
                {items.map((tool) => (
                  <ToolRows key={tool.name} tool={tool} />
                ))}
              </TBody>
            ))}
          </Table>
        </ScrollFade>
      )}
    </Panel>
  );
}
