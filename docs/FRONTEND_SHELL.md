# Frontend shell

What wraps every portal page, what a page gets from it, and how a page should start.

Source: `frontend/src/lib/theme.tsx`, `frontend/src/components/providers/portal.tsx`, `frontend/src/components/shell/*`,
`frontend/src/app/client/layout.tsx`, `frontend/src/app/employee/layout.tsx`, `frontend/src/app/{client,employee}/error.tsx`.
Visual rules: `docs/DESIGN_SYSTEM.md` (sections 3 and 5).

## 1. The frame in one picture

Both portal layouts are the same three lines:

```tsx
// app/client/layout.tsx                       // app/employee/layout.tsx
<PortalProvider portal="client">               <PortalProvider portal="employee">
  <ClientShell>{children}</ClientShell>          <EmployeeShell>{children}</EmployeeShell>
</PortalProvider>                              </PortalProvider>
```

`PortalProvider` renders, from the outside in:

1. `<ThemeScope theme="paper" | "console" root data-portal={portal} className="group/portal min-h-dvh bg-canvas">`:
   the client portal is `paper` (light), the employee portal `console` (dark).
2. `<ToastProvider>`: the toast stack.
3. The boot gate: the boot screen while the session and firm meta load, the boot error screen if that fails, then the
   contexts (`usePortal`, `useLive`, `useAssistant`) and the shell. **A page never renders before boot succeeds**, so
   `usePortal()` always has a user and meta inside a page.

