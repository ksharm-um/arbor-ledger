"use client";

/**
 * The two portals side by side: the client and employee portals in the homepage’s light palette. Each card: who it is for, a short description, a small composed preview, what you do there, the
 * demo persona with "Sign in as someone else", and the enter button. Signing in is the page's `onEnter`.
 */
import { useId, type ReactNode } from "react";
import { CircleAlert, UserRound } from "lucide-react";
import { BotAvatar, GuardrailBadge, Marker, Sparkline } from "@/components/domain";
import { Figure, GlowCard, WorkingBorder } from "@/components/fx";
import { Select } from "@/components/ui";
import { initials } from "@/lib/format";
import { ThemeScope } from "@/lib/theme";
import type { Portal } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PORTAL_COPY, type PortalCopy } from "./copy";
import { EnterButton } from "./enter-button";
import { LandingSection } from "./landing-section";
import { firstName, type Entering, type LoginError, type MetaState, type Persona } from "./model";

// ───────────────────────────── previews ─────────────────────────────
const CASH_TREND = [61200, 63800, 62900, 66400, 65100, 67187, 69950, 71420, 70310, 72960, 74783];

/** Both previews share one height while the cards sit side by side (`lg`), so the two cards line up row by row. */
const PREVIEW_BOX = "overflow-hidden rounded-[var(--r-ctl)] border border-line bg-well lg:h-[11.5rem]";

/** The client's home in miniature: cash in the bank, and a payment waiting for the owner's OK. */
function ClientPreview() {
  return (
    <div className={cn(PREVIEW_BOX, "flex flex-col")}>
      <div aria-hidden="true" className="flex flex-1 items-end justify-between gap-4 px-4 pb-3.5 pt-4">
        <div className="min-w-0">
          <p className="text-xs text-ink-3">Cash in the bank</p>
          <Figure value={74783.03} dimCents animate={false} className="ui-figure mt-2 block text-[1.75rem]" />
          {/* a movement, in ink with its sign, as on the client's Home: colour says whose move it is */}
          <p className="mt-2 text-xs text-ink-3">
            <span className="font-medium text-ink-2">+$7,596.13</span> over 30 days
          </p>
        </div>
        <Sparkline values={CASH_TREND} width={112} height={40} className="mb-1 shrink-0 text-accent" />
      </div>
      <div aria-hidden="true" className="flex items-center gap-3 border-t border-line bg-surface px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[0.8125rem] font-medium leading-5 text-ink">Authorize $4,024.00 to Mitten Coffee Importers</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-info-fg">
            <Marker tone="blue" />
            Needs your OK · due Dec 13
          </p>
        </div>
        <GuardrailBadge klass="C" compact />
      </div>
      <p className="sr-only">Preview: cash in the bank, and a payment waiting for the owner&apos;s OK.</p>
    </div>
  );
}

