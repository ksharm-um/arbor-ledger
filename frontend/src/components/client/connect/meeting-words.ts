import type { Meeting } from "@/lib/types";

/** How a meeting reads in a list: its name, who it is with, and what it is about, each said once. */
export interface MeetingWords {
  /** the meeting's own title, or "Call with Jordan Reyes" when a booking folded the topic and the person into it */
  title: string;
  /** "With Jordan Reyes", or null when the title already names the person */
  withLine: string | null;
  /** what the call is about, or null when there is none or the title already says it */
  topic: string | null;
}

const norm = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Bookings used to be titled "<topic> with <person>" ("Monthly review - Wholesale pricing for Q1 with Jordan Reyes"),
 * which the person line and the topic line under it then repeated. Such a title reads "Call with Jordan Reyes"; any
 * other title is kept, and the person and the topic are left out when the title already says them.
 */
export function meetingWords(meeting: Pick<Meeting, "title" | "with_name" | "topic">): MeetingWords {
  const person = (meeting.with_name ?? "").trim();
  const topic = (meeting.topic ?? "").trim();
  let title = (meeting.title ?? "").trim();
  if (person && topic && norm(title) === norm(`${topic} with ${person}`)) title = `Call with ${person}`;
  if (!title) title = person ? `Call with ${person}` : "Call";
  const named = Boolean(person) && norm(title).includes(norm(person));
  return {
    title,
    withLine: person && !named ? `With ${person}` : null,
    topic: topic && norm(topic) !== norm(title) ? topic : null,
  };
}
