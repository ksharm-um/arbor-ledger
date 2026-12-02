"use client";

/*
 * Dropzone (Kibo UI, Hayden Bleasel): a compound dropzone (Dropzone, DropzoneEmptyState, DropzoneContent).
 * Listed on 21st.dev as @haydenbleasel/dropzone (https://21st.dev/@haydenbleasel/components/dropzone);
 * source taken from the author's own registry: Kibo UI (kibo-ui.com,
 * components/kibo-ui/dropzone/index.tsx); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - `react-dropzone` is not installed. The useDropzone call is replaced by native drag events and a hidden
 *    <input type="file">, with react-dropzone's own checks and messages: accept (MIME type, type/*, extension),
 *    maxSize, minSize, maxFiles ("Too many files" rejects the whole drop). As upstream, any rejection calls
 *    onError with the first message and onDrop is not called. The types it exported (DropzoneOptions["accept"],
 *    FileRejection, DropEvent) are declared locally.
 *    Not carried over: the other useDropzone options upstream passed through (noClick, noKeyboard, validator,
 *    getFilesFromEvent, onDragEnter ...) and folder drops (directories are not walked).
 *  - upstream rendered shadcn's <Button variant="outline">, which does not exist here; it is a plain <button>
 *    carrying the same layout classes with token colours (bg-surface, border-line-2). While a file is dragged
 *    over it the frame turns accent.
 *  - colours inside (bg-muted, text-muted-foreground) already resolve through the shadcn aliases.
 *  - focus: the global :focus-visible ring applies to the button.
 */

import { UploadIcon } from "lucide-react";
import type { ReactNode } from "react";
import { createContext, useContext, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type DropzoneContextType = {
  src?: File[];
  accept?: DropzoneAccept;
  maxSize?: number;
  minSize?: number;
  maxFiles?: number;
};

const renderBytes = (bytes: number) => {
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }

  return `${size.toFixed(2)}${units[unitIndex]}`;
};

const DropzoneContext = createContext<DropzoneContextType | undefined>(
  undefined
);

/** MIME type (or `type/*`) -> file extensions, the shape react-dropzone uses: { "application/pdf": [".pdf"] }. */
export type DropzoneAccept = Record<string, readonly string[]>;

export type FileError = {
  code:
    | "file-invalid-type"
    | "file-too-large"
    | "file-too-small"
    | "too-many-files";
  message: string;
};

export type FileRejection = { file: File; errors: FileError[] };

export type DropEvent =
  | React.DragEvent<HTMLElement>
  | React.ChangeEvent<HTMLInputElement>;

export type DropzoneProps = {
  src?: File[];
  className?: string;
  accept?: DropzoneAccept;
  /** 0 means no limit. */
  maxFiles?: number;
  maxSize?: number;
  minSize?: number;
  disabled?: boolean;
  onDrop?: (
    acceptedFiles: File[],
    fileRejections: FileRejection[],
    event: DropEvent
  ) => void;
  onError?: (error: Error) => void;
  children?: ReactNode;
};

const acceptTokens = (accept?: DropzoneAccept) =>
  accept
    ? Object.entries(accept).flatMap(([type, extensions]) => [
        type,
        ...extensions,
      ])
    : [];

/** Same matching as an <input accept>: ".ext" by file name, "type/*" by prefix, otherwise the exact MIME type. */
const matchesAccept = (file: File, tokens: string[]) => {
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return tokens.some((raw) => {
    const token = raw.trim().toLowerCase();
    if (token.startsWith(".")) return name.endsWith(token);
    if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1));
    return type === token;
  });
};

const bytes = (count: number) => `${count} ${count === 1 ? "byte" : "bytes"}`;

/** True while the thing being dragged is a file from the desktop (not text or a link). */
const carriesFiles = (event: React.DragEvent) =>
  Array.from(event.dataTransfer.types).includes("Files");