| | Client portal (`paper`, light) | Employee portal (`console`, dark) |
|---|---|---|
| Navigation | Top bar with five text links from `md`; a fixed five-tab bar below `md` | Left rail (`w-60`) from `lg`; a slide-over (`w-[17rem]`) opened by the menu button below `lg` |
| Destinations | Home, To-do (count of pending to-dos, `info`), Finances, Documents, Connect | Operate: Command Center, Clients, Workflows (count of pending employee decisions, `warn`) · Fleet: AI Workforce, Knowledge & Learning · Firm: Messages, Firm admin |
| Bar contents | Logo, client name (`xl`+), date (short `lg`, full `xl`+), notifications, Ask Grok, avatar menu (the AI mode is the firm's business, so the owner finds it in the account menu, not the bar) | Menu button (`<lg`), search field / command palette, "Bots paused" link when `meta.system_paused`, notifications, Ask Grok |
| Account | Avatar button, menu drops down: your controller (Message → `/client/connect`), books period, date, AI mode, then the account items | Row at the foot of the rail above period / AI mode (links to `/employee/admin`) / date; menu opens upward |
| AI mode wording | `meta.ai.label` from the API, e.g. "Simulation (no API key)" | the same, in full in the rail ("AI mode: Simulation (no API key)") |
| Notifications | "Recent activity": `clientApi.activity()`, latest 8 | "Bot handoffs": `employeeApi.handoffs(12)`, latest 12, with client names |
| Command palette | none | `GlobalSearch` (`/`, Ctrl K, ⌘K) |
| Ask Grok persona | Client Relations, `clientApi.chat(turns, pathname)` | Chief of Staff, `employeeApi.chat(turns, pathname, clientId)`; `clientId` comes from `/employee/clients/[id]` |
| **Content column** | `mx-auto w-full max-w-6xl px-5 pb-28 pt-8 sm:px-8 sm:pt-12 md:pb-24` | `mx-auto w-full max-w-[100rem] px-5 py-6 lg:px-8` |

### Things every page inherits

- **The window never scrolls.** Each shell has one scroll container (`data-shell-scroll`), and it jumps back to the top
  on every route change. `window.scrollTo` does nothing; use `element.scrollIntoView()`.
- **Sticky elements:** the scroll container defines `--shell-top` (client `3.5rem`, the sticky top bar; employee `0px`).
  Pin a page-level sticky element with `sticky top-[var(--shell-top)]`. The client container also has
  `scroll-pt-[4.5rem]`, so hash links land below the bar.
- **Phones (client):** the tab bar is `h-14` plus the safe area and fixed to the bottom below `md`. The content column's
  `pb-28` already clears it; anything you fix to the bottom must clear it too.
- **Ask Grok takes width.** From `xl` the panel docks beside the content (`25rem`), so the content column shrinks while
  it is open; below `xl` it overlays the page with a scrim. Both shells make their content column a query container
  (`@container`), so `@md:` / `@4xl:` variants respond to the width the page really has. A nested `@container` of your
  own narrows the query to that block. The column is also the containing block for `position: fixed` descendants, so
  never use `position: fixed` inside a page: overlays go through the kit's `Modal` / `Drawer`.
- **Active nav** matches nested routes (`/employee/workflows/WF-1` highlights Workflows); the portal homes match exactly.
- **Live data:** one SSE connection per portal. Events on `admin` or `bots` refresh `meta` (so the AI mode and the
  "Bots paused" link update); events on `approvals` or `workflows` with a title raise a subtle toast (at most one per
  2.5 s, the same title not again within 10 s). A session change (persona switch, re-login in another tab, demo reset)
  is detected within 3 s and every `useApi` view refetches.

## 2. How a page should start

Every page is a Client Component. It renders a `PageHeader` (or a `Masthead` when the header carries a figure) and then
`Section`s. **The shell already provides the column, its padding and the background**: no page-level `max-w-*`
container, no `mx-auto`/`px-*` wrapper, no `min-h-screen`, no `bg-canvas`, no `ThemeScope` (except a deliberately
nested preview), and never render `PortalProvider`, `GrokAssistant` or `ToastProvider` yourself.

```tsx
"use client";

import { Button, ErrorState, LoadingBlock, PageHeader } from "@/components/ui";
import { Section } from "@/components/fx";
import { useAssistant } from "@/components/providers/portal";
import { clientApi } from "@/lib/api";
import { useApi } from "@/lib/hooks";

export default function FinancesPage() {
  const assistant = useAssistant();
  const { data, error, loading, refresh } = useApi(() => clientApi.overview(), { topics: ["finance"] });

  return (
    <>
      <PageHeader
        title="Finances"
        subtitle="Your numbers, in plain English"
        actions={
          <Button variant="secondary" onClick={() => assistant.open("Why is margin down this month?")}>
            Ask Grok
          </Button>
        }
      />
      {loading && !data ? (
        <LoadingBlock rows={6} />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : data ? (
        <div className="space-y-10 sm:space-y-12">
          <Section title="Overview">{/* the focal object */}</Section>
          <Section title="Statements">{/* … */}</Section>
        </div>
      ) : null}
    </>
  );
}
```

Spacing: client pages put 40–56px between sections (`space-y-10 sm:space-y-12`), employee pages 24–32px
(`space-y-6` / `space-y-8`). `PageHeader` brings its own `mb-6 sm:mb-8`, so keep it **outside** the `space-y-*` stack
(a `space-y-*` margin is zero-specificity in Tailwind 4 and loses to that `mb-*`). `Masthead` and `Section` have no outer
margin and belong **inside** the stack, as in `app/design/fx-core/page.tsx`:

```tsx
import { Masthead, RevealGroup, Section } from "@/components/fx";

<RevealGroup className="space-y-8">
  <Masthead title="Command Center" subtitle="Everything the firm and its bots are doing today">
    {/* the StatStrip */}
  </Masthead>
  <Section title="Needs you" count={3}>{/* decision rows */}</Section>
</RevealGroup>
```

## 3. Themes: `@/lib/theme`

```ts
import { ThemeScope, useTheme, type ThemeName } from "@/lib/theme";
```

**`ThemeName`**: `"paper" | "console"`. `paper` = light (client portal; also the `:root` default), `console` = dark
(employee portal and, per the design system, the landing page).

**`ThemeScope`**: sets the theme tokens for everything inside it. Renders a real `<div data-theme={theme}>` (a block box,
not `display: contents`), so give it layout classes as needed.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `theme` | `ThemeName` | required | the token set for this subtree |
| `root` | `boolean` | `false` | marks the scope that owns the route: sets `data-theme-root`, which makes `<html>` take that theme's background and native `color-scheme` |
| `children` | `ReactNode` | required | |
| …rest | `HTMLAttributes<HTMLDivElement>` | | passed to the div (`className`, `style`, `data-*`, …) |

Behaviour: scopes nest (a paper preview inside the console). Only one `root` scope should be on screen; the portal
layouts already set it, so pages never pass `root`. The `paper:` and `console:` Tailwind variants target the nearest
scope.

**`useTheme(): ThemeName`**: the theme of the nearest `ThemeScope` (`"paper"` outside any). Anything portalled to
`<body>` must re-apply it, as `Modal`/`Drawer`, `GlobalSearch` and the toast stack do:

```tsx
const theme = useTheme();
return createPortal(<div data-theme={theme} className="contents">{overlay}</div>, document.body);
```

Example (a light client preview inside the dark employee portal):

```tsx
<ThemeScope theme="paper" className="rounded-[var(--r-card)] border border-line bg-canvas p-6">
  <ClientPreview />
</ThemeScope>
```

## 4. Portal runtime: `@/components/providers/portal`

```ts
import { PortalProvider, usePortal, useToast, ToastProvider, useAssistant, useLive } from "@/components/providers/portal";
import type { ToastInput, ToastTone } from "@/components/providers/portal";
```

### `PortalProvider`

Mounts one portal: theme scope, toasts, boot, session, live events and the Ask Grok state. Already used by the two
portal layouts; a page never renders it.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `portal` | `"client" \| "employee"` | required | which session to sign in with and which theme (`paper` / `console`) to apply |
| `children` | `ReactNode` | required | the shell |

**Boot screen** (while loading): the logo and "Opening the client portal…" / "Opening the employee portal…" with a
spinner, `role="status"`. **Boot error screen**: a card titled "We can't reach the Arbor Ledger API" (network failure)
or "The portal couldn't start" (sign-in failed, with the error message), the API address and the backend start command
each with a copy button, **Retry** and **Back to start**. While it is up the portal retries by itself every 5 s (only
while the tab is visible) and comes alive as soon as the API answers.

### `usePortal()`

The signed-in session and firm meta. Throws if called outside `PortalProvider`.

| Field | Type | Meaning |
|---|---|---|
| `portal` | `"client" \| "employee"` | |
| `session` | `Session` | `{ token, user, client }` |
| `user` | `User` | `id`, `name`, `email`, `role`, `title`, `client_id`, `initials`, `phone` |
| `client` | `Client \| null` | the client business (client portal); `null` for employees |
| `meta` | `Meta` | `firm_name`, `tagline`, `today` (the pinned demo date), `period`, `period_label`, `ai` (`{ driver, label, grok_api, native_bot, model }`), `demo_users`, `system_paused` |
| `refreshMeta` | `() => void` | re-reads meta (already done on `admin`/`bots` live events) |
| `refreshSession` | `() => Promise<void>` | re-reads user / client (e.g. after an onboarding step) |
| `switchUser` | `(userId?: string) => Promise<void>` | demo persona switch: signs in as another seed user and makes every data view refetch |

```tsx
const { user, client, meta } = usePortal();
<p className="text-sm text-ink-2">Books for {meta.period_label} · {client?.name ?? user.name}</p>
```

### `useToast()` / `ToastProvider`

`useToast()` returns `{ toast(input: ToastInput): void }`. Outside any provider it is a silent no-op.

| `ToastInput` field | Type | Default | Meaning |
|---|---|---|---|
| `title` | `string` | required | one line; an empty title shows nothing |
| `description` | `string` | none | second line |
| `tone` | `ToastTone` = `"success" \| "error" \| "info" \| "warning"` | `"info"` | icon and bar colour: success = ok, error = danger, warning = warn, **info = the accent colour** |
| `durationMs` | `number` | `4500` (`6500` for `error`) | auto-dismiss delay |
| `subtle` | `boolean` | `false` | compact low-emphasis style with a pulsing accent marker, no icon or life bar (used for live activity) |

Behaviour: stack at the bottom right (full width at the bottom on phones), at most 4, newest last; the same
title + description + tone replaces the one on screen. Hover or focus pauses the timer; a hairline shows the remaining
life. `error` toasts are `role="alert"`, the rest `role="status"`. Inside a portal the stack lifts above the phone tab
bar and moves left of the Ask Grok panel while it is open. Reduced motion: the slide-up and the life bar are instant.

```tsx
const { toast } = useToast();
toast({ title: "Payment authorized", description: "Bill BILL-1042 will be paid tomorrow.", tone: "success" });
```

`ToastProvider` (`children`, `theme?: ThemeName`) is only for trees outside a portal (the landing page). The stack takes
the nearest scope's theme; pass `theme` if the provider sits outside the scope it serves. The position offsets that dodge
the tab bar and the Grok panel only apply inside `PortalProvider` (they key off its `group/portal`).

### `useAssistant()`

Controls the Ask Grok panel. Outside a portal it returns inert no-ops.

| Field | Type | Meaning |
|---|---|---|
| `isOpen` | `boolean` | panel open |
| `open` | `(prefill?: string) => void` | opens the panel; a non-empty string is placed in the input, **never sent automatically**. Non-string arguments are ignored, so `onClick={assistant.open}` is safe |
| `close` | `() => void` | closes it and clears the pending prefill |
| `prefill` | `string \| null` | the text of the current `open(prefill)` |

```tsx
const assistant = useAssistant();
<Button variant="secondary" onClick={() => assistant.open("Why is margin down this month?")}>Ask Grok why</Button>
```

Label the button with words ("Ask Grok", "Ask Grok why"); no sparkle icon (design system section 6).

### `useLive(handler, topics?)`

Runs `handler(event: LiveEvent)` for each server event whose `topics` intersect `topics` (every event when omitted).
Safe outside a provider (does nothing). The handler and topics may change between renders without resubscribing.
Topics: `workflows approvals documents finance bots messages knowledge activity admin meetings billing connections`.
`useApi(..., { topics })` already uses this; call it directly only for side effects.

```tsx
useLive((event) => { if (event.workflow_id === id) setFlash(true); }, ["workflows"]);
```

## 5. Shells: `@/components/shell`

```ts
import { ClientShell, EmployeeShell, GrokAssistant, GlobalSearch, Logo, ArborMark, Wordmark, type LogoTone } from "@/components/shell";
```

### `ClientShell` / `EmployeeShell`

The client and employee frames. Already used by the portal layouts. Props: `children: ReactNode` (required). Both must
sit inside `PortalProvider` (they call `usePortal`).

**ClientShell**: a sticky, translucent top bar (`h-14`, `bg-canvas/80`, blur) inside the single scroll container. The
five links are centred (`md:grid-cols-[1fr_auto_1fr]`); a surface pill glides to the active link. Below `md` the links
become the fixed tab bar (icon + label, a 2px ink line glides over the active tab, the To-do count sits on the icon).
The Ask Grok panel docks under the bar from `xl` (`xl:sticky xl:top-14`).

**EmployeeShell**: a full-height flex row: rail, then a column with the command bar (`h-12`, `px-3 sm:px-5 lg:px-8`)
over the scrolling content, then the docked Ask Grok panel. The rail groups links under small labels; the active link
has a wash and a 2px accent bar that glides between items. Below `lg` the rail is a slide-over with a scrim: Escape, the
scrim, the close button or any link closes it. The "Bots paused" link (danger marker + words; an icon below `sm`)
appears only while `meta.system_paused` and leads to AI Workforce.

Reduced motion: the gliding indicators become plain swaps (`MotionConfig reducedMotion="user"`); CSS transitions and
entrances are shortened globally.

### Notifications

A bell in each bar. A small neutral ink dot marks unread items (news, not a status; the button's label says "(new
activity)"): the newest item is newer than the last time the panel was opened, remembered in `localStorage` under
`arbor.notifications.{portal}.{userId}`. The panel (`role="dialog"`, `23rem` wide, full width on phones) lists the
latest items as a timeline: relative time, a node, the title, the detail, then actor, "to {bot}" and, for employees,
the client. Titles and details are API prose shown through `readableText()`, so "2026-11-24 - ACH DEBIT …" reads
"Nov 24 - ACH DEBIT …" and "… leaves First Arbor Bank ••4821 on Dec 27". Items new since the last open are marked "New". Each item links
to its workflow / page; a footer link goes to the full feed. Loading, error (with retry) and empty ("Nothing new yet")
states are built in. Outside press or Escape closes it.

### User menu

Name and email, then the portal-specific block (see the table in section 1), then a `role="menu"` with **Open
{other} portal** (new tab), **Back to start** (`/`) and **Sign out** (clears only this portal's session, goes to `/`).
Outside press or Escape closes it.

### `GlobalSearch`: the command palette (employee only)

Rendered by `EmployeeShell` in the command bar; pages do not render it.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `className` | `string` | none | on the trigger field (the shell passes `max-w-md`) |

- **Trigger:** a quiet field showing the placeholder (or the last query) and the shortcut hint (`⌘K` on Apple devices,
  `Ctrl K` elsewhere, from `sm`).
- **Shortcuts:** Ctrl/⌘+K anywhere, or `/` when focus is not in an input, textarea, select or editable element. Pressed
  while open, they re-focus and select the query.
- **Palette:** centred modal (`max-w-[40rem]`, `12vh` from the top on `sm`+, `aria-modal`), portalled to `<body>` with
  the current theme. Empty query: the seven destinations as "Go to" commands. One character: a hint. Two or more:
  `employeeApi.search` (220 ms debounce), results grouped Clients, Workflows, Documents, Bills, Vendors, Rules (title,
  subtitle, mono id), followed by destinations whose label matches. Loading, error with "Try again", and "No results"
  states. The footer shows the result count and key hints.
- **Keyboard:** ↑/↓ move (wrapping), Enter opens the highlighted item (the first result by default), Escape closes,
  Tab is trapped inside; closing returns focus to where it was. A phone-only Close button replaces the `esc` hint.
- Selecting an item clears the query and navigates (`router.push`).

### `GrokAssistant`: the Ask Grok panel

Rendered once by each shell. Pages open it with `useAssistant().open(prefill)` and never render it themselves.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `portal` | `"client" \| "employee"` | required | persona, starters and chat endpoint |
| `className` | `string` | none | positions the docked panel (`xl`+); the client shell pins it under its bar |

- Renders nothing while closed (state is kept: the conversation survives navigation inside the portal until
  **New chat**).
- Layout: `xl`+ a static `25rem` column with a left border; below `xl` a fixed panel from the right (`26rem` from `sm`,
  full width on phones) over a scrim that closes it on click. Slides in over 180 ms (instant with reduced motion).
- Header: the persona's bot tile, "Ask Grok", persona name, **New chat**, close. Empty state: a heading, one line, and
  four "Try asking" starters that send on click (employee on `/employee/clients/[id]`: four client-specific starters).
- Replies render Markdown, then "Looked up: …" for each tool call (both through `readableText()`, so ISO dates read as
  "Nov 24"), then a marker with how it was answered; the latest reply's suggestions are buttons that send. Thinking
  shows a `ThoughtLine`; errors show a danger callout with **Try again**.
- Composer: autofocused on open with the caret at the end; Enter sends, Shift+Enter adds a line (IME composition is
  respected); grows to 168px. The footnote names the controller (client) or says Grok never approves or sends
  (employee), and a marker says how the chat answers.
- How the chat answers is named with the drivers' words from `@/lib/drivers`, like every other surface. The chat calls
  the Grok API whenever a key is configured (`meta.ai.grok_api`), whatever drives the bots: "Grok API · {model}" (accent
  marker). Without a key the simulation answers: "Simulation (no API key)", the same words as the API's AI-mode label
  for that case. A reply the simulation gave although a key is set says "Simulation (Grok API unavailable)".
- Escape closes it while focus is inside the panel.

### `Logo`, `ArborMark`, `Wordmark`, `LogoTone`

The Arbor Ledger mark (a leaf drawn from ledger lines) and name. The mark is drawn in `currentColor`, `text-accent-fg`
by default, so it follows the theme.

| Component | Prop | Type | Default | Meaning |
|---|---|---|---|---|
| `Logo` | `size` | `number` | `22` | mark size in px; the wordmark is fixed at 15px |
| | `className` | `string` | none | on the `inline-flex` wrapper |
| | `tone`, `dark` | `LogoTone`, `boolean` | | ignored (compatibility) |
| `ArborMark` | `size` | `number` | `28` | px; `role="img"`, `aria-label="Arbor Ledger"` |
| | `className` | `string` | none | override the colour with a `text-*` class |
| | `tone` | `LogoTone` | | ignored |
| `Wordmark` | `className` | `string` | none | |
| | `dark` | `boolean` | | ignored |

`LogoTone` = `"brand" | "client" | "employee"`, kept only so old call sites compile.

```tsx
<Link href="/" aria-label="Arbor Ledger home" className="inline-flex rounded-[6px]"><Logo /></Link>
```

### `RouteError` (error boundary screen)

Not in the barrel: `import { RouteError } from "@/components/shell/RouteError";`. Used by `app/client/error.tsx` and
`app/employee/error.tsx`, so a page that throws while rendering shows this inside the shell's content column while the
navigation, bar and Ask Grok keep working.

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `portal` | `"client" \| "employee"` | required | picks the home link ("Back to Home" / "Back to Command Center") |
| `error` | `unknown` | required | its message is shown in mono under "The page could not be displayed" and logged with `console.error` |
| `retry` | `() => void` | required | the **Try again** button (Next 16 passes `retry` to `error.tsx`) |

```tsx
export default function ClientPortalError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError portal="client" error={error} retry={retry} />;
}
```

`app/not-found.tsx` is the 404: its own root `ThemeScope`, `paper` under `/client`, `console` elsewhere.

## 6. Internal building blocks

`components/shell/nav.ts` and `components/shell/parts.tsx` are internal to the two shells (not in the barrel). Change
navigation in `nav.ts`; it feeds the shells and the palette. Reach for these only when building shell chrome; in pages
use the kit and domain equivalents (`Marker` from `@/components/domain`, not the one below).

**`nav.ts`**: `Destination` = `{ href; label; icon: LucideIcon; exact?: boolean; group?: string }`;
`CLIENT_DESTINATIONS` (5) and `EMPLOYEE_DESTINATIONS` (7, with `group` "Operate" / "Fleet" / "Firm").

**`parts.tsx`**:

| Export | Props / signature | What it does |
|---|---|---|
| `NavItem` | `Destination` fields + `count?: number \| null`, `countLabel?: string`, `countTone?: "info" \| "warn"` | a destination with its count |
| `NavCount` | `count`, `label?`, `tone?: "info" \| "warn"` (`"info"`), `className?` | the mono count beside a link; renders nothing for 0 / null; `label` is read after the number by screen readers |
| `Sidebar` | `open`, `onClose`, `label`, `children`, `className?`, `theme?` (ignored) | the rail: static `w-60` from `lg`, slide-over with scrim and Escape below |
| `SidebarNav` | `items: NavItem[]`, `onNavigate`, `theme?` (ignored) | grouped rail links with the gliding accent bar; counts default to `warn` |
| `TopBar` | `children`, `className?` | the employee command bar (`h-12`) |
| `MenuButton` | `onClick`, `expanded` | opens the rail below `lg` |
| `UserMenu` | `portal`, `user`, `variant?: "row" \| "avatar"` (`"row"`), `children?: ReactNode \| (close) => ReactNode`, `theme?` (ignored) | the account menu (section 5) |
| `NotificationsBell` | `title`, `items`, `loading`, `error`, `onRetry`, `storageKey`, `limit`, `hrefFor`, `footer: { href; label }`, `showClient?` (`false`), `emptyText` | the bell and panel (section 5) |
| `AskGrokToggle` | `onClick`, `active` | the bar's "Ask Grok" toggle (`aria-pressed`, `data-ask-grok-toggle`) |
| `AskGrokButton` (from `@/components/shell`) | `prefill?`, `children?` ("Ask Grok"), `size?` (`"md"`), `block?`, `before?`, `className?`, `title?`, `aria-label?` | the one page-level Ask Grok button: looks like the bar's toggle and opens the panel, with `prefill` typed in (never sent); `before` runs first (close a drawer that would cover the panel) |
| `AiModeChip` | `ai: AiMode`, `href?`, `compact?` (`false`), `className?` | marker + `ai.label` (the API's words, e.g. "Simulation (no API key)"); `compact` shows `DRIVERS[driver].short` ("Grok Bot", "Grok API", "Simulation"); the tooltip adds the model when live and the driver's description; accent marker when Grok is live, idle in the simulation; a link with `href` |
| `DateChip` | `today: string`, `short?` (`false`), `className?` | the pinned demo date |
| `StatusRows` | `rows: { label; value; title? }[]`, `className?` | ruled label/value rows |
| `Avatar` | `initials`, `className?` | initials in a circle (32px) |
| `Marker` / `MarkerTone` | `tone?: "accent" \| "ok" \| "warn" \| "info" \| "danger" \| "idle"` (`"accent"`), `pulse?`, `className?` | 6px square marker |
| `ShellContent` | `children`, `className?`, `innerClassName?` | the employee scroll container and content column |
| `useDismiss(ref, active, onDismiss)` | | outside press or Escape while `active` |
| `useScrollReset<T>()` | returns a ref | scrolls the element to the top on route change |
| `isActivePath(pathname, href, exact = false)` | returns `boolean` | the nav match rule |
| `NAV_GLIDE` | `Transition` | spring for the gliding indicators |
| `ShellTheme` | `"light" \| "dark"` | ignored compatibility type |

## Known issues

1. **Two `Marker` components with different tone names.** `shell/parts.tsx` uses `accent | ok | warn | info | danger | idle`;
   the domain `Marker` uses the kit `Tone` names (`slate`, `blue`, …). Pages should use the domain one.
2. **Toast tone names differ from the token names.** `ToastTone` is `success` / `warning` / `error` / `info`; the
   toasts map them straight onto `ok` / `warn` / `danger` / `info`, but the names do not match.
3. **`NavItem.countTone` doc says the default is `"info"`**, but `SidebarNav` falls back to `"warn"` (and `NavCount`
   itself to `"info"`).
4. **`open(prefill)` with the same text twice does not refill.** If the panel is open from `open("X")` and the user
   clears the box, a second `open("X")` changes nothing (the open key is unchanged).
5. **Unused hooks.** `data-shell-scroll` is set by both shells and `data-portal` twice (by `PortalProvider` and by each
   shell root); nothing in the app reads them. (`--shell-top` is used: the sticky side columns of client Home and To-do
   read it.)
6. **Ignored compatibility props** stay in the types: `theme` on `Sidebar` / `SidebarNav` / `UserMenu`, `tone` / `dark`
   on `Logo` / `ArborMark` / `Wordmark`, and the `ShellTheme` / `LogoTone` types.
