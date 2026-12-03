"use client";

/**
 * Diagrams of work moving between people and bots.
 *
 *   BotFlow    one workflow as a chain of steps: who does each step, where the work is now, who it waits on
 *   FleetFlow  the seven bots as a standing picture: the orchestrator above, the working line, Learning feeding back
 *
 * Motion (docs/DESIGN_SYSTEM.md, principle 7): a beam between two nodes is a handoff, a light on a border is a bot
 * working now. Nothing else in these diagrams moves. The beam and the light are Magic UI's AnimatedBeam and
 * BorderBeam; both rest as a still accent mark under prefers-reduced-motion.
 *
 * Usage reference: docs/FRONTEND_FX_AGENTIC.md
 */
import { useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Check } from "lucide-react";
// the files, not the barrel: the domain barrel imports fx (ActivityFeed uses ToolCall), so the barrel would be a cycle
import { BotAvatar, type BotState } from "@/components/domain/actors";
import { GuardrailBadge } from "@/components/domain/chips";
import { AnimatedBeam, type AnimatedBeamProps } from "@/components/vendor/magicui/animated-beam";
import { BOTS, GUARDRAILS, isBotId, actorLabel } from "@/lib/bots";
import { readableText } from "@/lib/format";
import type { BotId, GuardrailClass, Workflow, WorkflowStep } from "@/lib/types";
import { cn } from "@/lib/utils";

// ───────────────────────────── shared ─────────────────────────────
type Person = "employee" | "client";
/** Colour says whose move it is: accent the machine, warn the firm's employee, info the client, danger blocked. */
type Tone = "accent" | "warn" | "info" | "danger";

const TONE: Record<Tone, { text: string; tile: string; line: string; marker: string; color: string }> = {
  accent: {
    text: "text-accent-fg",
    tile: "border-accent-line bg-accent-soft text-accent-fg",
    line: "border-accent",
    marker: "bg-accent",
    color: "var(--accent)",
  },
  warn: {
    text: "text-warn-fg",
    tile: "border-warn-line bg-warn-soft text-warn-fg",
    line: "border-warn",
    marker: "bg-warn",
    color: "var(--warn)",
  },
  info: {
    text: "text-info-fg",
    tile: "border-info-line bg-info-soft text-info-fg",
    line: "border-info",
    marker: "bg-info",
    color: "var(--info)",
  },
  danger: {
    text: "text-danger-fg",
    tile: "border-danger-line bg-danger-soft text-danger-fg",
    line: "border-danger",
    marker: "bg-danger",
    color: "var(--danger)",
  },
};

/** A still AnimatedBeam: the rail only. The light is transparent and its one pass is over at once. */
const STILL = { gradientStartColor: "transparent", gradientStopColor: "transparent", duration: 0.01, repeat: 0 } as const;
/** Half a pixel on both axes puts a 1px rail on the pixel grid whether it runs across or down. */
const ON_GRID = { startXOffset: 0.5, startYOffset: 0.5, endXOffset: 0.5, endYOffset: 0.5 } as const;

type Anchor = HTMLElement | null;

/**
 * AnimatedBeam between two elements kept in state (set by callback refs) instead of ref objects, so a diagram can
 * hold any number of them, and the beam measures again whenever one of its ends is replaced.
 */
function Beam({ box, from, to, ...beam }: { box: Anchor; from: Anchor; to: Anchor } & Omit<AnimatedBeamProps, "containerRef" | "fromRef" | "toRef">) {
  const container = useMemo(() => ({ current: box }), [box]);
  const start = useMemo(() => ({ current: from }), [from]);
  const end = useMemo(() => ({ current: to }), [to]);
  if (!box || !from || !to) return null;
  return <AnimatedBeam containerRef={container} fromRef={start} toRef={end} {...beam} />;
}

// ───────────────────────────── BotFlow ─────────────────────────────
export type FlowActor = { kind: "bot"; bot: BotId } | { kind: "client" } | { kind: "employee" } | { kind: "system" };

export interface FlowNode {
  id: string;
  label: string;
  actor: FlowActor;
  /**
   * left out on every node, the flow is a neutral map (or follows `activeId` alone). `failed` is a real failure
   * (danger); `rejected` / `cancelled` is where a person stopped the work (neutral).
   */
  status?: "pending" | "active" | "waiting" | "done" | "blocked" | "skipped" | "failed" | "rejected" | "cancelled";
  klass?: GuardrailClass | null;
  /** one short line under the actor; on the current step it takes the colour of whose move it is */
  note?: string;
  /**
   * The person this step hands to. It sets the colour of a waiting step (employee = warn, client = info) and names
   * the person after a bot ("Controller, then accountant"). Left out, a waiting step reads it from its actor, then
   * from its class (C = client), then falls back to the employee.
   */
  waitsOn?: Person | null;
}

export interface BotFlowProps {
  nodes: FlowNode[];
  /** the step the work is on. Left out, it is the first active / waiting / blocked node; null = none */
  activeId?: string | null;
  /** "auto" (default): a row when every node has room, two rows when six or more are tight, a list when narrow */
  orientation?: "horizontal" | "vertical" | "auto";
  size?: "sm" | "md";
  /** false = tiles and connectors only, always in one row; the text moves to tooltips */
  showLabels?: boolean;
  /** false = no travelling light: the edge into the current step is drawn still, in its colour */
  animate?: boolean;
  /** makes every node a button */
  onNodeClick?: (id: string) => void;
  className?: string;
  /** accessible name of the list. Default "Workflow steps" */
  label?: string;
  /** who is reading: their own steps say "You" and "Waiting on you" */
  viewer?: Person;
}

