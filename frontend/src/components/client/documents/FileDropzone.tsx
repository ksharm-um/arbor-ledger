"use client";

import { useRef, useState, type DragEvent } from "react";
import { FileText, FileUp, Upload } from "lucide-react";
import { Button } from "@/components/ui";
import { ScanOverlay } from "@/components/fx";
import { useToast } from "@/components/providers/portal";
import { cn, fileSize } from "@/lib/format";

/** File types the document vault accepts. */
export const ACCEPTED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".txt", ".csv"];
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
 * Drag-and-drop zone with a "Choose file" button. Takes one file at a time, checks the type and size, and
 * hands the file to `onFile`. While `busy` it shows the file name with a progress line and ignores new files.
 * `reading` names a file that was sent and is still being read: a scan line passes over the zone while it
 * stays ready for the next file.
 */
export function FileDropzone({
  onFile,
  busy = false,
  disabled = false,
  title = "Drag a file here",
  hint,
  buttonLabel = "Choose file",
  busyLabel = "Uploading",
  compact = false,
  reading = null,
  className,
}: {
  onFile: (file: File) => void;
  busy?: boolean;
  disabled?: boolean;
  title?: string;
  hint?: string;
  buttonLabel?: string;
  busyLabel?: string;
  /** smaller padding, for use inside a detail panel */
  compact?: boolean;
  /** a file sent from here that Document Intelligence is still reading */
  reading?: { name: string } | null;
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

  const scanning = !busy && Boolean(reading);

  return (
    <div
      onClick={openPicker}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      aria-busy={busy || undefined}
      data-state={busy ? "sending" : over ? "drag-over" : scanning ? "reading" : "idle"}
      className={cn(
        "group/drop relative isolate flex flex-col items-center justify-center overflow-hidden rounded-[var(--r-card)] border border-dashed text-center",
        "transition-[background-color,border-color] duration-150 ease-out",
        compact ? "px-4 py-6" : "min-h-64 px-5 py-12 sm:px-8",
        over ? "border-accent bg-accent-soft" : "border-line-2 bg-surface",
        locked ? "cursor-default" : "cursor-pointer",
        !locked && !over && "hover:border-ink-4",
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

      {/* The resting content stays laid out (invisible) while a file is sent, so the area never changes height. */}
      <div className={cn("relative flex w-full flex-col items-center", compact ? "gap-3" : "gap-4", busy && "invisible")}>
        {/* a plain icon over the words: ink-3 at rest, the accent while a file is held over the area */}
        <Upload
          aria-hidden="true"
          strokeWidth={1.75}
          className={cn(
            "shrink-0 transition-colors duration-150",
            compact ? "size-[1.125rem]" : "size-5",
            over ? "text-accent-fg" : "text-ink-3",
            !locked && !over && "group-hover/drop:text-ink-2",
          )}
        />
        <div className="min-w-0 max-w-full">
          <p className={cn("text-balance font-medium tracking-tight text-ink", compact ? "text-sm leading-5" : "text-[0.9375rem] leading-6")}>
            {over ? "Drop it to send" : title}
          </p>
          <p className="mt-0.5 text-balance text-[0.8125rem] leading-5 text-ink-3">{hint ?? `${ACCEPT_LABEL} · one file at a time`}</p>
        </div>
        <Button
          variant={compact ? "secondary" : "primary"}
          size={compact ? "sm" : "md"}
          icon={<FileUp />}
          disabled={locked}
          onClick={(event) => {
            event.stopPropagation();
            openPicker();
          }}
        >
          {buttonLabel}
        </Button>
      </div>

      {busy ? (
        <div className={cn("absolute inset-0 flex flex-col items-center justify-center", compact ? "gap-3 px-4" : "gap-4 px-5 sm:px-8")}>
          <FileText aria-hidden="true" strokeWidth={1.75} className={cn("shrink-0 text-ink-3", compact ? "size-[1.125rem]" : "size-5")} />
          <div role="status" aria-live="polite" className="min-w-0 max-w-full">
            <p className={cn("font-medium tracking-tight text-ink", compact ? "text-sm leading-5" : "text-[0.9375rem] leading-6")}>
              {busyLabel}
            </p>
            {picked ? (
              <p className="mt-0.5 flex min-w-0 max-w-full items-baseline justify-center gap-1.5 text-[0.8125rem] leading-5 text-ink-3">
                <span className="min-w-0 truncate">{picked.name}</span>
                <span className="shrink-0 font-mono text-xs tabular-nums">· {fileSize(picked.size)}</span>
              </p>
            ) : null}
          </div>
          {/* a plain progress line: the upload itself reports no progress, so the bar runs across */}
          <span aria-hidden="true" className="relative block h-[3px] w-40 max-w-full overflow-hidden rounded-full bg-line">
            <span className="absolute inset-y-0 left-0 w-1/4 animate-scan rounded-full bg-accent motion-reduce:w-full motion-reduce:animate-none motion-reduce:opacity-50" />
          </span>
        </div>
      ) : null}

      <ScanOverlay active={scanning} label={reading ? `Reading ${reading.name}` : undefined} />
    </div>
  );
}
