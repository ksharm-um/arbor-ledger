"use client";

import { Lock } from "lucide-react";
import { usePortal } from "@/components/providers/portal";
import { FileDropzone } from "./FileDropzone";

/** The focal object of the Documents page: the drop area, then the one line about who can see the files. */
export function UploadArea({
  onFile,
  uploading,
  disabled,
  reading,
}: {
  onFile: (file: File) => void;
  uploading: boolean;
  /** another upload (a sample) is in flight */
  disabled?: boolean;
  /** the file last sent from here, while Document Intelligence is still reading it */
  reading?: { name: string } | null;
}) {
  const { meta } = usePortal();
  const firm = meta?.firm_name || "Arbor Ledger";
  return (
    <section aria-label="Upload a document">
      <FileDropzone
        onFile={onFile}
        busy={uploading}
        disabled={disabled}
        reading={reading}
        title="Drop an invoice, receipt or statement here"
        hint="PDF, PNG, JPG, TXT or CSV · up to 20 MB · one file at a time"
        busyLabel="Sending to Document Intelligence Bot"
      />
      <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-ink-3">
        <Lock className="mt-[0.1875rem] size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>Your files are kept in a private vault that only you and your {firm} team can open.</span>
      </p>
    </section>
  );
}