type NodeStatus = NonNullable<FlowNode["status"]>;
type EdgeKind = "plain" | "done" | "ahead";

/** Room (rem) one node needs before the `auto` flow lays out as a row. */
const NODE_MIN = { md: 6.75, sm: 5.75 } as const;
/**
 * Room (rem) per node of a forced `horizontal` row before it scrolls. Smaller than NODE_MIN: the row is the caller's
 * choice, so its labels may wrap, and eight steps still fit beside the docked Ask Grok panel at 1440px.
 */
const ROW_MIN = { md: 5.5, sm: 4.75 } as const;
/** The same without labels: a marker and a short connector. */
const BARE_MIN = { md: 2.75, sm: 2.25 } as const;

/** `slot` is the step marker, so connectors start and end at its edge. */
const SIZE = {
  md: {
    slot: "1.75rem",
    digit: "text-[0.6875rem]",
    check: "size-3",
    label: "text-[0.8125rem] leading-[1.125rem]",
    meta: "text-xs leading-4",
    centre: "pt-[5px]",
  },
  sm: {
    slot: "1.25rem",
    digit: "text-[0.5625rem]",
    check: "size-2.5",
    label: "text-xs leading-4",
    meta: "text-[0.6875rem] leading-[0.875rem]",
    centre: "pt-0.5",
  },
} as const;

/*
 * Layout. The flow answers container queries against a probe that is one node's share of the available width, so
 * the same two breakpoints work for any number of nodes:
 *   @min-[6rem]/flow   the nodes sit side by side (one row, or two rows of n/2 when six or more are tight)
 *   @min-[10rem]/flow  one row
 * Below both it is a vertical list. `--bf-s` is the tile, `--bf-g` the gap between a tile and its connector.
 */
const LIST =
  "grid grid-cols-1 @min-[6rem]/flow:grid-cols-[repeat(var(--bf-half),minmax(0,1fr))] @min-[6rem]/flow:gap-y-6 @min-[10rem]/flow:grid-cols-[repeat(var(--bf-n),minmax(0,1fr))]";
const ITEM = "relative min-w-0 pb-5 last:pb-0 @min-[6rem]/flow:pb-0";
const BODY = "flex min-w-0 items-start gap-3 text-left @min-[6rem]/flow:flex-col @min-[6rem]/flow:gap-2";
/* A connector is a box with no thickness and a border on its top and left edge: across, the top border is the
   line; down, the left one is. Solid and dashed work the same way in both directions. */
const LINE =
  "pointer-events-none absolute border-l border-t left-[calc(var(--bf-s)/2_-_0.5px)] top-[calc(var(--bf-s)_+_var(--bf-g))] bottom-[var(--bf-g)] w-0 @min-[6rem]/flow:left-[calc(var(--bf-s)_+_var(--bf-g))] @min-[6rem]/flow:right-[var(--bf-g)] @min-[6rem]/flow:top-[calc(var(--bf-s)/2_-_0.5px)] @min-[6rem]/flow:bottom-auto @min-[6rem]/flow:h-0 @min-[6rem]/flow:w-auto";
/* Two rows: the last connector of the first row runs off to the right and fades out; the second row starts at the
   left edge again, the way a line of text wraps. */
const LINE_TRAILS =
  "@min-[6rem]/flow:[mask-image:linear-gradient(to_right,black_35%,transparent)] @min-[10rem]/flow:[mask-image:none]";
const BEAM_TRAILS =
  "@min-[6rem]/flow:[mask-image:linear-gradient(to_right,black_calc(100%_-_5rem),transparent)] @min-[10rem]/flow:[mask-image:none]";

const EDGE: Record<EdgeKind, string> = {
  plain: "border-solid border-line-2",
  done: "border-solid border-ink-4",
  ahead: "border-dashed border-line-2",
};

const SPOKEN: Record<NodeStatus, string> = {
  pending: "not started",
  active: "working now",
  waiting: "waiting",
  done: "done",
  blocked: "blocked",
  skipped: "skipped",
  failed: "failed",
  rejected: "rejected",
  cancelled: "cancelled",
};

/** Where a person stopped the work: finished, nobody's move, so it is drawn in neutral ink. */
function isStopped(status: NodeStatus | undefined): boolean {
  return status === "rejected" || status === "cancelled";
}

/** Who does a step, in words: "Accounting bot", "System", "Client", "Accountant", or "You" for the viewer. */
function actorName(actor: FlowActor, viewer?: Person): string {
  if (actor.kind === "bot") return BOTS[actor.bot]?.name ?? "Unknown Bot";
  if (actor.kind === "system") return "System";
  if (actor.kind === viewer) return "You";
  return actor.kind === "client" ? "Client" : "Accountant";
}

/**
 * The step marker: the step's number in a ring (dashed while it is still ahead), a check once it is done, tinted by
 * whose move it is on the current step. Bots are named in words beside it, so a numbered bot tile (01 to 07) never
 * reads as a step number.
 */
function StepMarker({ index, status, tone, size }: { index: number; status: NodeStatus | undefined; tone: Tone | null; size: "sm" | "md" }) {
  const s = SIZE[size];
  const look = tone
    ? TONE[tone].tile
    : status === "done"
      ? "border-line-2 bg-well text-ink-3"
      : status === "pending" || status === "skipped"
        ? "border-dashed border-line-2 bg-surface text-ink-3"
        : "border-line-2 bg-surface text-ink-2";
  return (
    <span
      aria-hidden="true"
      className={cn("grid size-[var(--bf-s)] shrink-0 place-items-center rounded-full border font-medium leading-none tabular-nums", s.digit, look)}
    >
      {status === "done" ? <Check className={s.check} strokeWidth={2.25} /> : index + 1}
    </span>
  );
}