function Lane({ title, count, tone, children }: { title: string; count: number; tone: "amber" | "teal" | "blue"; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 pb-2 text-[0.6875rem] font-medium leading-4 text-ink-2">
        <Marker tone={tone} />
        <span className="truncate">{title}</span>
        <span className="font-mono text-ink-3">{count}</span>
      </p>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function MiniCard({ id, title, meta, className }: { id: string; title: string; meta: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-[6px] border border-line bg-surface px-2.5 py-1.5", className)}>
      <p className="font-mono text-[0.625rem] leading-4 text-ink-3">{id}</p>
      <p className="mt-0.5 truncate text-[0.6875rem] font-medium leading-4 text-ink">{title}</p>
      <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[0.625rem] leading-4 text-ink-3">{meta}</div>
    </div>
  );
}

const meta = (klass: "B" | "C", words: string) => (
  <>
    <GuardrailBadge klass={klass} compact />
    <span className="truncate">{words}</span>
  </>
);

/**
 * The controller's board in miniature: what needs a decision, what the bots are running, what waits on clients.
 * Three lanes side by side when the card has room; stacked, one card each, in a narrow card.
 */
function EmployeePreview() {
  return (
    <div className={cn(PREVIEW_BOX, "@container p-2.5")}>
      <div aria-hidden="true" className="grid grid-cols-1 gap-3 @[24rem]:grid-cols-3 @[24rem]:gap-2">
        <Lane title="Needs you" count={2} tone="amber">
          <MiniCard id="WF-2017" title="Review an entry" meta={meta("B", "Kerrytown")} />
          <MiniCard id="WF-2016" title="Approve a rule" meta={meta("B", "Huron Valley")} className="hidden @[24rem]:block" />
        </Lane>
        <Lane title="Running" count={1} tone="teal">
          <WorkingBorder active size={36} duration={5} className="rounded-[6px]">
            <MiniCard
              id="WF-2020"
              title="Reading INV-7730"
              meta={
                <>
                  <BotAvatar bot="document_intelligence" size="xs" />
                  <span className="truncate">Extracting fields</span>
                </>
              }
              className="border-accent-line"
            />
          </WorkingBorder>
        </Lane>
        <Lane title="Waiting" count={2} tone="blue">
          <MiniCard id="WF-2018" title="Authorize $4,024" meta={meta("C", "Kerrytown")} />
          <MiniCard id="WF-2021" title="Explain a charge" meta={meta("C", "Northside")} className="hidden @[24rem]:block" />
        </Lane>
      </div>
      <p className="sr-only">
        Preview: two decisions need the controller, one workflow is running with the Document Intelligence bot, two are
        waiting on clients.
      </p>
    </div>
  );
}

// ───────────────────────────── card ─────────────────────────────
function PersonaRow({ persona, copy, loading }: { persona: Persona; copy: PortalCopy; loading: boolean }) {
  const selected = persona.selected;
  if (!selected && loading) {
    return (
      <div role="status" aria-label="Loading the demo persona" className="flex items-center gap-3">
        <span className="size-10 shrink-0 animate-pulse rounded-full bg-hover" />
        <span className="min-w-0 flex-1 space-y-2">
          <span className="block h-3.5 w-32 max-w-full animate-pulse rounded bg-hover" />
          <span className="block h-3 w-48 max-w-full animate-pulse rounded bg-hover" />
        </span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line-2 bg-surface text-[0.8125rem] font-medium text-ink"
      >
        {selected ? selected.initials || initials(selected.name) : <UserRound className="size-4 text-ink-3" strokeWidth={1.75} />}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">{selected?.name ?? copy.placeholderName}</span>
        <span className="block truncate text-xs text-ink-3">{selected?.title ?? "Sign-in persona loads once the API is reachable"}</span>
      </span>
    </div>
  );
}

function PortalCard({
  copy,
  persona,
  status,
  busy,
  disabled,
  error,
  preview,
  onSelect,
  onEnter,
}: {
  copy: PortalCopy;
  persona: Persona;
  status: MetaState["status"];
  busy: boolean;
  disabled: boolean;
  error: string | null;
  preview: ReactNode;
  onSelect: (userId: string) => void;
  onEnter: (userId: string | undefined) => void;
}) {
  const selectId = useId();
  const selected = persona.selected;
  return (
    <section aria-label={copy.title} className="flex min-w-0">
      <GlowCard padded={false} className="flex flex-1 flex-col">
        <div className="px-5 pt-5 sm:px-6 sm:pt-6">
          <div className="flex items-baseline justify-between gap-3">
            <p className="ui-label">{copy.audience}</p>
            <span className="font-mono text-xs text-ink-3">/{copy.portal}</span>
          </div>
          <h3 className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink">{copy.title}</h3>
          <p className="mt-1.5 text-sm leading-6 text-ink-2">{copy.summary}</p>
        </div>

        <div className="mt-5 px-5 sm:px-6">{preview}</div>

        <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-3 px-5 sm:gap-x-6 sm:px-6">
          {copy.verbs.map((verb) => (
            <div key={verb.label} className="min-w-0">
              <dt className="text-[0.8125rem] font-medium text-ink">{verb.label}</dt>
              <dd className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">{verb.detail}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-auto pt-6">
          <div className="border-t border-line px-5 pb-5 pt-5 sm:px-6 sm:pb-6">
            <PersonaRow persona={persona} copy={copy} loading={status === "loading"} />
            {persona.users.length > 1 ? (
              <div className="mt-4 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <label htmlFor={selectId} className="shrink-0 text-xs text-ink-3">
                  Sign in as someone else
                </label>
                {/* Stacked on phones it is the kit's own field (36px, 16px text so iOS does not zoom on focus); the
                    compact size and the grow apply only beside the label. A grow in the column would set a zero
                    flex-basis and squash it to its line height. */}
                <Select
                  id={selectId}
                  value={selected?.id ?? ""}
                  disabled={disabled}
                  onChange={(event) => onSelect(event.target.value)}
                  className="min-w-0 sm:h-8 sm:flex-1 sm:text-[0.8125rem]"
                >
                  {persona.users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name} - {user.title}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            <EnterButton block busy={busy} disabled={disabled} onClick={() => onEnter(selected?.id)} className="mt-4">
              {selected ? `Enter as ${firstName(selected.name)}` : `Enter the ${copy.title.toLowerCase()}`}
            </EnterButton>
            {error ? (
              <p role="alert" className="mt-3 flex items-start gap-2 text-[0.8125rem] leading-5 text-danger-fg">
                <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {error}
              </p>
            ) : null}
          </div>
        </div>
      </GlowCard>
    </section>
  );
}

// ───────────────────────────── section ─────────────────────────────
export function Portals({
  status,
  personas,
  entering,
  error,
  onSelect,
  onEnter,
}: {
  status: MetaState["status"];
  personas: Record<Portal, Persona>;
  entering: Entering | null;
  /** a failed sign-in started from a card */
  error: LoginError | null;
  onSelect: (portal: Portal, userId: string) => void;
  onEnter: (portal: Portal, userId: string | undefined) => void;
}) {
  const card = (portal: Portal, preview: ReactNode) => (
    <PortalCard
      copy={PORTAL_COPY[portal]}
      persona={personas[portal]}
      status={status}
      busy={entering?.portal === portal && entering.source === "card"}
      disabled={entering !== null}
      error={error?.portal === portal ? error.message : null}
      preview={preview}
      onSelect={(userId) => onSelect(portal, userId)}
      onEnter={(userId) => onEnter(portal, userId)}
    />
  );
  return (
    <LandingSection
      id="portals"
      label="Two ways in"
      title="One set of books, two portals"
      description="The business owner sees the numbers and approves what moves money. The firm's controller supervises the bots and decides the exceptions. Pick a demo persona and step in."
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <ThemeScope theme="paper" audience="client" className="flex min-w-0">
          {card("client", <ClientPreview />)}
        </ThemeScope>
        <ThemeScope theme="paper" audience="employee" className="flex min-w-0">
          {card("employee", <EmployeePreview />)}
        </ThemeScope>
      </div>
    </LandingSection>
  );
}
