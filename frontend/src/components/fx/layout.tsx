"use client";

/**
 * Page structure and quiet details: what every page is laid out with.
 *
 * None of these wrappers creates a stacking context, clips its content or sets containment while at rest (the two
 * exceptions are noted on KeyValueStrip), so a menu or popover opened inside one can always reach over what follows.
 * `className` is merged with tailwind-merge: a utility you pass replaces the default for the same property.
 */
import Link from "next/link";
import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import type { MeterTone } from "./meters";

const TONE_FILL: Record<MeterTone, string> = {
  accent: "bg-accent",
  ok: "bg-ok",
  warn: "bg-warn",
  info: "bg-info",
  danger: "bg-danger",
  muted: "bg-ink-4",
};

const TEXTURE: Record<"dots" | "grid" | "ledger" | "hatch", string> = {
  dots: "tx-dots",
  grid: "tx-grid",
  ledger: "tx-ledger",
  hatch: "tx-hatch",
};

const FADE: Record<"b" | "t" | "r" | "x" | "y" | "radial" | "none", string | null> = {
  b: "mask-fade-b",
  t: "mask-fade-t",
  r: "mask-fade-r",
  x: "mask-fade-x",
  y: "mask-fade-y",
  radial: "mask-radial",
  none: null,
};

const isEmpty = (node: ReactNode) => node === null || node === undefined || node === false || node === "";

// ───────────────────────────── Masthead ─────────────────────────────
/**
 * The top of a top-level page when the header carries more than a title: a small label, the page title, a subtitle
 * and actions on the right, then `children` below the title row (a hero figure, a stat strip).
 * The actions drop under the title by themselves when the two no longer fit on one line.
 * Like Section it has no outer margin: the page stack sets the distance to what follows.
 */
export function Masthead({
  eyebrow,
  title,
  subtitle,
  actions,
  texture = "none",
  children,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** a very faint decorative layer behind the header. Default "none". */
  texture?: "dots" | "grid" | "none";
  /** rendered under the title row */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("relative", className)}>
      {texture !== "none" ? (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 right-0 w-[min(100%,44rem)] [mask-image:radial-gradient(ellipse_at_78%_20%,black,transparent_68%)]",
            TEXTURE[texture],
          )}
        />
      ) : null}
      <div className="relative">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0 flex-[1_1_18rem]">
            {/* plain words: a coloured square here would read as a live status (DESIGN_SYSTEM section 2) */}
            {isEmpty(eyebrow) ? null : <div className="ui-label mb-2.5">{eyebrow}</div>}
            <h1 className="ui-title text-[calc(1.375rem*var(--title-scale))] sm:text-[calc(1.75rem*var(--title-scale))]">{title}</h1>
            {isEmpty(subtitle) ? null : <div className="mt-2 max-w-2xl text-sm leading-6 text-ink-3">{subtitle}</div>}
          </div>
          {isEmpty(actions) ? null : <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {isEmpty(children) ? null : <div className="mt-6 sm:mt-8">{children}</div>}
      </div>
    </header>
  );
}

// ───────────────────────────── Section ─────────────────────────────
const HEADING = { 2: "h2", 3: "h3", 4: "h4" } as const;

/**
 * The default page container: a small title with an optional count and description, an action on the right, a
 * hairline, then the content. No surface and no padding box.
 * The description belongs to the title: when the action no longer fits beside the title it drops under both, so the
 * title and its description are never split.
 */
