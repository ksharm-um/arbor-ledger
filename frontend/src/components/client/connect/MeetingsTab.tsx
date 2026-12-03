"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CalendarCheck, CalendarDays, CalendarX2, Check, Download } from "lucide-react";
import {
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  Field,
  Input,
  LinkButton,
  LoadingBlock,
  Select,
  Skeleton,
} from "@/components/ui";
import { EmptyLine, Section } from "@/components/fx";
import { StatusChip } from "@/components/domain";
import { useToast } from "@/components/providers/portal";
import { clientApi, icsUrl } from "@/lib/api";
import { useAction, type UseApiResult } from "@/lib/hooks";
import { cn, dateFull, dateTime, timeOnly, toDate } from "@/lib/format";
import type { Meeting, MeetingSlot } from "@/lib/types";
import { meetingWords } from "./meeting-words";
import { firstName } from "./tabs";

const TOPICS = ["Monthly review", "Cash planning", "Payroll question", "Tax document question", "Something else"];

function timeRange(meeting: Meeting): string {
  return `${dateTime(meeting.start)} - ${timeOnly(meeting.end)}`;
}

/** "Monthly review call on Dec 3, 10:00 AM - 10:30 AM with Jordan Reyes." (the person once, whatever the title says) */
function cancelDescription(meeting: Meeting, controllerName: string): string {
  const words = meetingWords({ ...meeting, with_name: meeting.with_name || controllerName });
  const person = words.withLine ? ` ${words.withLine.charAt(0).toLowerCase()}${words.withLine.slice(1)}` : "";
  return `${words.title} on ${timeRange(meeting)}${person}.`;
}

/** "Thu, Dec 3" */
function dayOf(iso: string): string {
  const d = toDate(iso);
  return d ? d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "—";
}

/** "10:00 AM – 10:30 AM" */
function hoursOf(meeting: Meeting): string {
  return `${timeOnly(meeting.start)} – ${timeOnly(meeting.end)}`;
}

/** Splits the server label ("Tue Dec 1 - 10:00 AM") into its day and time parts; falls back to the timestamps. */
function slotParts(slot: MeetingSlot): { day: string; time: string } {
  const cut = slot.label.lastIndexOf(" - ");
  if (cut > 0) return { day: slot.label.slice(0, cut).trim(), time: slot.label.slice(cut + 3).trim() };
  return { day: dateFull(slot.start), time: slot.label || timeOnly(slot.start) };
}

type Arrow = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

function isArrow(key: string): key is Arrow {
  return key === "ArrowUp" || key === "ArrowDown" || key === "ArrowLeft" || key === "ArrowRight";
}

/**
 * The time an arrow key moves to, read from the grid as it is drawn, so the keys follow the layout: Up and Down stay
 * in the same column, Left and Right in the same row (stepping over a day that has no time there). Null at an edge.
 */
function slotInDirection<T extends HTMLElement>(radios: T[], from: T, key: Arrow): T | null {
  const origin = from.getBoundingClientRect();
  const x = origin.left + origin.width / 2;
  const y = origin.top + origin.height / 2;
  const vertical = key === "ArrowUp" || key === "ArrowDown";
  const sign = key === "ArrowDown" || key === "ArrowRight" ? 1 : -1;
  let best: T | null = null;
  let bestDistance = Infinity;
  for (const radio of radios) {
    if (radio === from) continue;
    const box = radio.getBoundingClientRect();
    const dx = box.left + box.width / 2 - x;
    const dy = box.top + box.height / 2 - y;
    const ahead = (vertical ? dy : dx) * sign;
    const offset = Math.abs(vertical ? dx : dy);
    if (ahead < 1 || offset > (vertical ? origin.width : origin.height) / 2) continue;
    if (ahead < bestDistance) {
      bestDistance = ahead;
      best = radio;
    }
  }
  return best;
}

/**
 * The open times as a grid by day: one column per day with its times stacked when there is room, one row per day
 * (times side by side) on a phone. A time is a radio; the chosen one is solid with a tick. The group is one tab stop
 * (the chosen time, else the first): the arrow keys move through the grid and choose as they go, Home and End jump
 * to the first and last time, and Space chooses the focused time.
 */
