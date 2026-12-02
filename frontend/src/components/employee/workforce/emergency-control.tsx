"use client";

import { useState } from "react";
import { OctagonPause, Play } from "lucide-react";
import { Marker } from "@/components/domain";
import { Panel } from "@/components/fx";
import { Button, ConfirmDialog } from "@/components/ui";
import { useToast } from "@/components/providers/portal";
import { useAction } from "@/lib/hooks";
import { employeeApi } from "@/lib/api";
import { cn } from "@/lib/format";

type OnChanged = () => Promise<void> | void;

/**
 * The emergency pause: stops every bot from starting new work, after a confirmation. It sits in the page header while
 * the bots run; while the pause is on, `PausedBanner` takes its place at the top of the page.
 */
export function PauseAllButton({ onChanged, className }: { onChanged: OnChanged; className?: string }) {
  const { toast } = useToast();
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      {/* The first step of a destructive flow is an ordinary button in the danger ink; the solid danger button is the confirmation. */}
      <Button
        variant="secondary"
        icon={<OctagonPause />}
        onClick={() => setConfirming(true)}
        className={cn("text-danger-fg hover:border-danger-line hover:text-danger-fg", className)}
      >
        Pause all bots
      </Button>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        tone="danger"
        title="Pause all bots?"
        description="No bot will start new work until you resume. Work in flight stops at the next tool call."
        confirmLabel="Pause all bots"
        onConfirm={async () => {
          try {
            await employeeApi.pauseAll();
          } catch (err) {
            const message = err instanceof Error ? err.message : "The bots could not be paused.";
            toast({ title: "Bots were not paused", description: message, tone: "error" });
            throw err;
          }
          toast({ title: "All bots paused", description: "Nothing new starts until you resume.", tone: "warning" });
          await onChanged();
        }}
      />
    </>
  );
}

function ResumeAllButton({ onChanged }: { onChanged: OnChanged }) {
  const { busy, run } = useAction();
  return (
    <Button
      icon={<Play />}
      loading={busy}
      onClick={() =>
        void run(() => employeeApi.resumeAll(), {
          success: "All bots resumed",
          error: "Bots were not resumed",
          onSuccess: () => void onChanged(),
        })
      }
    >
      Resume all
    </Button>
  );
}

/**
 * The emergency pause while it is on, said once, at the top of the page, in the danger colour, with Resume all. The
 * fleet, the roster and the inspector only say "Paused" for each bot.
 */
export function PausedBanner({ onChanged, className }: { onChanged: OnChanged; className?: string }) {
  return (
    <Panel tone="danger" role="alert" className={cn("@container border-danger-line bg-danger-soft", className)}>
      {/* the words on the left, the one button on the right; stacked when narrow */}
      <div className="flex flex-col gap-x-8 gap-y-3 @2xl:flex-row @2xl:items-center @2xl:justify-between">
        <div className="min-w-0 max-w-3xl">
          <h2 className="flex items-center gap-2 text-sm font-semibold leading-5 tracking-tight text-danger-fg">
            <Marker tone="rose" />
            All bots are paused
          </h2>
          <p className="mt-1 text-[0.8125rem] leading-5 text-ink-2">
            No bot starts new work, queued tasks stay queued and workflows wait where they are. Human decisions are
            still recorded and are picked up when you resume.
          </p>
        </div>
        <div className="shrink-0">
          <ResumeAllButton onChanged={onChanged} />
        </div>
      </div>
    </Panel>
  );
}