export const Dropzone = ({
  accept,
  maxFiles = 1,
  maxSize,
  minSize,
  onDrop,
  onError,
  disabled,
  src,
  className,
  children,
}: DropzoneProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [isDragActive, setIsDragActive] = useState(false);
  const tokens = acceptTokens(accept);

  // Native stand-in for react-dropzone's useDropzone: same checks, same messages, same order.
  const handleFiles = (incoming: File[], event: DropEvent) => {
    const acceptedFiles: File[] = [];
    const fileRejections: FileRejection[] = [];

    for (const file of incoming) {
      const errors: FileError[] = [];
      if (!matchesAccept(file, tokens)) {
        errors.push({
          code: "file-invalid-type",
          message: `File type must be ${
            tokens.length > 1 ? `one of ${tokens.join(", ")}` : tokens[0]
          }`,
        });
      }
      if (maxSize !== undefined && file.size > maxSize) {
        errors.push({
          code: "file-too-large",
          message: `File is larger than ${bytes(maxSize)}`,
        });
      }
      if (minSize !== undefined && file.size < minSize) {
        errors.push({
          code: "file-too-small",
          message: `File is smaller than ${bytes(minSize)}`,
        });
      }
      if (errors.length > 0) {
        fileRejections.push({ file, errors });
      } else {
        acceptedFiles.push(file);
      }
    }

    if (maxFiles >= 1 && acceptedFiles.length > maxFiles) {
      for (const file of acceptedFiles) {
        fileRejections.push({
          file,
          errors: [{ code: "too-many-files", message: "Too many files" }],
        });
      }
      acceptedFiles.length = 0;
    }

    if (fileRejections.length > 0) {
      const message = fileRejections.at(0)?.errors.at(0)?.message;
      onError?.(new Error(message));
      return;
    }

    onDrop?.(acceptedFiles, fileRejections, event);
  };

  return (
    <DropzoneContext.Provider
      key={JSON.stringify(src)}
      value={{ src, accept, maxSize, minSize, maxFiles }}
    >
      <button
        className={cn(
          "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--r-card)] border border-line-2 bg-surface text-sm font-medium text-ink shadow-card transition-colors hover:border-ink-4 hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-50",
          "relative h-auto w-full flex-col overflow-hidden p-8",
          isDragActive &&
            "border-accent bg-accent-soft outline-none ring-1 ring-ring hover:border-accent hover:bg-accent-soft",
          className
        )}
        disabled={disabled}
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragEnter={(event) => {
          if (disabled || !carriesFiles(event)) return;
          event.preventDefault();
          dragDepth.current += 1;
          setIsDragActive(true);
        }}
        onDragOver={(event) => {
          if (disabled || !carriesFiles(event)) return;
          // Without this the browser opens the file instead of firing `drop`.
          event.preventDefault();
        }}
        onDragLeave={(event) => {
          if (disabled || !carriesFiles(event)) return;
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setIsDragActive(false);
        }}
        onDrop={(event) => {
          if (disabled || !carriesFiles(event)) return;
          event.preventDefault();
          dragDepth.current = 0;
          setIsDragActive(false);
          handleFiles(Array.from(event.dataTransfer.files), event);
        }}
      >
        <input
          accept={tokens.length > 0 ? tokens.join(",") : undefined}
          disabled={disabled}
          hidden
          multiple={maxFiles !== 1}
          // The click on the input bubbles to the button, which would open the picker again.
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            const input = event.currentTarget;
            handleFiles(Array.from(input.files ?? []), event);
            // Lets the same file be chosen twice in a row.
            input.value = "";
          }}
          ref={inputRef}
          tabIndex={-1}
          type="file"
        />
        {children}
      </button>
    </DropzoneContext.Provider>
  );
};

const useDropzoneContext = () => {
  const context = useContext(DropzoneContext);

  if (!context) {
    throw new Error("useDropzoneContext must be used within a Dropzone");
  }

  return context;
};

export type DropzoneContentProps = {
  children?: ReactNode;
  className?: string;
};

const maxLabelItems = 3;

export const DropzoneContent = ({
  children,
  className,
}: DropzoneContentProps) => {
  const { src } = useDropzoneContext();

  if (!src) {
    return null;
  }

  if (children) {
    return children;
  }

  return (
    <div className={cn("flex flex-col items-center justify-center", className)}>
      <div className="flex size-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <UploadIcon size={16} />
      </div>
      <p className="my-2 w-full truncate font-medium text-sm">
        {src.length > maxLabelItems
          ? `${new Intl.ListFormat("en").format(
              src.slice(0, maxLabelItems).map((file) => file.name)
            )} and ${src.length - maxLabelItems} more`
          : new Intl.ListFormat("en").format(src.map((file) => file.name))}
      </p>
      <p className="w-full text-wrap text-muted-foreground text-xs">
        Drag and drop or click to replace
      </p>
    </div>
  );
};

export type DropzoneEmptyStateProps = {
  children?: ReactNode;
  className?: string;
};

export const DropzoneEmptyState = ({
  children,
  className,
}: DropzoneEmptyStateProps) => {
  const { src, accept, maxSize, minSize, maxFiles } = useDropzoneContext();

  if (src) {
    return null;
  }

  if (children) {
    return children;
  }

  let caption = "";

  if (accept) {
    caption += "Accepts ";
    caption += new Intl.ListFormat("en").format(Object.keys(accept));
  }

  if (minSize && maxSize) {
    caption += ` between ${renderBytes(minSize)} and ${renderBytes(maxSize)}`;
  } else if (minSize) {
    caption += ` at least ${renderBytes(minSize)}`;
  } else if (maxSize) {
    caption += ` less than ${renderBytes(maxSize)}`;
  }

  return (
    <div className={cn("flex flex-col items-center justify-center", className)}>
      <div className="flex size-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <UploadIcon size={16} />
      </div>
      <p className="my-2 w-full truncate text-wrap font-medium text-sm">
        Upload {maxFiles === 1 ? "a file" : "files"}
      </p>
      <p className="w-full truncate text-wrap text-muted-foreground text-xs">
        Drag and drop or click to upload
      </p>
      {caption && (
        <p className="text-wrap text-muted-foreground text-xs">{caption}.</p>
      )}
    </div>
  );
};
