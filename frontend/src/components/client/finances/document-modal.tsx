"use client";

import { ArrowRight, FileSearch } from "lucide-react";
import { Button, ErrorState, LinkButton, LoadingBlock, Modal, Skeleton } from "@/components/ui";
import { DocumentPreview, ExtractionFields } from "@/components/domain";
import { EmptyLine, KeyValueStrip } from "@/components/fx";
import { DocStatusChip } from "@/components/client/documents/DocumentFacts";
import { docView } from "@/components/client/documents/helpers";
import { clientApi } from "@/lib/api";
import { actorLabel } from "@/lib/bots";
import { dateTime, titleCase } from "@/lib/format";
import { useApi } from "@/lib/hooks";

/** Two columns once the dialog itself is wide enough (it is a bottom sheet on phones). */
const BODY_GRID = "grid gap-5 @2xl:grid-cols-2 @2xl:items-start";

function DocumentBody({ id }: { id: string }) {
  const { data, error, loading, refresh } = useApi(() => clientApi.document(id), {
    deps: [id],
    topics: ["documents"],
    pollMs: 0,
    keepPrevious: false,
  });

  if (loading && !data) {
    return (
      <div className={BODY_GRID}>
        <Skeleton className="h-[26rem] w-full rounded-[var(--r-ctl)]" />
        <LoadingBlock rows={6} />
      </div>
    );
  }
  if (error && !data) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (!data) return null;

  const doc = data.document;
  // the status the Documents page shows for it: "Waiting on you", "Declined", "With your accountant" ...
  const view = docView(doc, data.workflow?.workflow?.status);
  return (
    <div className={BODY_GRID}>
      <DocumentPreview portal="client" doc={doc} className="h-[30rem] @2xl:h-[34rem]" />
      <div className="min-w-0 space-y-6">
        <KeyValueStrip
          items={[
            { label: "Status", value: <DocStatusChip view={view} /> },
            { label: "Type", value: titleCase(doc.kind) },
            { label: "Uploaded", value: dateTime(doc.uploaded_at) },
            { label: "Uploaded by", value: actorLabel(doc.uploaded_by) },
          ]}
        />
        <div>
          <h3 className="mb-2 text-sm font-semibold leading-5 tracking-tight text-ink">What we read from it</h3>
          {doc.extracted ? (
            <ExtractionFields extraction={doc.extracted} />
          ) : (
            <EmptyLine icon={<FileSearch />}>
              <span className="font-medium text-ink-2">No details read yet.</span> This file has not been read by Document
              Intelligence yet, or it is not an invoice.
            </EmptyLine>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The source document behind a transaction or a bill: the original file next to the fields we extracted from it.
 * Loads `clientApi.document(id)` only while open.
 */
export function DocumentModal({
  documentId,
  onClose,
  title = "Source document",
  description = "The original file and what our team read from it.",
}: {
  documentId: string | null;
  onClose: () => void;
  title?: string;
  description?: string;
}) {
  return (
    <Modal
      open={!!documentId}
      onClose={onClose}
      title={title}
      description={description}
      size="xl"
      footer={
        <>
          <LinkButton href="/client/documents" variant="ghost" iconRight={<ArrowRight />} className="sm:-ml-2.5 sm:mr-auto">
            All documents
          </LinkButton>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      {documentId ? (
        <div className="@container">
          <DocumentBody id={documentId} />
        </div>
      ) : null}
    </Modal>
  );
}
