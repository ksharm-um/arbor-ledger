/**
 * The words Home opens with. Exported so a preview of the client's Home (the employee portal's "Preview client view")
 * greets the owner exactly the way Home does.
 */

/** "Good morning" / "Good afternoon" / "Good evening" for the viewer's local time of day. */
export function greeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** "Dr. Elena Park" -> "Elena" */
export function firstName(name: string | null | undefined): string {
  const parts = (name ?? "").replace(/^(dr|mr|mrs|ms|mx)\.?\s+/i, "").trim().split(/\s+/);
  return parts[0] ?? "";
}

/** "Good afternoon, Maya", or the greeting alone when there is no name. */
export function homeGreeting(name: string | null | undefined, now?: Date): string {
  const first = firstName(name);
  return first ? `${greeting(now)}, ${first}` : greeting(now);
}
