"use client";

import Link from "next/link";
import { CalendarPlus, ChevronRight, MessageSquare } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { Panel, Section } from "@/components/fx";
import { BotAvatar, StatusText } from "@/components/domain";
import { icsUrl } from "@/lib/api";
import { dateFull, timeOnly } from "@/lib/format";
import type { Client, Meeting } from "@/lib/types";

/** The booked meeting: what, when, with whom, and the two things to do with it. */
function NextMeeting({ meeting }: { meeting: Meeting }) {
  return (
    <div className="p-4 sm:p-5">
      <p className="ui-label">Next meeting</p>
      <p className="mt-2 text-sm font-medium leading-5 text-ink">{meeting.title}</p>
      <p className="mt-0.5 text-[0.8125rem] leading-5 tabular-nums text-ink-2">
        {dateFull(meeting.start)} · {timeOnly(meeting.start)} – {timeOnly(meeting.end)}
      </p>
      <p className="mt-1 text-xs leading-5 text-ink-3">
        With {meeting.with_name}
        {meeting.topic ? ` · ${meeting.topic}` : ""}
      </p>
      {/* side by side when the panel has room; otherwise stacked, the ghost button's words on the line of the button above */}
      <div className="@container mt-3.5">
        <div className="flex flex-col items-start gap-1.5 @min-[20rem]:flex-row @min-[20rem]:items-center @min-[20rem]:gap-2">
          <LinkButton href={icsUrl("client", meeting.id)} size="sm" variant="secondary" icon={<CalendarPlus />} download>
            Add to calendar
          </LinkButton>
          <LinkButton href="/client/connect" size="sm" variant="ghost" iconRight={<ChevronRight />} className="-ml-2.5 @min-[20rem]:ml-0">
            Reschedule or cancel
          </LinkButton>
        </div>
      </div>
    </div>
  );
}

/** Nothing booked: say so, and offer a call. */
function NoMeeting({ controller }: { controller: string }) {
  return (
    <div className="p-4 sm:p-5">
      <p className="ui-label">Next meeting</p>
      <p className="mt-2 text-[0.8125rem] leading-5 text-ink-2">
        Nothing on the calendar. Pick a time to walk through your numbers with {controller}.
      </p>
      <div className="mt-3.5">
        <LinkButton href="/client/connect" size="sm" variant="secondary" icon={<CalendarPlus />}>
          Book a call
        </LinkButton>
      </div>
    </div>
  );
}

/** "Your accounting team": the controller, the way to message them, and the next meeting (or a way to book one). */
export function ControllerPanel({ client, meeting, unread }: { client: Client; meeting: Meeting | null; unread: number }) {
  const upcoming = meeting && meeting.status !== "cancelled" ? meeting : null;
  return (
    <Section title="Your accounting team" description="A real person is always one message away">
      <Panel padded={false}>
        <div className="flex items-center gap-3 p-4 sm:p-5">
          <BotAvatar bot={client.controller_name} size="md" actorType="employee" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium leading-5 text-ink">{client.controller_name}</p>
            <p className="truncate text-xs leading-4 text-ink-3">{client.controller_title}</p>
          </div>
        </div>

        <Link
          href="/client/connect"
          className="group flex items-center justify-between gap-3 border-t border-line px-4 py-3 transition-colors hover:bg-surface-hover focus-visible:-outline-offset-2 sm:px-5"
        >
          <span className="flex min-w-0 items-center gap-2.5 text-sm font-medium leading-5 text-ink">
            <MessageSquare className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            Messages
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {unread > 0 ? (
              <StatusText tone="blue">{unread} unread</StatusText>
            ) : (
              <span className="text-[0.8125rem] leading-5 text-ink-3">No new messages</span>
            )}
            <ChevronRight className="size-4 text-ink-4 transition-colors group-hover:text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </Link>

        <div className="border-t border-line">
          {upcoming ? <NextMeeting meeting={upcoming} /> : <NoMeeting controller={client.controller_name} />}
        </div>
      </Panel>
    </Section>
  );
}
