"use client";

import { useMemo, useState } from "react";
import { ArrowRight, FileText } from "lucide-react";
import { Callout, Card, Drawer, KeyValue, LinkButton, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { EmptyLine, Section } from "@/components/fx";
import { DocumentPreview, ExtractionFields, Money, StatusChip, StatusText } from "@/components/domain";
import { dateTime, fileSize, titleCase } from "@/lib/format";
import type { Doc, DocStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { workflowHref } from "../../command/helpers";
import { FILTER_IN_CONTENT, FILTER_IN_HEADER, LIST_ONLY, ListRow, TABLE_ONLY } from "../parts";
import { Segmented } from "../Segmented";

type DocFilter = "all" | "attention" | "processed";

const ATTENTION: DocStatus[] = ["received", "extracting", "extracted", "needs_review", "blocked", "duplicate"];

function DocDetail({ doc }: { doc: Doc }) {
  return (
    <div className="space-y-6">
      <DocumentPreview portal="employee" doc={doc} className="h-[30rem]" />

      <KeyValue
        columns={3}
        items={[
          { label: "Status", value: <StatusChip kind="doc" status={doc.status} /> },
          { label: "Kind", value: titleCase(doc.kind) },
          { label: "Size", value: fileSize(doc.size) },
          { label: "Uploaded by", value: doc.uploaded_by },
          { label: "Uploaded", value: dateTime(doc.uploaded_at) },
          { label: "Document ID", value: <span className="font-mono text-xs text-ink-2">{doc.id}</span> },
        ]}
      />

      {doc.flags.length > 0 ? (
        <section aria-label="Flags raised by the bots">
          <h3 className="text-sm font-semibold tracking-tight text-ink">Flags raised by the bots</h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {doc.flags.map((flag) => (
              <li key={flag} className="py-2">
                <StatusText tone="amber">{titleCase(flag)}</StatusText>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Extraction by Document Intelligence Bot">
        <h3 className="mb-3 text-sm font-semibold tracking-tight text-ink">Extraction by Document Intelligence Bot</h3>
        {doc.extracted ? (
          <ExtractionFields extraction={doc.extracted} />
        ) : (
          <Callout tone="info" title="Nothing extracted yet">
            {doc.status === "received" || doc.status === "extracting"
              ? "Document Intelligence Bot is still reading this file. The fields appear here as soon as it submits them."
              : "No structured fields were extracted from this document."}
          </Callout>
        )}
      </section>
    </div>
  );
}

export function DocumentsTab({ documents }: { documents: Doc[] }) {
  const [filter, setFilter] = useState<DocFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const sorted = useMemo(() => [...documents].sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at)), [documents]);
  const attention = sorted.filter((d) => ATTENTION.includes(d.status));
  const processed = sorted.filter((d) => d.status === "processed");
  const visible = filter === "attention" ? attention : filter === "processed" ? processed : sorted;
  // resolve from the live list so the drawer follows status changes while it is open
  const selected = selectedId ? (documents.find((d) => d.id === selectedId) ?? null) : null;

  const filterControl = (
    <Segmented<DocFilter>
      label="Filter documents"
      value={filter}
      onChange={setFilter}
      options={[
        { id: "all", label: "All", count: sorted.length },
        { id: "attention", label: "In progress", count: attention.length },
        { id: "processed", label: "Processed", count: processed.length },
      ]}
    />
  );

  return (
    <>
      <Section
        title="Source documents"
        description="Everything the client uploaded, with the evidence the bots extracted from it. Select a row to open it."
        action={<div className={FILTER_IN_HEADER}>{filterControl}</div>}
        contentClassName={visible.length === 0 ? "@2xl:pt-1.5" : undefined}
      >
        <div className={FILTER_IN_CONTENT}>{filterControl}</div>
        {visible.length === 0 ? (
          <EmptyLine icon={<FileText />}>
            {documents.length === 0
              ? "No documents yet. Invoices and receipts the client uploads in their portal land here."
              : "No documents in this view. Switch the filter to see the other documents."}
          </EmptyLine>
        ) : (
          <Card padded={false}>
            {/* narrow columns: the file and its total, then when it came in and its status; the row opens the drawer */}
            <ul className={cn(LIST_ONLY, "divide-y divide-line")}>
              {visible.map((doc) => (
                <li key={doc.id} className={doc.id === selectedId ? "bg-accent-soft" : undefined}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(doc.id)}
                    className="block w-full px-4 py-3 text-left transition-colors -outline-offset-2 hover:bg-hover"
                  >
                    <ListRow
                      title={
                        <span className="block truncate font-medium">
                          <span className="sr-only">Open </span>
                          {doc.filename}
                        </span>
                      }
                      amount={doc.extracted ? <Money value={doc.extracted.total} /> : null}
                      meta={
                        <>
                          <span className="tabular-nums">{dateTime(doc.uploaded_at)}</span> · {doc.uploaded_by} · {titleCase(doc.kind)} ·{" "}
                          {fileSize(doc.size)}
                          {doc.flags.length > 0 ? (
                            <span className="text-warn-fg">
                              {" "}
                              · {doc.flags.length} flag{doc.flags.length === 1 ? "" : "s"}
                            </span>
                          ) : null}
                        </>
                      }
                      status={<StatusChip kind="doc" status={doc.status} />}
                    >
                      {doc.extracted?.vendor_name ? (
                        <span className="mt-0.5 block truncate text-xs leading-5 text-ink-2">{doc.extracted.vendor_name}</span>
                      ) : null}
                    </ListRow>
                  </button>
                </li>
              ))}
            </ul>

            <div className={TABLE_ONLY}>
              <Table>
                <THead>
                  <Tr>
                    <Th>File</Th>
                    <Th>Uploaded</Th>
                    <Th>Kind</Th>
                    <Th>Status</Th>
                    <Th>Vendor</Th>
                    <Th numeric>Total</Th>
                  </Tr>
                </THead>
                <TBody>
                  {visible.map((doc) => (
                    <Tr key={doc.id} onClick={() => setSelectedId(doc.id)} selected={doc.id === selectedId} aria-label={`Open ${doc.filename}`}>
                      <Td>
                        <p className="max-w-[18rem] truncate font-medium text-ink" title={doc.filename}>
                          {doc.filename}
                        </p>
                        <p className="text-xs text-ink-3">
                          {fileSize(doc.size)}
                          {doc.flags.length > 0 ? (
                            <span className="text-warn-fg">
                              {" "}
                              · {doc.flags.length} flag{doc.flags.length === 1 ? "" : "s"}
                            </span>
                          ) : null}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <p className="tabular-nums text-ink-2">{dateTime(doc.uploaded_at)}</p>
                        <p className="text-xs text-ink-3">{doc.uploaded_by}</p>
                      </Td>
                      <Td className="whitespace-nowrap text-xs">{titleCase(doc.kind)}</Td>
                      <Td>
                        <StatusChip kind="doc" status={doc.status} />
                      </Td>
                      <Td className="text-ink-2">{doc.extracted?.vendor_name || <span className="text-ink-3">—</span>}</Td>
                      <Td numeric>
                        {doc.extracted ? <Money value={doc.extracted.total} className="text-ink" /> : <span className="text-ink-3">—</span>}
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </div>
          </Card>
        )}
      </Section>

      <Drawer
        open={!!selected}
        onClose={() => setSelectedId(null)}
        width="xl"
        title={selected?.filename ?? "Document"}
        subtitle={selected ? `${titleCase(selected.kind)} · uploaded ${dateTime(selected.uploaded_at)} by ${selected.uploaded_by}` : undefined}
        footer={
          selected?.workflow_id ? (
            <LinkButton href={workflowHref(selected.workflow_id)} iconRight={<ArrowRight />}>
              Open workflow
            </LinkButton>
          ) : (
            <span className="text-xs text-ink-3">This document is not attached to a workflow.</span>
          )
        }
      >
        {selected ? <DocDetail key={selected.id} doc={selected} /> : null}
      </Drawer>
    </>
  );
}