function SlotPicker({
  slots,
  selected,
  onSelect,
  disabled,
}: {
  slots: MeetingSlot[];
  selected: string | null;
  onSelect: (start: string) => void;
  disabled: boolean;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const days = useMemo(() => {
    const groups: { day: string; slots: { slot: MeetingSlot; time: string }[] }[] = [];
    const sorted = [...slots].sort((a, b) => (toDate(a.start)?.getTime() ?? 0) - (toDate(b.start)?.getTime() ?? 0));
    for (const slot of sorted) {
      const { day, time } = slotParts(slot);
      const group = groups.find((g) => g.day === day);
      if (group) group.slots.push({ slot, time });
      else groups.push({ day, slots: [{ slot, time }] });
    }
    return groups;
  }, [slots]);

  // the group's one tab stop
  const tabStop =
    selected && days.some((group) => group.slots.some(({ slot }) => slot.start === selected))
      ? selected
      : (days[0]?.slots[0]?.slot.start ?? null);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { key } = event;
    if (!isArrow(key) && key !== "Home" && key !== "End") return;
    const radios = Array.from(groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)') ?? []);
    const from = radios.find((radio) => radio === event.target);
    if (!from) return;
    event.preventDefault(); // the keys would otherwise scroll the page
    const to = key === "Home" ? radios[0] : key === "End" ? radios[radios.length - 1] : slotInDirection(radios, from, key);
    if (!to || to === from) return;
    to.focus();
    if (to.dataset.start) onSelect(to.dataset.start);
  };

  return (
    <div className="@container/slots">
      <div
        ref={groupRef}
        role="radiogroup"
        aria-label="Available times"
        onKeyDown={onKeyDown}
        className="grid gap-x-3 gap-y-6 @xl/slots:grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]"
      >
        {days.map((group) => (
          <div key={group.day} className="min-w-0">
            <p className="mb-2.5 border-b border-line pb-2 text-[0.8125rem] font-medium leading-5 text-ink">{group.day}</p>
            <div className="grid grid-cols-4 gap-2 @xl/slots:grid-cols-1">
              {group.slots.map(({ slot, time }) => {
                const active = slot.start === selected;
                return (
                  <button
                    key={slot.start}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={slot.label}
                    title={slot.label}
                    tabIndex={slot.start === tabStop ? 0 : -1}
                    data-start={slot.start}
                    disabled={disabled}
                    onClick={() => onSelect(slot.start)}
                    className={cn(
                      // a phone fits a day's four times on one row: tighter type and padding until there is room
                      "inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-[var(--r-ctl)] border px-1 text-xs font-medium tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-50 @sm/slots:px-2 @sm/slots:text-[0.8125rem]",
                      active
                        ? "border-transparent bg-invert text-on-invert shadow-[var(--btn-shadow)]"
                        : "border-line-2 bg-surface text-ink hover:border-ink-4 hover:bg-surface-hover",
                    )}
                  >
                    {active ? (
                      <Check className="hidden h-3.5 w-3.5 shrink-0 @sm/slots:block" strokeWidth={2.25} aria-hidden="true" />
                    ) : null}
                    <span className="truncate">{time}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MeetingsTab({
  meetings,
  today,
  controllerName,
  slots,
  onChanged,
}: {
  meetings: Meeting[];
  /** the demo "today" (YYYY-MM-DD) */
  today: string;
  controllerName: string;
  slots: UseApiResult<MeetingSlot[]>;
  /** refetch the Connect view after a booking or a cancellation */
  onChanged: () => Promise<void>;
}) {
  const { toast } = useToast();
  const { busy: booking, run } = useAction();
  const [topic, setTopic] = useState(TOPICS[0]);
  const [note, setNote] = useState("");
  const [selectedStart, setSelectedStart] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Meeting | null>(null);

  const { upcoming, past } = useMemo(() => {
    const dayStart = toDate(today)?.getTime() ?? 0;
    const byStart = (a: Meeting, b: Meeting) => (toDate(a.start)?.getTime() ?? 0) - (toDate(b.start)?.getTime() ?? 0);
    const isUpcoming = (m: Meeting) => m.status === "booked" && (toDate(m.end)?.getTime() ?? Infinity) >= dayStart;
    return {
      upcoming: meetings.filter(isUpcoming).sort(byStart),
      past: meetings.filter((m) => !isUpcoming(m)).sort((a, b) => byStart(b, a)),
    };
  }, [meetings, today]);

  const slotList = slots.data ?? [];
  const selected = slotList.find((s) => s.start === selectedStart) ?? null;
  const first = firstName(controllerName);

  const book = async () => {
    if (!selected) return;
    const fullTopic = note.trim() ? `${topic} - ${note.trim()}` : topic;
    const meeting = await run(() => clientApi.bookMeeting(selected.start, fullTopic), { error: "Could not book that time" });
    if (!meeting) {
      void slots.refresh(); // the slot may have just been taken
      return;
    }
    toast({
      title: `Call booked for ${selected.label}`,
      description: `${meeting.with_name || controllerName} has it on the calendar. Add it to yours from the Upcoming list.`,
      tone: "success",
    });
    setSelectedStart(null);
    setNote("");
    await Promise.all([onChanged(), slots.refresh()]);
  };

  const cancel = async (meeting: Meeting) => {
    try {
      await clientApi.cancelMeeting(meeting.id);
    } catch (err) {
      toast({ title: "Could not cancel the call", description: err instanceof Error ? err.message : undefined, tone: "error" });
      throw err; // keeps the dialog open with the message
    }
    toast({ title: "Call cancelled", description: `${meetingWords(meeting).title} · ${timeRange(meeting)}`, tone: "success" });
    await Promise.all([onChanged(), slots.refresh()]);
  };

  return (
    <div className="space-y-10 sm:space-y-12">
      <Section title="Upcoming" count={upcoming.length} contentClassName={upcoming.length === 0 ? "pt-1.5" : "pt-0"}>
        {upcoming.length === 0 ? (
          <EmptyLine icon={<CalendarDays />}>No calls booked. Pick a time that works and {first} will be there.</EmptyLine>
        ) : (
          <ul className="divide-y divide-line border-b border-line">
            {upcoming.map((meeting) => {
              const words = meetingWords({ ...meeting, with_name: meeting.with_name || controllerName });
              return (
                <li key={meeting.id} className="grid gap-x-8 gap-y-3 py-4 @2xl:grid-cols-[9.5rem_minmax(0,1fr)_auto] @2xl:items-start">
                  <div>
                    <p className="text-sm font-medium leading-5 text-ink">{dayOf(meeting.start)}</p>
                    <p className="mt-0.5 text-[0.8125rem] leading-5 tabular-nums text-ink-3">{hoursOf(meeting)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-5 text-ink">{words.title}</p>
                    {words.withLine ? <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">{words.withLine}</p> : null}
                    {words.topic ? (
                      <p className="mt-1 max-w-2xl text-[0.8125rem] leading-5 text-ink-2">
                        <span className="text-ink-3">Topic:</span> {words.topic}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 @2xl:justify-end">
                    <LinkButton
                      href={icsUrl("client", meeting.id)}
                      download={`${meeting.id}.ics`}
                      variant="secondary"
                      size="sm"
                      icon={<Download />}
                    >
                      Add to calendar
                    </LinkButton>
                    <Button variant="ghost" size="sm" icon={<CalendarX2 />} onClick={() => setCancelTarget(meeting)}>
                      Cancel
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Card padded={false} className="@container/book min-w-0">
        <div className="border-b border-line px-4 py-3.5 sm:px-5">
          <h2 className="text-sm font-semibold leading-5 tracking-tight text-ink">Book a call</h2>
          <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">30 minutes with {controllerName}</p>
        </div>
        <form
          className="grid @3xl/book:grid-cols-[minmax(0,1fr)_17rem]"
          onSubmit={(event) => {
            event.preventDefault();
            void book();
          }}
        >
          <div className="min-w-0 p-4 sm:p-5">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <p className="text-[0.8125rem] font-medium leading-5 text-ink-2">Pick a time</p>
              {slotList.length > 0 ? (
                <p className="text-xs tabular-nums text-ink-3">
                  {slotList.length} open time{slotList.length === 1 ? "" : "s"}
                </p>
              ) : null}
            </div>
            {slots.loading && !slots.data ? (
              <div className="grid grid-cols-2 gap-3 @xl/book:grid-cols-4" role="status" aria-busy="true">
                <span className="sr-only">Loading available times…</span>
                {[0, 1, 2, 3].map((column) => (
                  <div key={column} className="space-y-2">
                    <Skeleton className="mb-3 h-4 w-20" />
                    <Skeleton className="h-9 w-full" />
                    <Skeleton className="h-9 w-full" />
                    <Skeleton className="h-9 w-full" />
                  </div>
                ))}
              </div>
            ) : slots.error && !slots.data ? (
              <ErrorState error={slots.error} onRetry={() => void slots.refresh()} />
            ) : slotList.length === 0 ? (
              <EmptyLine icon={<CalendarX2 />}>
                No open times this week. Send {first} a message and we will find a time that works.
              </EmptyLine>
            ) : (
              <SlotPicker slots={slotList} selected={selected?.start ?? null} onSelect={setSelectedStart} disabled={booking} />
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-4 border-t border-line p-4 sm:p-5 @3xl/book:border-l @3xl/book:border-t-0">
            <Field label="What is it about?">
              <Select value={topic} onChange={(event) => setTopic(event.target.value)} disabled={booking}>
                {TOPICS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Anything we should prepare?" hint="Optional. Added to the topic so nobody walks in cold.">
              <Input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={140}
                disabled={booking}
                placeholder="A sentence is plenty"
              />
            </Field>
            <Button block loading={booking} disabled={!selected} icon={<CalendarCheck />} className="@3xl/book:mt-auto">
              {selected ? `Book ${selected.label}` : "Pick a time to book"}
            </Button>
          </div>
        </form>
      </Card>

      {past.length > 0 ? (
        <Section title="Past and cancelled" count={past.length} contentClassName="pt-0">
          <ul className="divide-y divide-line border-b border-line">
            {past.map((meeting) => {
              const words = meetingWords({ ...meeting, with_name: meeting.with_name || controllerName });
              return (
                <li key={meeting.id} className="grid gap-x-8 gap-y-1 py-3 @2xl:grid-cols-[9.5rem_minmax(0,1fr)_auto] @2xl:items-baseline">
                  <p className="text-[0.8125rem] leading-5 tabular-nums text-ink-3">{dayOf(meeting.start)}</p>
                  <div className="min-w-0">
                    <p className="text-[0.8125rem] font-medium leading-5 text-ink-2">{words.title}</p>
                    <p className="text-xs leading-5 tabular-nums text-ink-3">
                      {timeRange(meeting)}
                      {words.withLine ? ` · ${words.withLine.charAt(0).toLowerCase()}${words.withLine.slice(1)}` : ""}
                    </p>
                    {words.topic ? <p className="text-xs leading-5 text-ink-3">Topic: {words.topic}</p> : null}
                  </div>
                  <div className="@2xl:text-right">
                    {meeting.status === "cancelled" ? (
                      <StatusChip kind="meeting" status="cancelled" />
                    ) : (
                      <span className="text-xs text-ink-3">Completed</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}

      <ConfirmDialog
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        tone="danger"
        title="Cancel this call?"
        description={
          cancelTarget
            ? `${cancelDescription(cancelTarget, controllerName)} The time opens up again and you can rebook whenever you like.`
            : undefined
        }
        confirmLabel="Cancel call"
        cancelLabel="Keep it"
        onConfirm={async () => {
          if (cancelTarget) await cancel(cancelTarget);
        }}
      />
    </div>
  );
}

/** Loading placeholder in the same shape: the upcoming list, then the booking panel. */
export function MeetingsSkeleton() {
  return (
    <div className="space-y-10 sm:space-y-12">
      <div className="space-y-3">
        <Skeleton className="h-4 w-24" />
        <LoadingBlock rows={2} />
      </div>
      <Card>
        <LoadingBlock rows={6} />
      </Card>
    </div>
  );
}