/** Who a waiting step waits on. */
function waitsOn(node: FlowNode): Person {
  if (node.waitsOn) return node.waitsOn;
  if (node.actor.kind === "client" || node.actor.kind === "employee") return node.actor.kind;
  return node.klass === "C" ? "client" : "employee";
}

function toneOf(node: FlowNode, status: NodeStatus | undefined): Tone | null {
  if (status === "active") return "accent";
  if (status === "waiting") return waitsOn(node) === "client" ? "info" : "warn";
  if (status === "blocked" || status === "failed") return "danger";
  return null;
}

/** A stopped step in the reader's words: the client reads a rejection as "Declined". */
function stoppedWord(status: "rejected" | "cancelled", viewer?: Person): string {
  if (status === "cancelled") return "Cancelled";
  return viewer === "client" ? "Declined" : "Rejected";
}

/** What the current step says when it has no note of its own. */
function stateWords(node: FlowNode, status: NodeStatus | undefined, viewer?: Person): string | undefined {
  if (status === "active") return "Working now";
  if (status === "waiting") {
    const person = waitsOn(node);
    return person === viewer ? "Waiting on you" : person === "client" ? "Waiting on client" : "Waiting on accountant";
  }
  if (status === "blocked") return "Blocked";
  if (status === "failed") return "Failed";
  if (status === "rejected" || status === "cancelled") return stoppedWord(status, viewer);
  return undefined;
}

function FlowStep({
  node,
  index,
  count,
  status,
  current,
  size,
  showLabels,
  edge,
  edgeTone,
  trails,
  viewer,
  fromRef,
  toRef,
  onNodeClick,
}: {
  node: FlowNode;
  index: number;
  count: number;
  status: NodeStatus | undefined;
  current: boolean;
  size: "sm" | "md";
  showLabels: boolean;
  /** the connector to the next node; null on the last one */
  edge: EdgeKind | null;
  /** a still connector in the colour of the step it leads to (BotFlow animate={false}) */
  edgeTone: Tone | null;
  /** two-row layout: this connector runs off the end of the first row */
  trails: boolean;
  viewer?: Person;
  /** set on the node whose connector carries the beam: where that connector starts and ends */
  fromRef?: RefObject<HTMLSpanElement | null>;
  toRef?: RefObject<HTMLSpanElement | null>;
  onNodeClick?: (id: string) => void;
}) {
  const s = SIZE[size];
  const tone = toneOf(node, status);
  const quiet = status === "pending" || status === "skipped";
  const name = actorName(node.actor, viewer);
  // a bot that hands to a person names that person, except while the step is parked there (its note says so then)
  const handsTo = node.actor.kind === "bot" && node.waitsOn && status !== "waiting" && status !== "blocked" ? node.waitsOn : null;
  const actorLine = handsTo ? `${name}, then ${handsTo === viewer ? "you" : handsTo === "client" ? "client" : "accountant"}` : name;
  const note = node.note ?? stateWords(node, status, viewer) ?? (node.klass ? GUARDRAILS[node.klass]?.label : undefined);
  const waitedOn = waitsOn(node);
  const spokenState = status === "waiting" ? `waiting on ${waitedOn === viewer ? "you" : waitedOn === "client" ? "client" : "accountant"}` : status ? SPOKEN[status] : null;
  const spoken = `Step ${index + 1} of ${count}${spokenState ? `, ${spokenState}` : ""}`;
  const tip = [node.label, actorLine, note].filter(Boolean).join(" · ");

  const content = (
    <>
      <span className="relative grid size-[var(--bf-s)] shrink-0 place-items-center">
        <StepMarker index={index} status={status} tone={tone} size={size} />
      </span>
      {showLabels ? (
        <span className={cn("block min-w-0 flex-1 @min-[6rem]/flow:w-full @min-[6rem]/flow:flex-none @min-[6rem]/flow:pt-0", s.centre)}>
          <span className={cn("block", s.label, tone ? "font-semibold text-ink" : quiet ? "text-ink-3" : "font-medium text-ink")}>
            {node.label}
          </span>
          {/* a long name ("Learning & Optimization bot") wraps, and breaks inside a word rather than spill into the next step */}
          <span className={cn("mt-0.5 block break-words text-ink-3", s.meta)}>{actorLine}</span>
          {note || node.klass ? (
            <span className={cn("mt-1.5 flex items-start gap-1.5", s.meta)}>
              {node.klass ? <GuardrailBadge klass={node.klass} compact dimmed={quiet} /> : null}
              {note ? (
                <span className={cn("line-clamp-3 min-w-0", tone ? cn("font-medium", TONE[tone].text) : "text-ink-3")} title={note}>
                  {note}
                </span>
              ) : null}
            </span>
          ) : null}
          <span className="sr-only">{spoken}</span>
        </span>
      ) : (
        <span className="sr-only">
          {tip}. {spoken}
        </span>
      )}
    </>
  );

  return (
    <li
      aria-current={current ? "step" : undefined}
      data-status={status}
      className={cn(ITEM, showLabels ? "@min-[6rem]/flow:pr-4" : "@min-[6rem]/flow:pr-0")}
    >
      {edge ? (
        <span aria-hidden="true" className={cn(LINE, edgeTone ? cn("border-solid", TONE[edgeTone].line) : EDGE[edge], trails && LINE_TRAILS)}>
          {fromRef && toRef ? (
            <>
              {/* the two ends of this connector, on the centre of the 1px line, for the beam to measure */}
              <span ref={fromRef} className="absolute left-[-0.5px] top-[-0.5px] size-0" />
              <span ref={toRef} className="absolute bottom-[0.5px] right-[0.5px] size-0" />
            </>
          ) : null}
        </span>
      ) : null}
      {onNodeClick ? (
        <button
          type="button"
          onClick={() => onNodeClick(node.id)}
          title={showLabels ? undefined : tip}
          className={cn(BODY, "-m-1.5 w-[calc(100%_+_0.75rem)] rounded-[var(--r-ctl)] p-1.5 transition-colors hover:bg-hover")}
        >
          {content}
        </button>
      ) : (
        <div title={showLabels ? undefined : tip} className={BODY}>
          {content}
        </div>
      )}
    </li>
  );
}

