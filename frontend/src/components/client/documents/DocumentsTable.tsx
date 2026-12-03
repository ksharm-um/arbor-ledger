"use client";

import { createElement, useId, useMemo, useState } from "react";
import { FileSearch, FolderOpen, Search, X } from "lucide-react";
import { Button, Card, EmptyState, ErrorState, Input, LoadingBlock, Select, Table, TBody, Td, Th, THead, Tabs, Tr } from "@/components/ui";
import { EmptyLine, LiveDot, Section } from "@/components/fx";
import { Money } from "@/components/domain";
import { cn, dateTime, fileSize, timeAgo } from "@/lib/format";
import type { Doc } from "@/lib/types";
import { DocStatusChip, FlagWords } from "./DocumentFacts";
import { byUploadedDesc, docView, fileIcon, flagLabel, flagTextClass, kindLabel, shownFlags, type DocGroup, type DocView } from "./helpers";

function matches(doc: Doc, view: DocView, query: string): boolean {
  if (!query) return true;
  const haystack = [doc.filename, ...(view.notABill ? [] : [doc.extracted?.vendor_name, doc.extracted?.invoice_number])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return query
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

const NONE = <span className="text-ink-3">—</span>;

/** The vendor and total read from a bill; a file that is not a bill has none (anything read for it is a placeholder). */
function billFields(doc: Doc, view: DocView): { vendor: string | null; total: number | null } {
  if (view.notABill || !doc.extracted) return { vendor: null, total: null };
  return { vendor: doc.extracted.vendor_name || null, total: doc.extracted.total };
}

/** One document: file (with id, size and kind under it), status, vendor, total, when it arrived, flags as words. */
function DocumentRow({ doc, view, selected, onOpen }: { doc: Doc; view: DocView; selected: boolean; onOpen: (doc: Doc) => void }) {
  const flags = shownFlags(doc, view);
  const { vendor, total } = billFields(doc, view);
  return (
    <Tr onClick={() => onOpen(doc)} selected={selected} aria-label={`Open ${doc.filename}`} className="focus-visible:-outline-offset-2">
      <Td>
        <div className="flex min-w-[13rem] items-start gap-2.5">
          {createElement(fileIcon(doc), { className: "mt-0.5 size-4 shrink-0 text-ink-3", strokeWidth: 1.75, "aria-hidden": true })}
          <div className="min-w-0">
            <p className="max-w-[18rem] truncate font-medium leading-5 text-ink" title={doc.filename}>
              {doc.filename}
            </p>
            <p className="text-xs leading-4 text-ink-3">
              <span className="font-mono tracking-[-0.01em]">{doc.id}</span> · {fileSize(doc.size)} · {kindLabel(doc)}
            </p>
          </div>
        </div>
      </Td>
      <Td>
        <DocStatusChip view={view} wrap className="max-w-[13rem]" />
      </Td>
      <Td>
        {vendor ? (
          <span className="block max-w-[13rem] truncate text-ink-2" title={vendor}>
            {vendor}
          </span>
        ) : (
          NONE
        )}
      </Td>
      <Td numeric>{total !== null ? <Money value={total} className="text-ink" /> : NONE}</Td>
      <Td className="whitespace-nowrap">
        <span title={dateTime(doc.uploaded_at)}>{timeAgo(doc.uploaded_at)}</span>
      </Td>
      <Td>
        {flags.length > 0 ? (
          // one flag per line, never broken, so a row is as tall as its flags and no taller
          <ul className="text-[0.8125rem] leading-5">
            {flags.map((flag) => (
              <li key={flag} className={cn("whitespace-nowrap", flagTextClass(flag))}>
                {flagLabel(flag)}
              </li>
            ))}
          </ul>
        ) : (
          NONE
        )}
      </Td>
    </Tr>
  );
}

/**
 * The same document as a stacked row, for narrow columns where the six table columns do not fit: file name and
 * amount, vendor and status, then any flags. The file name is the button (named like the table row); the whole
 * row is its hit area.
 */
function DocumentItem({ doc, view, selected, onOpen }: { doc: Doc; view: DocView; selected: boolean; onOpen: (doc: Doc) => void }) {
  const flags = shownFlags(doc, view);
  const { vendor, total } = billFields(doc, view);
  return (
    <li
      data-selected={selected || undefined}
      className={cn(
        "relative flex items-start gap-3 px-4 py-3 transition-colors hover:bg-hover",
        selected && "bg-accent-soft shadow-[inset_2px_0_0_var(--accent)] hover:bg-accent-soft",
      )}
    >
      {createElement(fileIcon(doc), { className: "mt-0.5 size-4 shrink-0 text-ink-3", strokeWidth: 1.75, "aria-hidden": true })}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpen(doc)}
            title={doc.filename}
            className="-my-1 min-w-0 truncate py-1 text-left text-sm font-medium leading-5 text-ink outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-solid focus-visible:after:outline-[var(--focus)]"
          >
            <span className="sr-only">Open </span>
            {doc.filename}
          </button>
          {total !== null ? <Money value={total} className="ui-num shrink-0 leading-5 text-ink" /> : null}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-[0.8125rem] leading-5 text-ink-2">
            {vendor || (
              <span className="text-ink-3">
                <span className="font-mono text-xs tracking-[-0.01em]">{doc.id}</span> · {kindLabel(doc)}
              </span>
            )}
          </p>
          <span className="shrink-0">
            <DocStatusChip view={view} short />
          </span>
        </div>
        {flags.length > 0 ? (
          <p className="mt-0.5 text-xs leading-5">
            <FlagWords flags={flags} />
          </p>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Every document in the vault: searchable, filterable by whose move it is (with the firm, waiting on you, done); a
 * row opens the detail.
 */
export function DocumentsTable({
  docs,
  views,
  loading,
  error,
  onRetry,
  selectedId,
  onOpen,
}: {
  docs: Doc[] | undefined;
  /** how each document reads to the client (status, group, whether a bot is on it now), by document id */
  views: Map<string, DocView>;
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  selectedId: string | null;
  onOpen: (doc: Doc) => void;
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<DocGroup>("all");
  const filterId = useId();

  const sorted = useMemo(() => (docs ? [...docs].sort(byUploadedDesc) : []), [docs]);
  const viewOf = (doc: Doc): DocView => views.get(doc.id) ?? docView(doc);
  const counts: Record<DocGroup, number> = { all: sorted.length, working: 0, attention: 0, processed: 0 };
  for (const doc of sorted) counts[viewOf(doc).group] += 1;

  // the bots are on these right now: reading the file, or running its workflow (not waiting on a person)
  const workingNow = sorted.filter((doc) => viewOf(doc).workingNow).length;
  const needle = query.trim().toLowerCase();
  const visible = sorted.filter((doc) => (group === "all" || viewOf(doc).group === group) && matches(doc, viewOf(doc), needle));
  const filtered = needle.length > 0 || group !== "all";

  const reset = () => {
    setQuery("");
    setGroup("all");
  };

  const search = (
    // full column width on phones (100cqw of the shell's content column), a fixed field beside the title from sm up
    <div className="relative w-[100cqw] sm:w-72">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      <Input
        type="search"
        aria-label="Search documents by file name or vendor"
        placeholder="Search file name or vendor"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="h-8 pl-8 pr-8 sm:text-[0.8125rem] [&::-webkit-search-cancel-button]:hidden"
      />
      {query ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setQuery("")}
          className="absolute right-1 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-[6px] text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          <X className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );

  // the table's foot: how many files there are (or are shown), and how many the bots are on
  const footer = (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-line bg-well/60 px-4 py-2.5 text-xs leading-5 text-ink-3 sm:px-5">
      <span>
        {filtered
          ? `Showing ${visible.length} of ${sorted.length} ${sorted.length === 1 ? "file" : "files"}`
          : `${sorted.length} ${sorted.length === 1 ? "file" : "files"} in your vault`}
      </span>
      {workingNow > 0 ? (
        <>
          <span aria-hidden="true">·</span>
          {/* only what a bot is doing right now: a document waiting on you or on your accountant is not counted */}
          <LiveDot className="font-normal leading-5" pulse label={`${workingNow} being worked on now`} />
        </>
      ) : null}
    </div>
  );

  let body;
  if (!docs) {
    body = (
      <div className="p-4 sm:p-5">
        <LoadingBlock rows={6} />
      </div>
    );
  } else if (sorted.length === 0) {
    body = (
      <EmptyState
        icon={<FolderOpen />}
        title="No documents yet"
        description="Upload a file or send one of the sample invoices above. It shows up here the moment it arrives."
      />
    );
  } else {
    // by whose move it is: with the firm (its bots or your accountant), waiting on you, or finished
    const filters = [
      { id: "all", label: "All", count: counts.all },
      { id: "working", label: "In progress", count: counts.working },
      { id: "attention", label: "Waiting on you", count: counts.attention },
      { id: "processed", label: "Done", count: counts.processed },
    ];
    body = (
      <>
        {/* narrow columns: the four filters do not fit side by side, so they are one select; from @lg the tabs */}
        <div className="border-b border-line px-4 py-3 @lg:hidden">
          <label htmlFor={filterId} className="sr-only">
            Filter documents
          </label>
          <Select id={filterId} value={group} onChange={(event) => setGroup(event.target.value as DocGroup)}>
            {filters.map((filter) => (
              <option key={filter.id} value={filter.id}>
                {filter.id === "all" ? `All documents (${filter.count})` : `${filter.label} (${filter.count})`}
              </option>
            ))}
          </Select>
        </div>
        <div className="hidden @lg:block">
          <Tabs className="px-2 sm:px-3" label="Filter documents" value={group} onChange={(id) => setGroup(id as DocGroup)} tabs={filters} />
        </div>
        {visible.length === 0 ? (
          <EmptyLine
            className="px-4 py-3 sm:px-5"
            icon={<FileSearch />}
            action={
              filtered ? (
                <Button variant="secondary" size="sm" onClick={reset}>
                  Show all documents
                </Button>
              ) : undefined
            }
          >
            {needle ? `Nothing found for "${query.trim()}"${group !== "all" ? " in this view" : ""}.` : "There is nothing in this view right now."}
          </EmptyLine>
        ) : (
          <>
            {/* one stacked row per document until the column is wide enough for all six table columns (the table is
                at least 44rem wide), so nothing is cut off or scrolls sideways; from @3xl the table */}
            <ul aria-label="Documents" className="divide-y divide-line @3xl:hidden">
              {visible.map((doc) => (
                <DocumentItem key={doc.id} doc={doc} view={viewOf(doc)} selected={doc.id === selectedId} onOpen={onOpen} />
              ))}
            </ul>
            <Table wrapperClassName="hidden @3xl:block">
              <THead>
                <Tr>
                  <Th>File</Th>
                  <Th>Status</Th>
                  <Th>Vendor</Th>
                  <Th numeric>Total</Th>
                  <Th>Uploaded</Th>
                  <Th>Flags</Th>
                </Tr>
              </THead>
              <TBody>
                {visible.map((doc) => (
                  <DocumentRow key={doc.id} doc={doc} view={viewOf(doc)} selected={doc.id === selectedId} onOpen={onOpen} />
                ))}
              </TBody>
            </Table>
          </>
        )}
        {footer}
      </>
    );
  }

  return (
    <Section title="Your documents" action={search}>
      {!docs && error && !loading ? (
        // a failed first load is its own surface: no card around it
        <ErrorState className="py-6" error={error} onRetry={onRetry} />
      ) : (
        <Card padded={false} className="overflow-hidden">
          {body}
        </Card>
      )}
    </Section>
  );
}
