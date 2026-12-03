"use client";

import { useCallback, useState } from "react";
import { CircleCheck, History, ListChecks, RefreshCw } from "lucide-react";
import { Button, Drawer, EmptyState, ErrorState, IconButton, LinkButton, LoadingBlock, PageHeader, Skeleton, Tabs } from "@/components/ui";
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
  const selected = items.find((item) => item.approval.id === picked);
  const select = (id: string) => {
    setAppliedHash(hash);
    setPicked(id);
  };
  const closeSheet = () => {
    setAppliedHash(hash);
    setPicked(null);
    if (hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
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
        const rest = data.pending.filter((item) => item.approval.id !== id);
        setAppliedHash(hash);
        setPicked(null);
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
      subtitle="Review payments and answer questions from your accountant."
      actions={
        <>
          <IconButton label="Refresh" variant="outline" icon={<RefreshCw />} loading={refreshing} onClick={() => void refresh()} />
          <AskGrokButton prefill="What needs my attention today, and why?">Ask Grok Bot</AskGrokButton>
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
            <LoadingBlock rows={4} />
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
          <div className="workspace-list mt-5">
            <TodoList items={items} selectedId={picked} onSelect={select} mode={tab === "todo" ? "pending" : "done"} today={meta.today} />
          </div>
        )}
      </RevealGroup>
      {selected ? (
        <Drawer open onClose={closeSheet} width="lg" title={tab === "todo" ? "Review request" : "Decision record"}>
          <TodoDetail key={selected.approval.id} item={selected} onDecided={handleDecided} />
        </Drawer>
      ) : null}
    </>
  );
}
