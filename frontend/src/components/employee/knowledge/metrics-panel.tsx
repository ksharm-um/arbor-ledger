"use client";

import { Card, CardHeader, Skeleton, Stat } from "@/components/ui";
import { Figure } from "@/components/fx";
import { BarChart, Marker } from "@/components/domain";
import { pct } from "@/lib/format";
import type { KnowledgeMetrics } from "@/lib/types";
import { formatSeconds } from "./util";

function wholePercent(n: number): string {
  return pct(n, 0);
}

function hours(n: number): string {
  return `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}h`;
}

/**
 * Six numbers on one surface with hairline dividers (the StatStrip idea folded into three columns, two when narrow).
 * The gap shows the line colour between the cells; the background stops at the border so outer and inner rules match.
 */
const RULED_GRID =
  "ui-card grid h-full grid-cols-2 gap-px overflow-hidden bg-line bg-clip-padding @lg:grid-cols-3 [&>*]:bg-surface [&>*]:p-4 sm:[&>*]:p-5";

const LAYOUT = "grid gap-4 @4xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]";

/** The six learning metrics beside the weekly acceptance / automation trend. */
export function MetricsPanel({ metrics }: { metrics: KnowledgeMetrics }) {
  const weekly = metrics.weekly ?? [];
  return (
    <div className={LAYOUT}>
      <div className="@container min-w-0">
        <div className={RULED_GRID}>
          <Stat
            bare
            label="Acceptance rate"
            value={<Figure value={metrics.acceptance_rate} format={wholePercent} />}
            sub="Bot proposals approved unchanged"
          />
          <Stat
            bare
            label="Automation rate"
            value={<Figure value={metrics.auto_rate} format={wholePercent} />}
            sub="Work finished with no human touch"
          />
          <Stat
            bare
            label="Corrections (30d)"
            value={<Figure value={metrics.corrections_30d} format="int" />}
            sub={`${metrics.missed_exceptions} missed exception${metrics.missed_exceptions === 1 ? "" : "s"}`}
          />
          <Stat
            bare
            label="Rules published"
            value={<Figure value={metrics.rules_published} format="int" />}
            sub={
              metrics.rules_proposed > 0 ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-warn-fg">
                  <Marker tone="amber" />
                  {metrics.rules_proposed} awaiting your approval
                </span>
              ) : (
                "None awaiting approval"
              )
            }
          />
          <Stat
            bare
            label="Avg review time"
            value={metrics.avg_review_seconds > 0 ? formatSeconds(metrics.avg_review_seconds) : "—"}
            sub="From decision request to sign-off"
          />
          <Stat
            bare
            label="Hours saved (30d)"
            value={<Figure value={metrics.hours_saved_30d} format={hours} />}
            sub="Estimated from work the bots completed"
          />
        </div>
      </div>

      <Card className="min-w-0">
        <CardHeader title="Weekly trend" subtitle="Share of proposals accepted unchanged vs. work completed automatically" />
        <BarChart
          height={168}
          ariaLabel="Acceptance rate and automation rate by week"
          format={wholePercent}
          data={weekly.map((week) => ({
            label: week.label,
            values: [
              { key: "acceptance", label: "Accepted unchanged", value: week.acceptance, color: "var(--chart-1)" },
              { key: "auto", label: "Automated", value: week.auto, color: "var(--chart-3)" },
            ],
          }))}
        />
      </Card>
    </div>
  );
}

export function MetricsSkeleton() {
  return (
    <div className={LAYOUT} aria-hidden="true">
      <div className="@container min-w-0">
        <div className={RULED_GRID}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i}>
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="mt-4 h-7 w-1/2" />
              <Skeleton className="mt-3 h-3 w-5/6" />
            </div>
          ))}
        </div>
      </div>
      <Card>
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="mt-2 h-3 w-2/3" />
        <Skeleton className="mt-5 h-44 w-full rounded-[var(--r-ctl)]" />
      </Card>
    </div>
  );
}
