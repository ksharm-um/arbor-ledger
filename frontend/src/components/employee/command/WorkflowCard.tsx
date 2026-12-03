"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { StatusChip } from "@/components/domain";
import { readableText } from "@/lib/format";
import type { Workflow } from "@/lib/types";
import { workflowHref } from "./helpers";

export function WorkflowCard({ workflow }: { workflow: Workflow }) {
  return (
    <Link href={workflowHref(workflow.id)} className="workspace-row">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{readableText(workflow.title)}</span>
        <span className="mt-1 block text-xs text-ink-3">{workflow.client_name} · {workflow.stage_label}</span>
      </span>
      <StatusChip kind="workflow" status={workflow.status} />
      <ChevronRight size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
    </Link>
  );
}
