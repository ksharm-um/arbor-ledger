"use client";

import { Cog, UserRound } from "lucide-react";
import { BorderBeam } from "@/components/vendor/magicui/border-beam";
import { BOTS, actorLabel, isBotId, type BotMeta } from "@/lib/bots";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ActorType = "bot" | "employee" | "client" | "system";
export type AvatarSize = "xs" | "sm" | "md" | "lg";
/**
 * What a bot is doing, shown on its tile. "waiting" waits on the firm's employee (warn marker), "waiting-client" on
 * the client (info marker).
 */
export type BotState = "idle" | "working" | "waiting" | "waiting-client" | "paused" | "blocked";

/** xs 16 · sm 20 · md 28 · lg 40. `mark` is the corner marker, `beam` the length of the working light. */
const SIZE: Record<AvatarSize, { box: string; radius: string; number: string; initials: string; icon: string; mark: string; bar: string; beam: number }> = {
  xs: {
    box: "size-4",
    radius: "rounded-[4px]",
    number: "text-[0.5625rem]",
    initials: "text-[0.4375rem]",
    icon: "size-2.5",
    mark: "-bottom-0.5 -right-0.5 size-[5px]",
    bar: "w-0.5",
    beam: 8,
  },
  sm: {
    box: "size-5",
    radius: "rounded-[5px]",
    number: "text-[0.625rem]",
    initials: "text-[0.5625rem]",
    icon: "size-3",
    mark: "-bottom-[3px] -right-[3px] size-1.5",
    bar: "w-0.5",
    beam: 10,
  },
  md: {
    box: "size-7",
    radius: "rounded-[6px]",
    number: "text-xs",
    initials: "text-[0.6875rem]",
    icon: "size-3.5",
    mark: "-bottom-[3px] -right-[3px] size-[7px]",
    bar: "w-0.5",
    beam: 14,
  },
  lg: {
    box: "size-10",
    radius: "rounded-[8px]",
    number: "text-[0.9375rem]",
    initials: "text-sm",
    icon: "size-[1.125rem]",
    mark: "-bottom-1 -right-1 size-[9px]",
    bar: "w-[3px]",
    beam: 22,
  },
};

const STATE_WORD: Record<BotState, string> = {
  idle: "Idle",
  working: "Working",
  waiting: "Waiting on a person",
  "waiting-client": "Waiting on the client",
  paused: "Paused",
  blocked: "Blocked",
};

/** The corner marker's fill: whose move it is (warn the firm, info the client, danger blocked). */
const MARK_FILL: Partial<Record<BotState, string>> = {
  waiting: "bg-warn",
  "waiting-client": "bg-info",
  blocked: "bg-danger",
};

/**
 * CSS colours for the rare accent that says who acted: the firm's employee, the client, the system.
 * They are `var(--token)` strings: use them as CSS values as they are.
 */
export const ACTOR_COLORS = { employee: "var(--warn)", client: "var(--info)", system: "var(--ink-3)", person: "var(--ink-2)" } as const;

/**
 * Resolves a bot from a bot id ("accounting") or a display name
 * ("Accounting", "Accounting bot", "Learning & Optimization bot"). Returns null for people.
 */