export function Section({
  label,
  title,
  description,
  action,
  count,
  level = 2,
  children,
  rule = true,
  id,
  className,
  contentClassName,
}: {
  /** an optional small label above the title */
  label?: string;
  title?: ReactNode;
  description?: ReactNode;
  /** right-aligned on the title row: usually one small ghost or secondary button */
  action?: ReactNode;
  /** shown after the title in mono; null / undefined hides it */
  count?: number | null;
  /**
   * the heading element for the title: 2 (default) on a page, 3 inside a drawer, a dialog or a detail pane whose own
   * title is already an h2, 4 one level further down. The look is the same at every level.
   */
  level?: 2 | 3 | 4;
  children: ReactNode;
  /** the hairline between the header and the content. Default true. */
  rule?: boolean;
  id?: string;
  className?: string;
  /** the content wrapper; `pt-0` when the content is a ruled list or table that should start on the hairline */
  contentClassName?: string;
}) {
  const headingId = useId();
  const hasTitle = !isEmpty(title);
  const hasCount = count !== null && count !== undefined;
  const hasDescription = !isEmpty(description);
  const hasHeader = Boolean(label) || hasTitle || hasCount || !isEmpty(action) || hasDescription;
  const Heading = HEADING[level] ?? HEADING[2];

  return (
    <section
      id={id}
      aria-labelledby={hasTitle ? headingId : undefined}
      aria-label={!hasTitle && label ? label : undefined}
      className={cn("min-w-0 scroll-mt-6", className)}
    >
      {hasHeader ? (
        <div className={cn(rule && "border-b border-line pb-2.5")}>
          {label ? <p className="ui-label mb-0.5">{label}</p> : null}
          {/* The title (with its description) and the action share a row while the title line and the action fit side
              by side; otherwise the action drops under the description. */}
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
            <div className="min-w-0 flex-auto">
              {/* 32px tall with or without a small button beside it, so every section header on a page sits the same */}
              <div className="flex min-h-8 items-center">
                <div className="flex min-w-0 items-baseline gap-2">
                  {hasTitle ? (
                    <Heading id={headingId} className="min-w-0 text-sm font-semibold leading-5 tracking-tight text-ink">
                      {title}
                    </Heading>
                  ) : null}
                  {hasCount ? <span className="text-[0.8125rem] leading-5 tabular-nums text-ink-3">{count.toLocaleString("en-US")}</span> : null}
                </div>
              </div>
              {/* w-0 + min-w-full: the description fills the title column but never widens it, so a long description
                  does not push the action off the title row */}
              {hasDescription ? (
                <div className="w-0 min-w-full">
                  <div className="mt-0.5 max-w-2xl text-[0.8125rem] leading-5 text-ink-3">{description}</div>
                </div>
              ) : null}
            </div>
            {isEmpty(action) ? null : <div className="flex min-h-8 max-w-full flex-wrap items-center gap-2">{action}</div>}
          </div>
        </div>
      ) : null}
      <div className={cn(hasHeader ? (rule ? "pt-4" : "pt-1") : null, contentClassName)}>{children}</div>
    </section>
  );
}

// ───────────────────────────── Panel ─────────────────────────────
/** The hairline of a toned panel: the quiet frame a `PaymentCard` uses for its status. */
const TONE_FRAME: Record<MeterTone, string> = {
  accent: "border-accent-line",
  ok: "border-ok-line",
  warn: "border-warn-line",
  info: "border-info-line",
  danger: "border-danger-line",
  muted: "border-line-2",
};

/**
 * A surface for an object you act on (a decision, a payment, a form). Wraps `ui-card`. `tone` draws its hairline in
 * the colour of whose move the object is (no side bar); say it in words, with a status marker, inside the panel too.
 */
export function Panel({
  children,
  className,
  padded = true,
  tone,
  ...rest
}: Omit<HTMLAttributes<HTMLDivElement>, "children" | "className"> & {
  children: ReactNode;
  className?: string;
  /** inner padding; false for edge-to-edge content such as a table. Default true. */
  padded?: boolean;
  /** whose move the object is: the frame takes that tone's hairline colour */
  tone?: MeterTone;
}) {
  return (
    <div
      {...rest}
      data-tone={tone}
      className={cn("ui-card relative", padded && "ui-card-pad", tone && (TONE_FRAME[tone] ?? TONE_FRAME.muted), className)}
    >
      {children}
    </div>
  );
}

// ───────────────────────────── EmptyLine ─────────────────────────────
/**
 * The one-line quiet empty state: a sentence, optionally an icon in front and one action after it.
 * The icon sits on the first line of the sentence, in the same 14px glyph column as rows led by a status `Marker`
 * (so the sentence starts where their text starts). The action follows the sentence while the whole sentence fits
 * beside it on one line, and otherwise drops under the sentence, aligned with its text.
 */
