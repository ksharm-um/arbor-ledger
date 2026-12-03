"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CircleCheck, History, ListChecks, RefreshCw } from "lucide-react";
import { Button, EmptyState, ErrorState, IconButton, LinkButton, LoadingBlock, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { RevealGroup } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { AskGrokButton } from "@/components/shell";
import { useHash } from "@/components/client/documents/useHash";
import { TodoDetail } from "@/components/client/todo/TodoDetail";
import { TodoList } from "@/components/client/todo/TodoList";
import { clientApi } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { TodoItem } from "@/lib/types";

type TabId = "todo" | "done";

/** Master and detail side by side once the column is wide enough; the list sits above the detail below that. */
const LAYOUT = "grid gap-y-8 @4xl:grid-cols-[19rem_minmax(0,1fr)] @4xl:items-start @4xl:gap-x-10";
/** The list stays in view (below the portal bar) while a long detail scrolls, and scrolls on its own when long. */
const LIST_COLUMN =
  "min-w-0 @4xl:sticky @4xl:top-[calc(var(--shell-top,0px)+1.25rem)] @4xl:max-h-[calc(100dvh-var(--shell-top,0px)-2.5rem)] @4xl:overflow-y-auto @4xl:overscroll-contain";

export default function TodoPage() {
  const { meta } = usePortal();
  const { data, error, loading, refreshing, refresh, setData } = useApi(() => clientApi.todos(), {
    topics: ["approvals", "workflows", "documents"],
  });

  const hash = useHash();
  const [tab, setTab] = useState<TabId>("todo");
  const [picked, setPicked] = useState<string | null>(null);
  /** the hash value that has already been turned into a selection (or dismissed by a manual choice) */
  const [appliedHash, setAppliedHash] = useState("");

  const listRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  /** set when the next selection change should bring the detail panel into view (stacked layout only) */
  const revealNext = useRef(false);

  const pending = data?.pending ?? [];
  const completed = data?.completed ?? [];

  // Deep link: /client/todo#<approval id> selects that item, on whichever tab it lives. A bill id or a workflow id
  // (Finances > Bills to pay links its "Authorize" with the bill) selects the item about that bill: an open one first.
  if (data && hash !== appliedHash) {
    const linked = (item: TodoItem) =>
      item.approval.id === hash ||
      item.approval.bill_id === hash ||
      item.bill?.id === hash ||
      (item.approval.workflow_id !== null && item.approval.workflow_id === hash);
    const open = pending.find((item) => item.approval.id === hash) ?? pending.find(linked);
    const done = open ? undefined : (completed.find((item) => item.approval.id === hash) ?? completed.find(linked));
    if (!hash) {
      setAppliedHash(hash);
    } else if (open) {
      setAppliedHash(hash);
      setTab("todo");
      setPicked(open.approval.id);
    } else if (done) {
      setAppliedHash(hash);
      setTab("done");
      setPicked(done.approval.id);
    }
    // not in either list yet: keep waiting, a refresh may bring it in
  }

  const items = tab === "todo" ? pending : completed;
  const selected: TodoItem | null = items.find((item) => item.approval.id === picked) ?? items[0] ?? null;
  const selectedId = selected ? selected.approval.id : null;
  /** the selection is what the address asked for (by its own id, its bill or its workflow) */
  const fromHash =
    Boolean(hash) &&
    Boolean(selected) &&
    [selected?.approval.id, selected?.approval.bill_id, selected?.bill?.id, selected?.approval.workflow_id].includes(hash);

  // When the list sits above the detail (phones, narrow panels), bring the detail into view after a choice.
  useEffect(() => {
    if (!selectedId) return;
    const wanted = revealNext.current || fromHash;
    revealNext.current = false;
    if (!wanted) return;
    const list = listRef.current;
    const detail = detailRef.current;
    if (!list || !detail) return;
    const stacked = detail.getBoundingClientRect().top - list.getBoundingClientRect().top > 8;
    if (stacked) detail.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selectedId, hash, fromHash]);

  const select = (id: string) => {
    revealNext.current = true;
    setAppliedHash(hash);
    setPicked(id);
    if (id === selectedId) {
      // same item tapped again: the effect above will not re-run, so reveal it here
      const list = listRef.current;
      const detail = detailRef.current;
      revealNext.current = false;
      if (list && detail && detail.getBoundingClientRect().top - list.getBoundingClientRect().top > 8) {
        detail.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  const changeTab = (id: string) => {
    setAppliedHash(hash);
    setTab(id === "done" ? "done" : "todo");
    setPicked(null);
  };

  /** A decision (or an upload) came back: move it to Done right away and select the next open item. */
  const handleDecided = useCallback(
    (updated: TodoItem) => {
      if (!data || !updated || !updated.approval) {
        void refresh();
        return;
      }
      const id = updated.approval.id;
      if (updated.approval.status === "pending") {
        setData({ ...data, pending: data.pending.map((item) => (item.approval.id === id ? updated : item)) });
      } else {
        const index = data.pending.findIndex((item) => item.approval.id === id);
        const rest = data.pending.filter((item) => item.approval.id !== id);
        const next = index >= 0 ? (rest[index] ?? rest[index - 1] ?? null) : (rest[0] ?? null);
        revealNext.current = true;
        setAppliedHash(hash);
        setPicked(next ? next.approval.id : null);
        setData({ pending: rest, completed: [updated, ...data.completed.filter((item) => item.approval.id !== id)] });
      }
      void refresh();
    },
    [data, hash, refresh, setData],
  );

  const header = (
    <PageHeader
      eyebrow={meta.period_label}
      title="To-do"
      subtitle="The short list of things only you can decide: payments to authorize, transactions to explain and documents we are missing. Everything else is handled for you."
      actions={
        <>
          <IconButton label="Refresh" variant="outline" icon={<RefreshCw />} loading={refreshing} onClick={() => void refresh()} />
          <AskGrokButton prefill="What needs my attention today, and why?">Ask Grok</AskGrokButton>
        </>
      }
    />
  );

  if (!data) {
    return (
      <>
        {header}
        {error && !loading ? (
          <ErrorState error={error} onRetry={() => void refresh()} />
        ) : (
          <>
            {/* the shape of the page to come: the tab row, the ruled list, the detail */}
            <div aria-hidden="true" className="flex h-[2.6875rem] items-center gap-7 border-b border-line px-3">
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-3 w-12" />
            </div>
            <div className={LAYOUT}>
              <div aria-hidden="true">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="space-y-2.5 border-b border-line px-4 py-4">
                    <Skeleton className="h-2.5 w-24" />
                    <Skeleton className="h-3.5 w-full" />
                    <Skeleton className="h-2.5 w-2/3" />
                  </div>
                ))}
              </div>
              <LoadingBlock rows={9} className="@4xl:pt-4" />
            </div>
          </>
        )}
      </>
    );
  }

  return (
    <>
      {header}

      <RevealGroup>
        <Tabs
          label="To-do lists"
          value={tab}
          onChange={changeTab}
          tabs={[
            { id: "todo", label: "To-do", count: pending.length },
            { id: "done", label: "Done", count: completed.length > 0 ? completed.length : null },
          ]}
        />

        {items.length === 0 ? (
          tab === "todo" ? (
            <EmptyState
              className="py-16 sm:py-20"
              icon={<CircleCheck className="text-ok-fg" />}
              title="You are all caught up - nothing needs you right now."
              description="When a payment needs your authorization or we have a question about a transaction, it shows up here."
              action={
                <>
                  <LinkButton href="/client/documents" variant="secondary">
                    Upload a document
                  </LinkButton>
                  {completed.length > 0 ? (
                    <Button variant="ghost" icon={<History />} onClick={() => changeTab("done")}>
                      See what you decided
                    </Button>
                  ) : null}
                </>
              }
            />
          ) : (
            <EmptyState
              className="py-16 sm:py-20"
              icon={<History />}
              title="Nothing decided yet"
              description="Payments you authorize and questions you answer are kept here, with who decided and when."
              action={
                pending.length > 0 ? (
                  <Button variant="secondary" icon={<ListChecks />} onClick={() => changeTab("todo")}>
                    Go to your to-dos
                  </Button>
                ) : undefined
              }
            />
          )
        ) : (
          <div className={LAYOUT}>
            <div ref={listRef} className={LIST_COLUMN}>
              <TodoList
                items={items}
                selectedId={selectedId}
                onSelect={select}
                mode={tab === "todo" ? "pending" : "done"}
                today={meta.today}
              />
            </div>
            <div ref={detailRef} className="min-w-0 scroll-mt-4 @4xl:pt-3.5">
              {selected ? <TodoDetail key={selected.approval.id} item={selected} onDecided={handleDecided} /> : null}
            </div>
          </div>
        )}
      </RevealGroup>
    </>
  );
}
