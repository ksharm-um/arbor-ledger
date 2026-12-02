"use client";

/*
 * File Upload (Aceternity UI, Manu Arora): a drop area with a tile that lifts on hover and turns into the file card.
 * Listed on 21st.dev as @manuarora700/file-upload (https://21st.dev/@manuarora700/components/file-upload);
 * source taken from the author's own registry: Aceternity UI (ui.aceternity.com); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - `react-dropzone` is not installed: the drop handling is native drag events on the root plus the hidden file
 *    input that was already there. Same rules as upstream's useDropzone({ multiple: false, noClick: true }): one
 *    file per drop (a drop of several files is ignored), no type or size checks. The console.log on rejection is
 *    gone.
 *  - icons: @tabler/icons-react (not installed) became lucide-react (Upload).
 *  - colours: neutral / gray / white became tokens (bg-raised cards, bg-well chips, ink text); the dashed
 *    hover outline went from sky-400 to the accent; the checkerboard backdrop is built from surface / canvas / line.
 *  - the two lines of copy are props now (`title`, `description`); defaults are upstream's wording.
 *  - the input id and the motion layoutIds were global literals ("file-upload-handle", "file-upload"), so two
 *    instances on a page shared them and the tile animated from one into the other; they are derived from useId.
 *  - accessibility: the click target is a keyboard-operable button (role, tabIndex, Enter / Space) with the
 *    global focus ring.
 *  - prefers-reduced-motion: <MotionConfig reducedMotion="user"> stops the lift and the layout glide.
 */
import { cn } from "@/lib/utils";
import React, { useId, useRef, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { Upload } from "lucide-react";

const mainVariant = {
  initial: {
    x: 0,
    y: 0,
  },
  animate: {
    x: 20,
    y: -20,
    opacity: 0.9,
  },
};

const secondaryVariant = {
  initial: {
    opacity: 0,
  },
  animate: {
    opacity: 1,
  },
};

/** True while the thing being dragged is a file from the desktop (not text or a link). */
const carriesFiles = (event: React.DragEvent) =>
  Array.from(event.dataTransfer.types).includes("Files");

export const FileUpload = ({
  onChange,
  title = "Upload file",
  description = "Drag or drop your files here or click to upload",
}: {
  onChange?: (files: File[]) => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [isDragActive, setIsDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const uid = useId();

  const handleFileChange = (newFiles: File[]) => {
    setFiles((prevFiles) => [...prevFiles, ...newFiles]);
    onChange?.(newFiles);
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  // Native stand-in for useDropzone({ multiple: false, noClick: true }).
  const rootProps = {
    onDragEnter: (event: React.DragEvent<HTMLDivElement>) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      dragDepth.current += 1;
      setIsDragActive(true);
    },
    onDragOver: (event: React.DragEvent<HTMLDivElement>) => {
      if (!carriesFiles(event)) return;
      // Without this the browser opens the file instead of firing `drop`.
      event.preventDefault();
    },
    onDragLeave: (event: React.DragEvent<HTMLDivElement>) => {
      if (!carriesFiles(event)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setIsDragActive(false);
    },
    onDrop: (event: React.DragEvent<HTMLDivElement>) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      dragDepth.current = 0;
      setIsDragActive(false);
      const dropped = Array.from(event.dataTransfer.files);
      // multiple: false, as upstream: several files in one drop are rejected.
      if (dropped.length === 1) handleFileChange(dropped);
    },
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="w-full" {...rootProps}>
      <motion.div
        onClick={handleClick}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handleClick();
          }
        }}
        role="button"
        tabIndex={0}
        whileHover="animate"
        className="group/file relative block w-full cursor-pointer overflow-hidden rounded-[var(--r-card)] p-10"
      >
        <input
          ref={fileInputRef}
          id={`${uid}-file-upload-handle`}
          type="file"
          tabIndex={-1}
          onChange={(e) => handleFileChange(Array.from(e.target.files || []))}
          className="hidden"
        />
        <div className="absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,white,transparent)]">
          <GridPattern />
        </div>
        <div className="flex flex-col items-center justify-center">
          <p className="relative z-20 font-sans text-base font-bold text-ink">
            {title}
          </p>
          <p className="relative z-20 mt-2 font-sans text-base font-normal text-ink-3">
            {description}
          </p>
          <div className="relative mx-auto mt-10 w-full max-w-xl">
            {files.length > 0 &&
              files.map((file, idx) => (
                <motion.div
                  key={"file" + idx}
                  layoutId={`${uid}-file-upload${idx === 0 ? "" : "-" + idx}`}
                  className={cn(
                    "relative z-40 mx-auto mt-4 flex w-full flex-col items-start justify-start overflow-hidden rounded-[var(--r-ctl)] border border-line bg-raised p-4 md:h-24",
                    "shadow-card",
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-4">
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      layout
                      className="max-w-xs truncate text-base text-ink"
                    >
                      {file.name}
                    </motion.p>
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      layout
                      className="w-fit shrink-0 rounded-md bg-well px-2 py-1 font-mono text-xs text-ink-2"
                    >
                      {(file.size / (1024 * 1024)).toFixed(2)} MB
                    </motion.p>
                  </div>

                  <div className="mt-2 flex w-full flex-col items-start justify-between text-sm text-ink-3 md:flex-row md:items-center">
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      layout
                      className="rounded-md bg-well px-1 py-0.5"
                    >
                      {file.type || "file"}
                    </motion.p>

                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      layout
                    >
                      modified{" "}
                      {new Date(file.lastModified).toLocaleDateString()}
                    </motion.p>
                  </div>
                </motion.div>
              ))}
            {!files.length && (
              <motion.div
                layoutId={`${uid}-file-upload`}
                variants={mainVariant}
                transition={{
                  type: "spring",
                  stiffness: 300,
                  damping: 20,
                }}
                className={cn(
                  "relative z-40 mx-auto mt-4 flex h-32 w-full max-w-[8rem] items-center justify-center rounded-[var(--r-ctl)] border border-line bg-raised group-hover/file:shadow-float",
                  "shadow-pop",
                )}
              >
                {isDragActive ? (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center text-ink-2"
                  >
                    Drop it
                    <Upload aria-hidden="true" className="h-4 w-4 text-ink-3" />
                  </motion.p>
                ) : (
                  <Upload aria-hidden="true" className="h-4 w-4 text-ink-2" />
                )}
              </motion.div>
            )}

            {!files.length && (
              <motion.div
                variants={secondaryVariant}
                className="absolute inset-0 z-30 mx-auto mt-4 flex h-32 w-full max-w-[8rem] items-center justify-center rounded-[var(--r-ctl)] border border-dashed border-accent bg-transparent opacity-0"
              ></motion.div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
    </MotionConfig>
  );
};

export function GridPattern() {
  const columns = 41;
  const rows = 11;
  return (
    <div className="flex shrink-0 scale-105 flex-wrap items-center justify-center gap-x-px gap-y-px bg-line">
      {Array.from({ length: rows }).map((_, row) =>
        Array.from({ length: columns }).map((_, col) => {
          const index = row * columns + col;
          return (
            <div
              key={`${col}-${row}`}
              className={`flex h-10 w-10 shrink-0 rounded-[2px] ${
                index % 2 === 0
                  ? "bg-surface"
                  : "bg-surface shadow-[0px_0px_1px_3px_var(--canvas)_inset]"
              }`}
            />
          );
        }),
      )}
    </div>
  );
}