export function EmptyLine({
  children,
  icon,
  action,
  className,
}: {
  children: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const hasIcon = !isEmpty(icon);
  return (
    <div
      className={cn(
        "flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2 py-1 text-[0.8125rem] leading-5 text-ink-3",
        hasIcon && "pl-6",
        className,
      )}
    >
      {/* flex-auto: the sentence's own width decides whether the action still fits beside it */}
      <div className="relative min-w-0 flex-auto text-pretty">
        {hasIcon ? (
          <span
            aria-hidden="true"
            className="absolute -left-6 top-0 flex h-5 w-3.5 items-center justify-center text-ink-4 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:stroke-[1.75]"
          >
            {icon}
          </span>
        ) : null}
        {children}
      </div>
      {isEmpty(action) ? null : <div className="flex max-w-full flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

// ───────────────────────────── KeyValueStrip ─────────────────────────────
/** Columns per width of the strip itself, chosen so a row never ends in a single orphan where that can be avoided. */
const STRIP_COLUMNS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-2 @md:grid-cols-3",
  4: "grid-cols-2 @2xl:grid-cols-4",
  5: "grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-5",
  6: "grid-cols-2 @xl:grid-cols-3 @5xl:grid-cols-6",
  7: "grid-cols-2 @2xl:grid-cols-4 @6xl:grid-cols-7",
  8: "grid-cols-2 @2xl:grid-cols-4 @7xl:grid-cols-8",
};
const STRIP_MANY = "grid-cols-2 @xl:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5 @7xl:grid-cols-6";

/**
 * A ruled horizontal strip of label / value pairs (who a client is, what a workflow is about). One row when there is
 * room; it folds into a ruled grid as its own width shrinks, so it also works next to the assistant panel.
 * It is a size container and clips sideways: keep popovers inside a value portaled.
 */
export function KeyValueStrip({ items, className }: { items: { label: string; value: ReactNode }[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <div className={cn("@container min-w-0", className)}>
      {/* The grid is one gutter wider than the strip, so the last divider of every row falls outside and is clipped.
          The clip box starts 12px to the left of the text so a focus ring in the first column stays whole. */}
      <div className="-ml-3 overflow-x-clip pl-3">
        {/* Each cell draws the rule under its row and overlaps the next row by that pixel; the list clips the last
            one so the strip's own bottom rule is not drawn twice. */}
        <dl className={cn("-mr-8 grid overflow-y-clip border-y border-line", STRIP_COLUMNS[items.length] ?? STRIP_MANY)}>
          {items.map((item, index) => {
            const empty = isEmpty(item.value);
            return (
              <div
                key={`${item.label}-${index}`}
                className="relative -mb-px min-w-0 border-b border-line py-3 pr-8 before:absolute before:inset-y-0 before:right-4 before:w-px before:bg-line"
              >
                <dt className="ui-label truncate" title={item.label}>
                  {item.label}
                </dt>
                <dd className={cn("mt-1 min-w-0 break-words text-sm leading-5", empty ? "text-ink-3" : "text-ink")}>
                  {empty ? "—" : item.value}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    </div>
  );
}

// ───────────────────────────── Texture ─────────────────────────────
/**
 * A decorative ground: dots, a grid, ledger rules or a hatch, optionally faded out by a mask. Fills its nearest
 * positioned ancestor. For the landing page and large empty areas; inside the portals use it rarely.
 */
export function Texture({
  kind,
  fade = "none",
  className,
}: {
  kind: "dots" | "grid" | "ledger" | "hatch";
  /** which way it fades out: bottom, top, right, both sides (x), top and bottom (y), or outward from the centre */
  fade?: "b" | "t" | "r" | "x" | "y" | "radial" | "none";
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 rounded-[inherit]", TEXTURE[kind] ?? TEXTURE.dots, FADE[fade], className)}
    />
  );
}

// ───────────────────────────── Reveal ─────────────────────────────
/** No entrance may keep content hidden for long, whatever it is passed. */
const MAX_DELAY_MS = 600;
/** Children after this one arrive together with it, so a long page never trickles in. */
const MAX_STAGGERED = 8;

interface RevealProps {
  children: ReactNode;
  /** milliseconds before it starts. Default 0. */
  delay?: number;
  className?: string;
}

/**
 * Entrance for a page section: a short fade and lift (the `animate-rise` utility at 320ms), played once when the
 * element mounts. A data refresh re-renders the content without replaying it, and nothing is left on the element
 * afterwards (no transform, no filter). With reduced motion there is no entrance at all.
 */
export function Reveal({ children, delay = 0, className }: RevealProps) {
  // The delay of a one-shot entrance is fixed at mount: a later change must not pull a visible section back out.
  const [startDelay] = useState(() => Math.min(MAX_DELAY_MS, Math.max(0, Number.isFinite(delay) ? delay : 0)));
  const style: CSSProperties = {
    animationDuration: "320ms",
    animationDelay: `${startDelay}ms`,
    animationFillMode: "backwards",
  };
  return (
    <div className={cn("motion-safe:animate-rise", className)} style={style}>
      {children}
    </div>
  );
}

/**
 * Staggers the entrance of its direct children, each in its own `Reveal`. A child that already is a `<Reveal>` is
 * used as it is (so it can carry layout classes such as a column span) and its own delay is added to its turn.
 */
export function RevealGroup({
  children,
  stagger = 50,
  className,
}: {
  children: ReactNode;
  /** milliseconds between one child and the next. Default 50. */
  stagger?: number;
  className?: string;
}) {
  const step = Math.min(200, Math.max(0, Number.isFinite(stagger) ? stagger : 0));
  return (
    <div className={className}>
      {Children.toArray(children).map((child, index) => {
        const turn = Math.min(index, MAX_STAGGERED) * step;
        if (isValidElement<RevealProps>(child) && child.type === Reveal) {
          return cloneElement(child, { delay: (child.props.delay ?? 0) + turn });
        }
        return (
          <Reveal key={isValidElement(child) && child.key !== null ? child.key : index} delay={turn}>
            {child}
          </Reveal>
        );
      })}
    </div>
  );
}

// ───────────────────────────── LiveDot ─────────────────────────────
/** The small "live" marker: a dot with a slow ping, and a label. Without a label it is announced as "Live". */
export function LiveDot({
  tone = "accent",
  label,
  pulse = true,
  className,
}: {
  tone?: MeterTone;
  label?: string;
  /** the ping around the dot. Default true. */
  pulse?: boolean;
  className?: string;
}) {
  const fill = TONE_FILL[tone] ?? TONE_FILL.accent;
  return (
    <span className={cn("inline-flex items-center gap-2 align-middle text-xs font-medium leading-4 text-ink-3", className)}>
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5 shrink-0">
        {pulse ? <span className={cn("absolute inset-0 animate-ping-slow rounded-full", fill)} /> : null}
        <span className={cn("relative h-1.5 w-1.5 rounded-full", fill)} />
      </span>
      {label ? <span>{label}</span> : <span className="sr-only">Live</span>}
    </span>
  );
}

// ───────────────────────────── RefText ─────────────────────────────
const REF = "whitespace-nowrap font-mono text-xs leading-4 tracking-[-0.01em] tabular-nums";
/**
 * The padding and the equal negative margin grow the hit area to 28px without moving anything around it; the focus
 * ring is pulled back in so it hugs the reference instead of running into the words on either side.
 */
const REF_ACTION =
  "-mx-1.5 -my-1.5 inline-block rounded-[7px] px-1.5 py-1.5 text-ink-2 underline decoration-line-2 underline-offset-[3px] -outline-offset-4 transition-colors hover:text-ink hover:decoration-ink-3";

function isExternal(href: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href) || href.startsWith("#");
}

/**
 * A mono id or reference in running text or a table cell: WF-2016, JE-00411. Plain text by default; a link with
 * `href`, a button with `onClick`. It is never a chip.
 */
export function RefText({
  children,
  href,
  onClick,
  title,
  className,
}: {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  title?: string;
  className?: string;
}) {
  if (href) {
    const props = { title, onClick: onClick ? () => onClick() : undefined, className: cn(REF, REF_ACTION, className) };
    return isExternal(href) ? (
      <a {...props} href={href}>
        {children}
      </a>
    ) : (
      <Link {...props} href={href}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" title={title} onClick={() => onClick()} className={cn(REF, REF_ACTION, "text-left", className)}>
        {children}
      </button>
    );
  }
  return (
    <span title={title} className={cn(REF, "text-ink-3", className)}>
      {children}
    </span>
  );
}

// ───────────────────────────── Rule ─────────────────────────────
/** A hairline. `fade` lets it fade out at both ends; `vertical` stands it up between items of a row. */
export function Rule({ className, fade = false, vertical = false }: { className?: string; fade?: boolean; vertical?: boolean }) {
  if (vertical) {
    return <span role="separator" aria-orientation="vertical" className={cn("w-px shrink-0 self-stretch bg-line", className)} />;
  }
  return <hr className={cn("w-full border-0", fade ? "rule-fade" : "h-px bg-line", className)} />;
}