/**
 * A workflow as a chain of steps. Each node is a step marker (its number, a check once done), the step, who does it
 * in words ("Accounting bot", "Client", "You"), and an optional guardrail class and note. Connectors already
 * travelled are solid, the ones ahead are dashed, and the connector into the current step carries the beam.
 */
export function BotFlow({
  nodes,
  activeId,
  orientation = "auto",
  size = "md",
  showLabels = true,
  animate = true,
  onNodeClick,
  className,
  label = "Workflow steps",
  viewer,
}: BotFlowProps) {
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<HTMLSpanElement>(null);
  const to = useRef<HTMLSpanElement>(null);

  const n = nodes.length;
  if (n === 0) return <p className={cn("text-xs leading-5 text-ink-3", className)}>No steps yet.</p>;

  const activeIndex =
    activeId === null
      ? -1
      : activeId !== undefined
        ? nodes.findIndex((node) => node.id === activeId)
        : nodes.findIndex(
            (node) => node.status === "active" || node.status === "waiting" || node.status === "blocked" || node.status === "failed" || isStopped(node.status),
          );
  // a node without a status takes one from its place relative to the current step
  const statuses: (NodeStatus | undefined)[] = nodes.map(
    (node, i) => node.status ?? (activeIndex < 0 ? undefined : i < activeIndex ? "done" : i === activeIndex ? "active" : "pending"),
  );

  const layout = orientation === "vertical" || n < 2 ? "column" : orientation === "horizontal" || !showLabels ? "row" : "auto";
  const wraps = layout === "auto" && n >= 6;
  const half = wraps ? Math.ceil(n / 2) : n;
  const min = (showLabels ? NODE_MIN : BARE_MIN)[size];
  // a forced row scrolls only below its own, smaller minimum per node
  const rowMin = (showLabels ? ROW_MIN : BARE_MIN)[size];
  // "auto": the probe is one node's share of the width, scaled so that a node with exactly `min` rem measures 10rem
  // (or 6rem when there is no two-row layout to pass through). A forced row is always wider than 10rem.
  const scale = (wraps ? 10 : 6) / min;
  const probe: CSSProperties | undefined =
    layout === "auto" ? { width: `${(100 * scale) / n}%` } : layout === "row" ? { minWidth: `max(10rem, ${n * rowMin}rem)` } : undefined;
  const vars = {
    "--bf-n": n,
    "--bf-half": half,
    "--bf-s": SIZE[size].slot,
    "--bf-g": showLabels ? "0.375rem" : "0.1875rem",
    width: layout === "auto" ? `${(100 * n) / scale}%` : undefined,
  } as CSSProperties;

  // the connector into the current step carries the beam while work is moving or parked there
  const activeStatus = activeIndex >= 0 ? statuses[activeIndex] : undefined;
  const beamTone: Tone | null =
    activeIndex < 1
      ? null
      : activeStatus === "active" || activeStatus === "pending"
        ? "accent"
        : activeStatus === "waiting"
          ? toneOf(nodes[activeIndex], "waiting")
          : null;
  const liveEdge = beamTone ? activeIndex - 1 : -1;
  const parked = activeStatus === "waiting";
  // the beam measures its two anchors once and again on resize: anything else that can move them remounts it
  const beamKey = `${liveEdge}|${size}|${layout}|${nodes.map((node, i) => `${node.id}~${statuses[i] ?? ""}~${node.label}~${node.note ?? ""}~${node.klass ?? ""}`).join("|")}`;

  const edgeOf = (i: number): EdgeKind => {
    const target = statuses[i + 1];
    return target === undefined ? "plain" : target === "pending" || target === "skipped" ? "ahead" : "done";
  };

  return (
    <div className={cn("min-w-0", layout === "row" && "overflow-x-auto", className)}>
      <div className={layout === "column" ? undefined : "@container/flow"} style={probe}>
        <div ref={box} className="relative" style={vars}>
          <ol
            aria-label={label}
            className={LIST}
            style={showLabels || layout === "column" ? undefined : { gridTemplateColumns: `repeat(${n - 1}, minmax(0, 1fr)) auto` }}
          >
            {nodes.map((node, i) => (
              <FlowStep
                key={node.id}
                node={node}
                index={i}
                count={n}
                status={statuses[i]}
                current={i === activeIndex}
                size={size}
                showLabels={showLabels}
                edge={i < n - 1 ? edgeOf(i) : null}
                edgeTone={i === liveEdge && !animate ? beamTone : null}
                trails={wraps && i === half - 1}
                viewer={viewer}
                fromRef={i === liveEdge && animate ? from : undefined}
                toRef={i === liveEdge && animate ? to : undefined}
                onNodeClick={onNodeClick}
              />
            ))}
          </ol>
          {beamTone && animate ? (
            <AnimatedBeam
              key={beamKey}
              containerRef={box}
              fromRef={from}
              toRef={to}
              pathOpacity={0}
              pathWidth={2}
              gradientStartColor={TONE[beamTone].color}
              gradientStopColor={TONE[beamTone].color}
              duration={parked ? 4 : 3.2}
              repeatDelay={parked ? 3 : 0.4}
              className={wraps && liveEdge === half - 1 ? BEAM_TRAILS : undefined}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────── flowFromWorkflow ─────────────────────────────
const STEP_STATUS: Record<WorkflowStep["status"], NodeStatus> = {
  pending: "pending",
  running: "active",
  waiting: "waiting",
  done: "done",
  skipped: "skipped",
  failed: "failed",
  blocked: "blocked",
  rejected: "rejected",
  cancelled: "cancelled",
};

function stepActor(actor: string): FlowActor {
  if (isBotId(actor)) return { kind: "bot", bot: actor };
  return actor === "client" || actor === "employee" ? { kind: actor } : { kind: "system" };
}

/** What a step says under its actor: its state in words while it is the current one, what happened once it is done. */
function stepNote(step: WorkflowStep, viewer?: Person): string | undefined {
  switch (step.status) {
    case "running":
      return "Working now";
    case "waiting":
      if (step.waiting_on === "client") return viewer === "client" ? "Waiting on you" : "Waiting on client";
      if (step.waiting_on === "employee") return viewer === "employee" ? "Waiting on you" : "Waiting on accountant";
      return "Waiting";
    case "blocked":
      return "Blocked";
    case "failed":
      return "Failed";
    // where a person stopped the work: the outcome in their words ("Rejected by Jordan Reyes: …"), neutral
    case "rejected":
    case "cancelled":
      return typeof step.summary === "string" && step.summary.trim() ? readableText(step.summary) : stoppedWord(step.status, viewer);
    // the step's own summary is API prose: its ISO dates read like every other date
    case "skipped":
      return typeof step.summary === "string" ? readableText(step.summary) : "Skipped";
    default:
      return typeof step.summary === "string" ? readableText(step.summary) : undefined;
  }
}

/**
 * Real workflow steps as BotFlow nodes, read the way WorkflowStepper reads them: running = active, and the current
 * step is the first running / waiting / blocked / failed one, or the one where a person rejected or cancelled the
 * workflow, else the first pending one, else none (everything is finished). `viewer` says "Waiting on you" for the
 * reader's own steps.
 */
export function flowFromWorkflow(
  workflow: Pick<Workflow, "steps">,
  options: { viewer?: Person } = {},
): { nodes: FlowNode[]; activeId: string | null } {
  const steps = workflow.steps ?? [];
  const seen = new Set<string>();
  const nodes = steps.map((step, i): FlowNode => {
    let id = step.key || `step-${i + 1}`;
    if (seen.has(id)) id = `${id}-${i + 1}`;
    seen.add(id);
    return {
      id,
      label: step.label,
      actor: stepActor(step.actor),
      status: STEP_STATUS[step.status] ?? "pending",
      note: stepNote(step, options.viewer),
      waitsOn: step.waiting_on,
    };
  });
  let current = steps.findIndex(
    (s) =>
      s.status === "running" ||
      s.status === "waiting" ||
      s.status === "blocked" ||
      s.status === "failed" ||
      s.status === "rejected" ||
      s.status === "cancelled",
  );
  if (current < 0) current = steps.findIndex((s) => s.status === "pending");
  return { nodes, activeId: current >= 0 ? nodes[current].id : null };
}

// ───────────────────────────── WORKFLOW_BLUEPRINTS ─────────────────────────────
const bot = (id: BotId): FlowActor => ({ kind: "bot", bot: id });

/**
 * The two workflows as static definitions (docs/ARCHITECTURE.md section 3). Ids are the backend step keys. No node
 * has a status: render them as a map, or pass `activeId` to walk through them.
 */
export const WORKFLOW_BLUEPRINTS: { ap_invoice: FlowNode[]; month_end_close: FlowNode[] } = {
  ap_invoice: [
    { id: "upload", label: "Upload", actor: { kind: "client" }, note: "The bill goes into the vault" },
    { id: "extract", label: "Extract", actor: bot("document_intelligence"), note: "Fields, each with its source" },
    { id: "classify", label: "Classify", actor: bot("accounting"), note: "An entry under an approved rule" },
    { id: "review", label: "Review", actor: bot("controller"), waitsOn: "employee", klass: "B" },
    { id: "authorize", label: "Authorize", actor: bot("cash_operations"), waitsOn: "client", klass: "C" },
    { id: "execute", label: "Execute", actor: { kind: "system" }, note: "Checks the approval, then posts" },
    { id: "sync", label: "Sync", actor: bot("client_relations"), note: "The client hears in plain English" },
    { id: "learn", label: "Learn", actor: bot("learning"), waitsOn: "employee", klass: "B", note: "The decision becomes a rule" },
  ],
  month_end_close: [
    { id: "kickoff", label: "Kick-off", actor: bot("chief_of_staff"), note: "Plans and delegates" },
    { id: "reconcile", label: "Reconcile", actor: bot("accounting"), note: "Bank feed against the ledger" },
    { id: "explain", label: "Client input", actor: { kind: "client" }, klass: "C", note: "Explains what nobody recognises" },
    { id: "adjust", label: "Adjust", actor: bot("accounting"), note: "Proposes the scheduled entries" },
    { id: "review", label: "Review", actor: bot("controller"), note: "Close checks and variances" },
    { id: "signoff", label: "Sign-off", actor: { kind: "employee" }, klass: "B", note: "Approves or returns the package" },
    { id: "publish", label: "Publish", actor: bot("controller"), note: "Locks the period, sends the package" },
    { id: "learn", label: "Learn", actor: bot("learning"), waitsOn: "employee", klass: "B", note: "The explanation becomes a rule" },
  ],
};

// ───────────────────────────── FleetFlow ─────────────────────────────
export type FleetBotState = "idle" | "working" | "waiting" | "paused" | "blocked";

export interface FleetBot {
  id: BotId;
  state: FleetBotState;
  /** what it is doing, or what it waits for: one line (clamped to two, the full text in its tooltip) */
  detail?: string;
  /** who a waiting bot waits on: the firm's employee (default) or the client */
  waitsOn?: Person;
  /** the bot's role as the API has it (`bot.role`); left out, the built-in role. Shown when there is no detail */
  role?: string;
  /** the bot's name as the API has it (`bot.name`); left out, the built-in name */
  name?: string;
}

export interface FleetFlowProps {
  bots: FleetBot[];
  /** work passing from one bot to another right now: a beam runs between the two tiles */
  handoff?: { from: BotId; to: BotId } | null;
  /** makes every tile a button */
  onBotClick?: (id: BotId) => void;
  className?: string;
  /**
   * Who is reading. "employee" (the default: the AI Workforce page) reads work parked at the firm as "Waiting on
   * you"; null is a reader outside the firm ("Waiting on accountant").
   */
  viewer?: Person | null;
}

const HUB: BotId = "chief_of_staff";
/** The working line in the order of the bots' numbers (02 to 06), with Learning (07) at the end. */
const LINE_BOTS: BotId[] = ["client_relations", "document_intelligence", "accounting", "cash_operations", "controller", "learning"];
const FLEET: BotId[] = [HUB, ...LINE_BOTS];
/** Wide layout: the six columns of the working line. */
const WIDE_COLUMN = [
  "@min-[56rem]/fleet:col-start-1",
  "@min-[56rem]/fleet:col-start-2",
  "@min-[56rem]/fleet:col-start-3",
  "@min-[56rem]/fleet:col-start-4",
  "@min-[56rem]/fleet:col-start-5",
  "@min-[56rem]/fleet:col-start-6",
];
/** Wide layout: where each fan line leaves the Chief of Staff, spread along its bottom edge. */
const PORT_LEFT = ["8.333%", "25%", "41.667%", "58.333%", "75%", "91.667%"];

const FLEET_STATE: Record<FleetBotState, { word: string; marker: string; text: string }> = {
  idle: { word: "Idle", marker: "bg-ink-4", text: "text-ink-3" },
  working: { word: "Working", marker: "bg-accent animate-pulse-dot", text: "text-accent-fg" },
  waiting: { word: "Waiting", marker: "bg-warn", text: "text-warn-fg" },
  paused: { word: "Paused", marker: "bg-ink-4", text: "text-ink-3" },
  blocked: { word: "Blocked", marker: "bg-danger", text: "text-danger-fg" },
};

/** The state drawn on the number tile itself (DESIGN_SYSTEM section 6): a light while working, a corner marker. */
function tileState(state: FleetBotState, toClient: boolean): BotState | undefined {
  if (state === "idle") return undefined;
  if (state === "waiting") return toClient ? "waiting-client" : "waiting";
  return state;
}

/*
 * One tile. Stacked (narrow): number tile | name over detail | state, one row of a list. Wide: the number tile, then
 * the name (up to two lines), the state and the detail under it, so every tile's name starts on the same line
 * whatever its state says. Names and states wrap; the detail is clamped to two lines.
 * The tile's surface paints under the handoff beam and its number tile above it (z-10), so a beam that runs down the
 * stacked rail stays visible across the tiles it passes.
 */
const FACE =
  "grid h-full w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-[inherit] border border-line bg-surface px-3 py-2.5 text-left [grid-template-areas:'tile_name_state'_'tile_detail_state'] " +
  "@min-[56rem]/fleet:grid-cols-[minmax(0,1fr)] @min-[56rem]/fleet:content-start @min-[56rem]/fleet:items-start @min-[56rem]/fleet:gap-y-0 @min-[56rem]/fleet:p-3 @min-[56rem]/fleet:[grid-template-areas:'tile'_'name'_'state'_'detail']";

function FleetTile({
  id,
  entry,
  viewer,
  anchor,
  wideAnchor,
  under,
  ports,
  place,
  onBotClick,
}: {
  id: BotId;
  entry: FleetBot | undefined;
  viewer: Person | null;
  /** callback ref for the point where beams meet this tile: its number tile when stacked, `wideAnchor` when wide */
  anchor: (element: HTMLSpanElement | null) => void;
  /** where that point sits in the wide layout: the middle of the top edge (the working line) or of the bottom edge */
  wideAnchor: "top" | "bottom";
  /** callback ref for the bottom edge of the tile, for the line that feeds back under the working line */
  under?: (element: HTMLSpanElement | null) => void;
  /** the Chief of Staff only: callback refs for the six points its fan lines leave from in the wide layout */
  ports?: ((element: HTMLSpanElement | null) => void)[];
  /** grid placement in the wide layout */
  place: string;
  onBotClick?: (id: BotId) => void;
}) {
  const meta = BOTS[id];
  const state = entry?.state ?? "idle";
  const look = FLEET_STATE[state] ?? FLEET_STATE.idle;
  const toClient = state === "waiting" && entry?.waitsOn === "client";
  const waitedOn: Person = toClient ? "client" : "employee";
  const word = state === "waiting" ? (waitedOn === viewer ? "Waiting on you" : toClient ? "Waiting on client" : "Waiting on accountant") : look.word;
  const paused = state === "paused";
  const name = entry?.name ? actorLabel(entry.name) : meta.name;
  const detail = entry?.detail || entry?.role || meta.role;

  const content = (
    <>
      {/* the name and the state follow in text, so the number tile is not read out; no tooltip of its own either */}
      <span aria-hidden="true" className="pointer-events-none relative z-10 flex self-center [grid-area:tile] @min-[56rem]/fleet:self-start">
        <BotAvatar bot={id} size="md" state={tileState(state, toClient)} />
      </span>
      <span
        className={cn(
          "line-clamp-2 min-w-0 text-[0.8125rem] font-medium leading-[1.125rem] [grid-area:name] @min-[56rem]/fleet:mt-2.5",
          paused ? "text-ink-3" : "text-ink",
        )}
      >
        {name}
      </span>
      <span
        className={cn(
          "flex max-w-[9rem] items-start gap-1.5 self-center justify-self-end text-right text-xs font-medium leading-4 [grid-area:state]",
          "@min-[56rem]/fleet:mt-1 @min-[56rem]/fleet:max-w-none @min-[56rem]/fleet:self-start @min-[56rem]/fleet:justify-self-start @min-[56rem]/fleet:text-left",
          toClient ? "text-info-fg" : look.text,
        )}
      >
        <span aria-hidden="true" className={cn("mt-[5px] size-1.5 shrink-0 rounded-[2px]", toClient ? "bg-info" : look.marker)} />
        <span className="min-w-0">{word}</span>
      </span>
      <span className="line-clamp-2 min-w-0 text-xs leading-4 text-ink-3 [grid-area:detail] @min-[56rem]/fleet:mt-1" title={detail}>
        {detail}
      </span>
    </>
  );

  return (
    <div role="listitem" data-state={state} className={cn("relative min-w-0 rounded-[var(--r-card)]", place)}>
      {onBotClick ? (
        <button type="button" onClick={() => onBotClick(id)} className={cn(FACE, "transition-colors hover:border-line-2 hover:bg-surface-hover")}>
          {content}
        </button>
      ) : (
        <div className={FACE}>{content}</div>
      )}
      <span
        ref={anchor}
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-[calc(0.75rem_+_0.875rem)] top-1/2 size-0 @min-[56rem]/fleet:left-1/2",
          wideAnchor === "top" ? "@min-[56rem]/fleet:top-0" : "@min-[56rem]/fleet:top-full",
        )}
      />
      {ports?.map((port, i) => (
        <span key={i} ref={port} aria-hidden="true" className="pointer-events-none absolute top-full size-0" style={{ left: PORT_LEFT[i] }} />
      ))}
      {under ? <span ref={under} aria-hidden="true" className="pointer-events-none absolute bottom-0 left-1/2 size-0" /> : null}
    </div>
  );
}

/** The handoff beam sits over the tiles' surfaces and under their number tiles. */
const HANDOFF_LAYER = "z-[5]";
const WIDE_ONLY = "hidden @min-[56rem]/fleet:block";
const STACKED_ONLY = "@min-[56rem]/fleet:hidden";

/**
 * The seven bots as one picture. Wide: the Chief of Staff above with a faint line to each bot, the working line
 * below it in number order, Learning at the end with a line feeding back. Narrow: the same seven as a list on one
 * rail. Each tile shows its state on the number tile (a light while working, a corner marker while waiting or
 * blocked) and in words. A handoff is a beam between the two tiles: along the fan line when the Chief of Staff is one
 * end, an arc over the working line between two bots on it, and down the rail when stacked.
 */
export function FleetFlow({ bots, handoff, onBotClick, className, viewer = "employee" }: FleetFlowProps) {
  // the beams' ends are elements in state (callback refs): see Beam
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [hub, setHub] = useState<HTMLSpanElement | null>(null);
  const [e1, set1] = useState<HTMLSpanElement | null>(null);
  const [e2, set2] = useState<HTMLSpanElement | null>(null);
  const [e3, set3] = useState<HTMLSpanElement | null>(null);
  const [e4, set4] = useState<HTMLSpanElement | null>(null);
  const [e5, set5] = useState<HTMLSpanElement | null>(null);
  const [e6, set6] = useState<HTMLSpanElement | null>(null);
  const [p1, setP1] = useState<HTMLSpanElement | null>(null);
  const [p2, setP2] = useState<HTMLSpanElement | null>(null);
  const [p3, setP3] = useState<HTMLSpanElement | null>(null);
  const [p4, setP4] = useState<HTMLSpanElement | null>(null);
  const [p5, setP5] = useState<HTMLSpanElement | null>(null);
  const [p6, setP6] = useState<HTMLSpanElement | null>(null);
  const [underFirst, setUnderFirst] = useState<HTMLSpanElement | null>(null);
  const [underLast, setUnderLast] = useState<HTMLSpanElement | null>(null);
  const line = [e1, e2, e3, e4, e5, e6];
  const setLine = [set1, set2, set3, set4, set5, set6];
  const ports = [p1, p2, p3, p4, p5, p6];
  const setPorts = [setP1, setP2, setP3, setP4, setP5, setP6];

  const byId = new Map(bots.map((entry) => [entry.id, entry]));
  const reader = viewer ?? null;

  // the handoff: which tiles it joins, and how the beam runs between them in each layout
  const pair = handoff && handoff.from !== handoff.to && FLEET.includes(handoff.from) && FLEET.includes(handoff.to) ? handoff : null;
  const viaHub = !!pair && (pair.from === HUB || pair.to === HUB);
  // a handoff that touches the Chief of Staff runs along its fan line, in whichever direction the work goes
  const spoke = pair && viaHub ? LINE_BOTS.indexOf(pair.from === HUB ? pair.to : pair.from) : -1;
  const lineFrom = pair && !viaHub ? LINE_BOTS.indexOf(pair.from) : -1;
  const lineTo = pair && !viaHub ? LINE_BOTS.indexOf(pair.to) : -1;
  // the beam measures its two ends once and again on resize: a tile that changes height remounts it
  const beamKey = pair
    ? `${pair.from}>${pair.to}|${FLEET.map((id) => `${byId.get(id)?.state ?? ""}~${byId.get(id)?.detail ?? ""}~${byId.get(id)?.name ?? ""}`).join("|")}`
    : "";
  const beam = {
    pathOpacity: 0,
    pathWidth: 2,
    duration: 2.6,
    repeatDelay: 0.9,
    ...ON_GRID,
  } as const;

  return (
    <div className={cn("@container/fleet min-w-0", className)}>
      <div ref={setBox} className="relative @min-[56rem]/fleet:pb-9">
        <div role="list" aria-label="The seven bots" className="relative grid grid-cols-1 gap-2 @min-[56rem]/fleet:grid-cols-6 @min-[56rem]/fleet:gap-x-3 @min-[56rem]/fleet:gap-y-11">
          {/* the working line: one rail behind the tiles (down the number tiles when stacked, across the row when wide) */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-[calc(0.75rem_+_0.875rem_-_0.5px)] top-6 w-0 border-l border-line-2 @min-[56rem]/fleet:static @min-[56rem]/fleet:col-start-1 @min-[56rem]/fleet:col-end-6 @min-[56rem]/fleet:row-start-2 @min-[56rem]/fleet:mx-8 @min-[56rem]/fleet:h-0 @min-[56rem]/fleet:w-auto @min-[56rem]/fleet:self-center @min-[56rem]/fleet:border-l-0 @min-[56rem]/fleet:border-t"
          />
          {/* Learning sits at the end of the line, set apart by a dashed link */}
          <span
            aria-hidden="true"
            className="pointer-events-none hidden h-0 self-center border-t border-dashed border-line-2 @min-[56rem]/fleet:col-start-5 @min-[56rem]/fleet:col-end-7 @min-[56rem]/fleet:row-start-2 @min-[56rem]/fleet:mx-8 @min-[56rem]/fleet:block"
          />
          <FleetTile
            id={HUB}
            entry={byId.get(HUB)}
            viewer={reader}
            anchor={setHub}
            wideAnchor="bottom"
            ports={setPorts}
            place="@min-[56rem]/fleet:col-start-3 @min-[56rem]/fleet:col-span-2 @min-[56rem]/fleet:row-start-1 @min-[56rem]/fleet:w-[calc(50%_-_0.375rem)] @min-[56rem]/fleet:justify-self-center"
            onBotClick={onBotClick}
          />
          {LINE_BOTS.map((id, i) => (
            <FleetTile
              key={id}
              id={id}
              entry={byId.get(id)}
              viewer={reader}
              anchor={setLine[i]}
              wideAnchor="top"
              under={i === 0 ? setUnderFirst : i === LINE_BOTS.length - 1 ? setUnderLast : undefined}
              place={cn("@min-[56rem]/fleet:row-start-2", WIDE_COLUMN[i])}
              onBotClick={onBotClick}
            />
          ))}
        </div>

        {/* wide only: a faint line from the orchestrator's bottom edge to the top of every bot, and Learning's line back to the start */}
        {line.map((element, i) => (
          <Beam
            key={LINE_BOTS[i]}
            box={box}
            from={ports[i]}
            to={element}
            straight
            pathColor="var(--line-2)"
            pathWidth={1}
            className={WIDE_ONLY}
            {...STILL}
            {...ON_GRID}
          />
        ))}
        <Beam
          box={box}
          from={underLast}
          to={underFirst}
          curvature={-52}
          pathColor="var(--line-2)"
          pathWidth={1}
          className="hidden [&_path]:[stroke-dasharray:3_4] @min-[56rem]/fleet:block"
          {...STILL}
          {...ON_GRID}
        />
        <p aria-hidden="true" className="ui-label pointer-events-none absolute inset-x-0 bottom-0 hidden text-center @min-[56rem]/fleet:block">
          Published rules feed back into the line
        </p>

        {spoke >= 0 && pair ? (
          <>
            {/* wide: along the fan line, from the orchestrator's edge to the top of the bot */}
            <Beam
              key={`w${beamKey}`}
              box={box}
              from={ports[spoke]}
              to={line[spoke]}
              straight
              reverse={pair.to === HUB}
              className={cn(WIDE_ONLY, HANDOFF_LAYER)}
              {...beam}
            />
            {/* stacked: down the rail, number tile to number tile */}
            <Beam key={`s${beamKey}`} box={box} from={hub} to={line[spoke]} reverse={pair.to === HUB} className={cn(STACKED_ONLY, HANDOFF_LAYER)} {...beam} />
          </>
        ) : null}
        {lineFrom >= 0 && lineTo >= 0 ? (
          <>
            {/* wide: an arc over the working line, from the top of one tile to the top of the other */}
            <Beam key={`w${beamKey}`} box={box} from={line[lineFrom]} to={line[lineTo]} curvature={40} className={cn(WIDE_ONLY, HANDOFF_LAYER)} {...beam} />
            <Beam key={`s${beamKey}`} box={box} from={line[lineFrom]} to={line[lineTo]} className={cn(STACKED_ONLY, HANDOFF_LAYER)} {...beam} />
          </>
        ) : null}
      </div>
    </div>
  );
}
