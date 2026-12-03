"use client";

import { useState } from "react";
import { usePortal, useToast } from "@/components/providers/portal";
import { publicApi } from "@/lib/api";
import { cn } from "@/lib/format";

export function DemoModeSwitch({ className }: { className?: string }) {
  const { portal, meta, refreshMeta } = usePortal();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const on = meta.ai.driver === "native";
  const available = Boolean(meta.ai.routines_ready);

  async function toggle() {
    setSaving(true);
    try {
      await publicApi.setDemoMode(portal, on ? "sim" : "native");
      await refreshMeta();
    } catch (err) {
      toast({ title: "Couldn’t change demo mode", description: err instanceof Error ? err.message : undefined, tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <button
      type="button"
      role="switch"
      aria-label="Grok Bot routines"
      aria-checked={on}
      aria-busy={saving}
      disabled={saving || (!available && !on)}
      title={available ? "Choose how new workflows run" : "Connect both Grok Bot routines in Settings"}
      onClick={toggle}
      className={cn("flex min-h-10 w-full items-center justify-between gap-3 rounded-[var(--r-ctl)] text-left text-xs text-ink hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default", className)}
    >
      <span>{on ? "Routines on" : meta.ai.driver === "api" ? "Grok API" : "Simulation"}</span>
      <span aria-hidden="true" className={cn("inline-flex h-5 w-9 shrink-0 items-center rounded-full border px-0.5 transition-colors", on ? "border-accent bg-accent" : "border-line-2 bg-hover")}>
        <span className={cn("block h-3.5 w-3.5 rounded-full shadow-sm transition-transform motion-reduce:transition-none", on ? "translate-x-[0.9375rem] bg-white" : "bg-ink-3")} />
      </span>
    </button>
  );
}