export function resolveBot(value: string | null | undefined): BotMeta | null {
  if (!value) return null;
  if (isBotId(value)) return BOTS[value];
  const norm = value
    .toLowerCase()
    .replace(/\bbot\b/g, "")
    .replace(/[^a-z& ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!norm) return null;
  for (const bot of Object.values(BOTS)) {
    if (bot.name.toLowerCase() === norm || bot.id.replace(/_/g, " ") === norm) return bot;
  }
  return null;
}

function isSystemName(actor: string | null | undefined): boolean {
  return !actor || actor === "system" || actor === "System" || actor === "Arbor Ledger";
}

/**
 * A CSS colour (a `var(--token)` string) for any actor: bots the signal colour, the firm's employee warn,
 * the client info, the system ink-3, any other person ink-2.
 */
export function actorColor(actor: string | null | undefined, actorType?: ActorType): string {
  const bot = resolveBot(actor);
  if (bot) return bot.color;
  if (actorType === "employee" || actor === "employee") return ACTOR_COLORS.employee;
  if (actorType === "client" || actor === "client") return ACTOR_COLORS.client;
  if (actorType === "system" || isSystemName(actor)) return ACTOR_COLORS.system;
  return ACTOR_COLORS.person;
}

/**
 * Corner marker on a tile: warn square = waiting on the firm's employee, info square = waiting on the client,
 * danger square = blocked, two bars = paused.
 */
function StateMark({ state, size }: { state?: BotState; size: AvatarSize }) {
  const s = SIZE[size];
  const cut = "shadow-[0_0_0_1.5px_var(--avatar-ring,var(--surface))]";
  const fill = state ? MARK_FILL[state] : undefined;
  if (fill) {
    return <span aria-hidden="true" className={cn("absolute rounded-[2px]", s.mark, cut, fill)} />;
  }
  if (state === "paused") {
    return (
      <span aria-hidden="true" className={cn("absolute flex justify-between", s.mark)}>
        <span className={cn("h-full rounded-[1px] bg-ink-3", s.bar, cut)} />
        <span className={cn("h-full rounded-[1px] bg-ink-3", s.bar, cut)} />
      </span>
    );
  }
  return null;
}

/**
 * Who did something. A bot is a numbered square tile ("01" to "07"); a person is initials in a circle, so the
 * two are never confused; "employee" / "client" are a person glyph and the system is a cog on a tile.
 * `state` shows what a bot is doing on the tile itself.
 */
export function BotAvatar({
  bot,
  size = "sm",
  actorType,
  state,
  className,
}: {
  bot: string;
  size?: AvatarSize;
  /** optional: says what a name is when it cannot be told from the string ("system" draws the cog) */
  actorType?: ActorType;
  /**
   * optional: working = a light on the border · waiting (on the firm, warn) / waiting-client (info) / blocked
   * (danger) = a corner marker · paused = dimmed with two bars
   */
  state?: BotState;
  className?: string;
}) {
  const s = SIZE[size] ?? SIZE.sm;
  const base = "relative inline-flex shrink-0 select-none items-center justify-center border align-middle leading-none";
  const tile = cn(base, "border-line bg-well text-ink-2", s.box, s.radius);
  const stateText = state ? STATE_WORD[state] : null;

  const meta = resolveBot(bot);
  if (meta) {
    return (
      <span
        className={cn(
          tile,
          "font-mono font-medium tabular-nums tracking-[-0.02em]",
          s.number,
          state === "working" && "text-accent-fg",
          state === "paused" && "text-ink-4",
          className,
        )}
        title={`${meta.name} bot · ${meta.role}${stateText ? ` · ${stateText}` : ""}`}
        data-state={state}
      >
        <span aria-hidden="true">{meta.number}</span>
        {/* full ink: a paused tile is drawn dim, its words are not */}
        <span className="sr-only text-ink">
          {meta.name} bot{stateText ? `, ${stateText.toLowerCase()}` : ""}
        </span>
        {state === "working" ? (
          // -inset-px puts the light on the tile's own border instead of inside it
          <span aria-hidden="true" className="pointer-events-none absolute -inset-px rounded-[inherit]">
            <BorderBeam size={s.beam} duration={4} />
          </span>
        ) : null}
        <StateMark state={state} size={size} />
      </span>
    );
  }

  const systemName = isSystemName(bot);
  const generic = systemName || bot === "employee" || bot === "client";
  const kind: ActorType | undefined = systemName
    ? "system"
    : bot === "employee" || bot === "client"
      ? (bot as ActorType)
      : actorType && actorType !== "bot"
        ? actorType
        : undefined;
  const label = actorLabel(bot);
  const title = `${label}${stateText ? ` · ${stateText}` : ""}`;
  const spoken = (
    <span className="sr-only text-ink">
      {label}
      {stateText ? `, ${stateText.toLowerCase()}` : ""}
    </span>
  );

  const dimmed = state === "paused" && "text-ink-4";

  // the system is a machine too: a tile with a cog, never a circle
  if (kind === "system") {
    return (
      <span className={cn(tile, "text-ink-3", dimmed, className)} title={title} data-state={state}>
        <Cog className={s.icon} strokeWidth={1.75} aria-hidden="true" />
        {spoken}
        <StateMark state={state} size={size} />
      </span>
    );
  }

  const circle = cn(base, "rounded-full border-line-2 bg-surface", s.box);
  if (generic) {
    return (
      <span className={cn(circle, "text-ink-3", dimmed, className)} title={title} data-state={state}>
        <UserRound className={s.icon} strokeWidth={1.75} aria-hidden="true" />
        {spoken}
        <StateMark state={state} size={size} />
      </span>
    );
  }
  return (
    <span className={cn(circle, "font-medium tracking-[0.01em] text-ink-2", s.initials, dimmed, className)} title={title} data-state={state}>
      <span aria-hidden="true">{initials(bot)}</span>
      {spoken}
      <StateMark state={state} size={size} />
    </span>
  );
}

/** Text size and gap that go with each avatar size. */
const CHIP: Record<AvatarSize, string> = {
  xs: "gap-1.5 text-xs",
  sm: "gap-1.5 text-xs",
  md: "gap-2 text-[0.8125rem]",
  lg: "gap-2.5 text-sm",
};
const CHIP_BASE = "relative inline-flex min-w-0 max-w-full items-center align-middle font-medium text-ink-2";

/** Bot tile + name (+ role). Falls back to the actor label for non-bots. */
export function BotChip({
  bot,
  size = "xs",
  showRole = false,
  state,
  className,
}: {
  bot: string;
  size?: AvatarSize;
  /** optional: appends the bot's role, e.g. "Categorize & reconcile" */
  showRole?: boolean;
  /** optional: passed to the tile, see `BotAvatar` */
  state?: BotState;
  className?: string;
}) {
  const meta = resolveBot(bot);
  return (
    <span className={cn(CHIP_BASE, CHIP[size] ?? CHIP.xs, className)}>
      {/* the name follows in text, so the tile is not read out twice */}
      <span aria-hidden="true" className="inline-flex shrink-0">
        <BotAvatar bot={bot} size={size} state={state} />
      </span>
      <span className="truncate">{meta ? meta.name : actorLabel(bot)}</span>
      {state ? <span className="sr-only">, {STATE_WORD[state].toLowerCase()}</span> : null}
      {showRole && meta ? <span className="hidden truncate font-normal text-ink-3 sm:inline">· {meta.role}</span> : null}
    </span>
  );
}

/** Tile or initials + label for any actor: a bot, a named person, "employee", "client" or "system". */
export function ActorChip({
  actor,
  actorType,
  label,
  size = "xs",
  state,
  className,
}: {
  actor: string;
  actorType?: ActorType;
  label?: string;
  size?: AvatarSize;
  /** optional: passed to the tile, see `BotAvatar` */
  state?: BotState;
  className?: string;
}) {
  const meta = resolveBot(actor);
  const text = label || (meta ? `${meta.name} bot` : actorLabel(actor));
  return (
    <span className={cn(CHIP_BASE, CHIP[size] ?? CHIP.xs, className)}>
      <span aria-hidden="true" className="inline-flex shrink-0">
        <BotAvatar bot={actor} size={size} actorType={meta ? "bot" : actorType} state={state} />
      </span>
      <span className="truncate">{text}</span>
      {state ? <span className="sr-only">, {STATE_WORD[state].toLowerCase()}</span> : null}
    </span>
  );
}
