"use client";

import { useRef, useState, type DragEvent } from "react";
import { Upload } from "lucide-react";
import { Button, Spinner } from "@/components/ui";
import { useToast } from "@/components/providers/portal";
import { fileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

/*
 * The drop area for a missing document. It takes and checks files exactly like the Documents page dropzone
 * (components/client/documents/FileDropzone.tsx): one file at a time, the same types, the same 20 MB limit and the
 * same warning toasts. Only the layout differs: a compact row that sits inside a decision panel.
 */

/** File types the document vault accepts. */
const ACCEPTED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".txt", ".csv"];
const ACCEPT_ATTR = ACCEPTED_EXTENSIONS.join(",");
const ACCEPT_LABEL = "PDF, PNG, JPG, TXT or CSV";
const MAX_BYTES = 20 * 1024 * 1024;

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

function hasFiles(event: DragEvent<HTMLDivElement>): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

/**
 * Drag-and-drop area with a "Choose file" button. Takes one file at a time, checks the type and size, and hands
 * the file to `onFile`. While `busy` it shows the file name with a spinner and ignores new files.
 * `title` invites a drag where one is possible (a mouse and room for the row layout); on touch screens and in a
 * narrow panel `touchTitle` says what the tap does instead (the picker offers the camera for the image types).
 */
export function DropArea({
  onFile,
  busy = false,
  disabled = false,
  title = "Drag a file here",
  touchTitle = "Choose a file or take a photo",
  hint,
  buttonLabel = "Choose file",
  busyLabel = "Uploading",
  className,
}: {
  onFile: (file: File) => void;
  busy?: boolean;
  disabled?: boolean;
  title?: string;
  touchTitle?: string;
  hint?: string;
  buttonLabel?: string;
  busyLabel?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [over, setOver] = useState(false);
  const [picked, setPicked] = useState<{ name: string; size: number } | null>(null);
  const { toast } = useToast();
  const locked = busy || disabled;

  const take = (files: FileList | null) => {
    if (locked || !files || files.length === 0) return;
    const file = files[0];
    if (!ACCEPTED_EXTENSIONS.includes(extensionOf(file.name))) {
      toast({
        title: "That file type is not supported",
        description: `Please send a ${ACCEPT_LABEL} file.`,
        tone: "warning",
      });
      return;
    }
    if (file.size === 0) {
      toast({ title: "That file is empty", description: "Please pick a file with something in it.", tone: "warning" });
      return;
    }
    if (file.size > MAX_BYTES) {
      toast({
        title: "That file is too large",
        description: `${file.name} is ${fileSize(file.size)}. The limit is ${fileSize(MAX_BYTES)}.`,
        tone: "warning",
      });
      return;
    }
    if (files.length > 1) {
      toast({ title: "One file at a time", description: `We took ${file.name}. Send the others next.`, tone: "info" });
    }
    setPicked({ name: file.name, size: file.size });
    onFile(file);
  };

  const openPicker = () => {
    if (!locked) inputRef.current?.click();
  };

  const onDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth.current += 1;
    if (!locked) setOver(true);
  };
  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = locked ? "none" : "copy";
  };
  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setOver(false);
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setOver(false);
    take(event.dataTransfer.files);
  };

  return (
    <div
      onClick={openPicker}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      aria-busy={busy || undefined}
      data-over={over || undefined}
      className={cn(
        "flex min-h-[5.5rem] flex-col items-center gap-3 rounded-[var(--r-ctl)] border border-dashed px-4 py-5 text-center transition-colors",
        "@sm/panel:flex-row @sm/panel:gap-4 @sm/panel:text-left",
        over ? "border-accent bg-accent-soft" : "border-ink-4 bg-well",
        locked ? "cursor-default" : "cursor-pointer hover:border-ink-3",
        disabled && !busy && "opacity-60",
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose a file to upload"
        disabled={locked}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => {
          take(event.target.files);
          event.target.value = "";
        }}
      />

      {busy ? (
        <>
          <Spinner className="h-5 w-5 shrink-0 text-accent-fg" />
          <div role="status" aria-live="polite" className="min-w-0 max-w-full flex-1">
            <p className="text-sm font-medium leading-5 text-ink">{busyLabel}</p>
            {picked ? (
              <p className="mt-0.5 truncate text-[0.8125rem] leading-5 text-ink-3">
                {picked.name} <span className="font-mono text-xs tabular-nums">· {fileSize(picked.size)}</span>
              </p>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <Upload
            className={cn("h-5 w-5 shrink-0 transition-colors", over ? "text-accent-fg" : "text-ink-3")}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="min-w-0 max-w-full flex-1">
            <p className="text-sm font-medium leading-5 text-ink">
              {over ? (
                "Drop it to send"
              ) : (
                <>
                  <span className="hidden @sm/panel:pointer-fine:inline">{title}</span>
                  <span className="@sm/panel:pointer-fine:hidden">{touchTitle}</span>
                </>
              )}
            </p>
            <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">{hint ?? `${ACCEPT_LABEL} · one file at a time`}</p>
          </div>
          <Button
            size="sm"
            disabled={locked}
            onClick={(event) => {
              event.stopPropagation();
              openPicker();
            }}
          >
            {buttonLabel}
          </Button>
        </>
      )}
    </div>
  );
}
