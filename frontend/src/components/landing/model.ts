/**
 * Landing page state shapes and the persona helpers shared by the hero and the portal cards.
 * The page owns the data (meta, the chosen persona per portal, sign-in); the sections only render it.
 */
import type { Meta, Portal, User } from "@/lib/types";

/** Firm meta from `publicApi.meta()`: loading, loaded, or the API could not be reached (retried every 5 s). */
export type MetaState =
  | { status: "loading"; meta: null }
  | { status: "ready"; meta: Meta }
  | { status: "offline"; meta: null };

/** Which button started a sign-in: the hero's or the one on a portal card (decides where a failure is shown). */
export type EnterSource = "hero" | "card";

export interface Entering {
  portal: Portal;
  source: EnterSource;
}

export interface LoginError {
  portal: Portal;
  source: EnterSource;
  message: string;
}

export interface Persona {
  /** demo users of this role (empty while the API is loading or offline) */
  users: User[];
  /** the chosen user, else the default one, else null while nobody is known */
  selected: User | null;
}

/**
 * The demo users of one portal and the persona that signs in. The API signs in the lowest user id of a role when
 * none is given, so the default here is the same person.
 */
export function personaFor(meta: Meta | null, portal: Portal, chosenId: string | null): Persona {
  const users = meta ? meta.demo_users.filter((user) => user.role === portal) : [];
  const fallback = users.length > 0 ? [...users].sort((a, b) => a.id.localeCompare(b.id))[0] : null;
  const selected = users.find((user) => user.id === chosenId) ?? fallback;
  return { users, selected };
}

export function firstName(name: string): string {
  return name.replace(/^Dr\.?\s+/i, "").trim().split(/\s+/)[0] ?? name;
}

/** True when the bots are driven by Grok (native routine or the Grok API), false for the offline simulation. */
export function isLiveAi(meta: Meta | null): boolean {
  return meta ? meta.ai.driver === "native" || meta.ai.driver === "api" : false;
}
