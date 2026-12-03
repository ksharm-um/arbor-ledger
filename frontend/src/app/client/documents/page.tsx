"use client";

import { Disclosure } from "@/components/ui";
import { useMemo, useState } from "react";
import { ListChecks } from "lucide-react";
import { LinkButton, PageHeader } from "@/components/ui";
import { RevealGroup } from "@/components/fx";
import { AskGrokButton } from "@/components/shell";
import { DocumentDrawer } from "@/components/client/documents/DocumentDrawer";
import { DocumentsTable } from "@/components/client/documents/DocumentsTable";
import { docViews, isBeingRead } from "@/components/client/documents/helpers";
import { PipelineLegend } from "@/components/client/documents/PipelineLegend";
import { SampleInvoices } from "@/components/client/documents/SampleInvoices";
import { UploadArea } from "@/components/client/documents/UploadArea";
import { useHash } from "@/components/client/documents/useHash";
import { clientApi } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";
import type { Doc, SampleDoc, UploadResult } from "@/lib/types";

/** Drops `#<id>` from the address without a navigation, so a reload does not open the drawer again. */
function clearHash(): void {
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
}

export default function DocumentsPage() {
  const docs = useApi(() => clientApi.documents(), { topics: ["documents", "workflows"] });
  // whose move each document is, from its workflow: the bots', the accountant's or yours
  const flows = useApi(() => clientApi.workflows(), { topics: ["workflows", "approvals"] });
  const samples = useApi(() => clientApi.samples(), { topics: [], pollMs: 0 });
  const views = useMemo(() => docViews(docs.data ?? [], flows.data), [docs.data, flows.data]);
  const upload = useAction();
  const sample = useAction();

  const hash = useHash();
  const [openId, setOpenId] = useState<string | null>(null);
  /** the document that opened the drawer, shown until its full detail has loaded */
  const [seed, setSeed] = useState<Doc | null>(null);
  /** the hash value that has already opened a document (or was dismissed by a manual choice) */
  const [appliedHash, setAppliedHash] = useState("");
  /** the last file sent through the drop area: the area shows it being read until the fields are out */
  const [droppedId, setDroppedId] = useState<string | null>(null);

  // Deep link: /client/documents#<document id or workflow id> opens that document.
  if (docs.data && hash !== appliedHash) {
    if (!hash) {
      setAppliedHash(hash);
    } else {
      const match = docs.data.find((doc) => doc.id === hash || doc.workflow_id === hash);
      if (match) {
        setAppliedHash(hash);
        setSeed(match);
        setOpenId(match.id);
      }
      // not in the list yet: keep waiting, a refresh may bring it in
    }
  }

  const openDoc = (doc: Doc) => {
    setAppliedHash(hash);
    setSeed(doc);
    setOpenId(doc.id);
  };

  const onUploaded = (result: UploadResult) => {
    if (!result || !result.document) {
      void docs.refresh();
      return;
    }
    // show the new row immediately, then let the live feed take over
    if (docs.data) docs.setData([result.document, ...docs.data.filter((doc) => doc.id !== result.document.id)]);
    openDoc(result.document);
    void docs.refresh();
  };

  const sendFile = (file: File) => {
    void upload.run(() => clientApi.uploadDocument(file), {
      success: "Sent to Document Intelligence Bot",
      error: "Upload failed",
      onSuccess: (result) => {
        onUploaded(result);
        if (result?.document) setDroppedId(result.document.id);
      },
    });
  };

  const sendSample = (item: SampleDoc) => {
    void sample.run(() => clientApi.uploadSample(item.id), {
      key: item.id,
      success: "Sent to Document Intelligence Bot",
      error: "Could not send the sample",
      onSuccess: onUploaded,
    });
  };

  /** Closing the drawer also drops a deep link to a document from the address, so a reload keeps it closed. */
  const closeDrawer = () => {
    const linked = (doc: Doc) => doc.id === hash || doc.workflow_id === hash;
    // the hash stays "applied", so it cannot reopen the drawer before the address change is read back
    if (hash && ((seed && linked(seed)) || docs.data?.some(linked))) clearHash();
    setOpenId(null);
  };

  const anyUpload = upload.busy || sample.busy;
  const liveSeed = (openId ? docs.data?.find((doc) => doc.id === openId) : null) ?? seed;
  const dropped = droppedId ? docs.data?.find((doc) => doc.id === droppedId) : undefined;
  const reading = dropped && isBeingRead(dropped) ? { name: dropped.filename } : null;

  return (
    <>
      <PageHeader
        title="Documents"
        subtitle="Send an invoice, receipt or statement and follow its progress."
        actions={
          <>
            <LinkButton href="/client/todo" variant="secondary" icon={<ListChecks />}>
              To-do
            </LinkButton>
            <AskGrokButton prefill="What is the status of the last document I sent?">Ask Grok Bot</AskGrokButton>
          </>
        }
      />

      <RevealGroup className="space-y-10 sm:space-y-12">
        <UploadArea onFile={sendFile} uploading={upload.busy} disabled={sample.busy} reading={reading} />



        <Disclosure title="Try a sample invoice">
        <SampleInvoices
          samples={samples.data}
          loading={samples.loading}
          error={samples.error}
          onRetry={() => void samples.refresh()}
          docs={docs.data ?? []}
          views={views}
          sendingId={sample.busyKey}
          disabled={anyUpload}
          onSend={sendSample}
          onView={openDoc}
        />

        </Disclosure>
        <DocumentsTable
          docs={docs.data}
          views={views}
          loading={docs.loading}
          error={docs.error}
          onRetry={() => void docs.refresh()}
          selectedId={openId}
          onOpen={openDoc}
        />
        <Disclosure title="How document review works"><PipelineLegend /></Disclosure>
      </RevealGroup>

      <DocumentDrawer docId={openId} seed={liveSeed} docs={docs.data ?? []} onClose={closeDrawer} />
    </>
  );
}
