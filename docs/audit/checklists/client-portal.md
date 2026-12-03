# Client portal — functional inventory (regression checklist)

> Inventory written before the redesign, for the Dec 1, 2026 UI audit. It describes the interface as it was then, not
> as it is now.

Scope: routes `/client`, `/client/todo`, `/client/finances`, `/client/documents`, `/client/connect`.
Source roots (all under `frontend/src`): `app/client/**` and `components/client/**`.
Every file is a Client Component (`"use client"`). Line numbers refer to the files as they were when this was written.

Element ids: `CH-nn` home, `CT-nn` to-do, `CF-nn` finances, `CD-nn` documents, `CC-nn` connect.
"Toast" below means the kit toast from `useAction().run(..., { success })`; on failure `run` toasts the API error message
(with the optional `error` title) and resolves to `undefined`.

## 0. Shared wrappers

| File | Lines | What it does |
|---|---|---|
| `app/client/layout.tsx` | 13 | `<PortalProvider portal="client"><ClientShell>{children}</ClientShell></PortalProvider>`. Nothing else. |
| `app/client/error.tsx` | 7 | Route error boundary: `<RouteError portal="client" error={error} retry={retry} />` (props are `error`, `retry`). |

Shell behaviour the pages rely on (from `docs/FRONTEND_SHELL.md`): content area scrolls on its own (not the window), outer padding and
`max-w-7xl` come from the shell, the Ask Grok panel can take 25rem off the page width at `xl` (hence the heavy use of **container queries**
`@container` / `@3xl:` / `@4xl:` in this area rather than viewport breakpoints), and `useAssistant().open(prefill)` places text in the Grok input
without sending it.

Cross-route deep links that MUST keep working:

| Link | Produced by | Consumed by |
|---|---|---|
| `/client/todo#<approval id>` | Home to-do "Review" (CH-07), alerts (CH-05), document drawer (CD-22) | To-do page hash handling (CT section) |
| `/client/documents#<workflow id or doc id>` | Home "In progress" rows (CH-09), `ActivityFeed linkWorkflows="client"` (CH-12) | Documents page hash handling |
| `/client/finances#ar`, `/client/finances#ap` | Home KPI tiles (CH-03, CH-04) | Finances `useHashTab` |
| `/client/connect#<tab>` | setup steps / alerts (`step.link`, `alert.link` are API-supplied) | Connect page hash handling |

---

## 1. `/client` — Home

### 1.1 Files

| File | Lines | Role |
|---|---|---|
| `app/client/page.tsx` | 120 | Page: header, loading/error, grid of cards |
| `components/client/home/alerts.tsx` | 37 | `AlertsList` |
| `components/client/home/kpi-tiles.tsx` | 150 | `KpiTiles`, `KpiTilesSkeleton` (also reused by Finances overview tab) |
| `components/client/home/todos-card.tsx` | 132 | `TodosCard` |
| `components/client/home/in-progress-card.tsx` | 68 | `InProgressCard` |
| `components/client/home/monthly-chart.tsx` | 51 | `MonthlyChartCard` (also reused by Finances overview tab) |
| `components/client/home/work-completed-card.tsx` | 54 | `WorkCompletedCard` |
| `components/client/home/setup-checklist.tsx` | 86 | `SetupChecklist` |
| `components/client/home/contact-card.tsx` | 103 | `ContactCard` |
| `components/client/home/plain-english.tsx` | 45 | `PlainEnglishCard` |
| `components/client/home/grok-button.tsx` | 55 | `GrokButton` (shared violet "Ask Grok" button, reused across the portal) |

### 1.2 Data

- `useApi(() => clientApi.home(), { topics: ["workflows", "approvals", "finance", "documents", "messages", "activity"] })` — default `pollMs` (8000), no deps, `enabled` default, `keepPrevious` default. Uses `data` (as `home`), `error`, `loading`, `refresh`.
- `usePortal()` -> `user`, `client`, `meta`.
- No other fetches; every card is fed from the single `ClientHome` payload.

### 1.3 Page header (`page.tsx` 74-90)

- `eyebrow` = `meta.period_label`.
- `title` = `` `${greeting()}, ${name}` `` or just `greeting()` when no name. `greeting()` uses the **browser clock** (`new Date().getHours()`): `<5` "Good evening", `<12` "Good morning", `<18` "Good afternoon", else "Good evening".
- `name` = `firstName(business?.owner_name || user.name)`; `firstName` strips a leading `dr|mr|mrs|ms|mx` (optional dot, case-insensitive) and takes the first word. `business` = `home?.client ?? client` (portal client) so the title renders before data arrives.
- `subtitle` = `Here is where ${business.name} stands as of ${dateFull(asOf)}` or, with no business, `Here is where your business stands as of ${dateFull(asOf)}`; `asOf = home?.overview.as_of ?? meta.today`.

### 1.4 States

- Loading (`loading && !home`): `HomeSkeleton` = `KpiTilesSkeleton` (6 skeleton tiles, `role="status" aria-busy="true"`, sr-only "Loading your numbers…") + a `@container` 3-column grid (`@4xl:grid-cols-3`, left `@4xl:col-span-2`) with `Card`+`LoadingBlock` rows 4, 6 (left) and 4, 3 (right).
- Error (`error && !home`): `<ErrorState error={error} onRetry={() => void refresh()} />`.
- Data: `AlertsList`, `KpiTiles`, then `@container` grid `grid items-start gap-6 @4xl:grid-cols-3`; left column (`@4xl:col-span-2`, `min-w-0 space-y-6`): `TodosCard`, `InProgressCard`, `MonthlyChartCard`, `WorkCompletedCard`; right column: `SetupChecklist`, `ContactCard`, `PlainEnglishCard`.

### 1.5 Interactive elements

| ID | Element (label) | Where | Behaviour | Conditions / feedback |
|---|---|---|---|---|
| CH-01 | LinkButton "Upload a document" (icon `Upload`, primary) | header actions | navigates to `/client/documents` | always |
| CH-02 | `GrokButton` "Ask Grok" (outline violet, `Sparkles`) | header actions | `assistant.open(undefined)` — opens the Grok panel with no prefill | always |
| CH-03 | KPI tile "Owed to you" (whole tile is a link via `Stat href`) | `KpiTiles` | navigates to `/client/finances#ar` | always (no `onJump` on Home) |
| CH-04 | KPI tile "Bills to pay" (link tile) | `KpiTiles` | navigates to `/client/finances#ap` | always |
| CH-05 | LinkButton "View" (`aria-label="View: {alert.title}"`, secondary sm, `iconRight ArrowRight`) | each alert `Callout` action | navigates to `alert.link` (API-supplied path) | only when `alert.link` is truthy |
| CH-06 | LinkButton "See all" (ghost sm, `iconRight ArrowRight`) | `TodosCard` header action | `/client/todo` | always |
| CH-07 | LinkButton "Review" (`aria-label="Review: {approval.title}"`, primary sm, `iconRight ArrowRight`) | each to-do row | `/client/todo#${encodeURIComponent(approval.id)}` | one per item in `home.todos` |
| CH-08 | LinkButton "All documents" (ghost sm, `iconRight ChevronRight`) | `InProgressCard` header action | `/client/documents` | always |
| CH-09 | Workflow row (whole row is a `next/link`) | `InProgressCard` list | `/client/documents#${encodeURIComponent(wf.id)}` | one per `home.active_workflows` |
| CH-10 | LinkButton "Upload a document" (secondary sm, `Upload`) | `InProgressCard` empty state | `/client/documents` | only when `workflows.length === 0` |
| CH-11 | Bar chart hover / tap / arrow keys (tooltip per month) | `MonthlyChartCard` (`BarChart` domain component) | shows tooltip with all three series | built into `BarChart` |
| CH-12 | Activity feed workflow links | `WorkCompletedCard` (`ActivityFeed linkWorkflows="client"`) | each event with a workflow links to `/client/documents#{workflowId}` | built into `ActivityFeed`; `limit={10}`, `compact` |
| CH-13 | LinkButton "Start" (`aria-label="Start: {step.label}"`, primary sm, `iconRight ArrowRight`) | `SetupChecklist` row | navigates to `step.link` | only for steps with `!step.done && step.link` |
| CH-14 | Button "Mark done" (`aria-label="Mark done: {step.label}"`, secondary sm, `Check`) | `SetupChecklist` row | `clientApi.completeSetupStep(step.key)` via `run(..., { key: step.key })`; on success `onChanged()` (= home `refresh`) **and** `refreshSession()` | only when `!step.done`; `loading={isBusy(step.key)}`, `disabled={busy}` (any step busy disables all). Success toast: `"{step.label}" marked done` (label in straight double quotes) |
| CH-15 | Link row "Messages" (whole bordered row, `MessageSquare` icon, badge, chevron) | `ContactCard` | `/client/connect` | always |
| CH-16 | LinkButton "Add to calendar" (secondary sm, `CalendarPlus`, `download` attribute) | `ContactCard` > `MeetingBlock` | downloads `icsUrl("client", meeting.id)` = `${API_BASE}/api/meetings/{id}/ics?token=…` | only when there is an upcoming non-cancelled meeting |
| CH-17 | LinkButton "Reschedule or cancel" (ghost sm, `iconRight ChevronRight`) | `MeetingBlock` | `/client/connect` | same condition as CH-16 |
| CH-18 | LinkButton "Book a call" (secondary sm, `CalendarPlus`) | `ContactCard` no-meeting box | `/client/connect` | only when no upcoming meeting |
| CH-19 | `GrokButton` "Ask a follow-up" (sm, outline violet) | `PlainEnglishCard` footer | `assistant.open()` with no prefill | always |
| CH-20 | "Try again" in `ErrorState` | page | `refresh()` | only in error state |

### 1.6 Component detail

#### `alerts.tsx` — `AlertsList({ alerts })`
- Returns `null` when `alerts` is empty / missing.
- `<section aria-label="Alerts" className="space-y-2.5">`, one `Callout` per alert keyed by `alert.id`.
- Severity -> Callout tone: `critical -> danger`, `warning -> warning`, `info -> info`, `success -> success`, unknown -> `info`.
- `title={alert.title}`, body `alert.detail || null`.

#### `kpi-tiles.tsx` — `KpiTiles({ overview, onJump? })`
- `@container` > `grid grid-cols-2 gap-3 @3xl:grid-cols-3 sm:gap-4`. Six `Stat` tiles, each with `className="[&_.ui-label]:whitespace-normal"` (labels wrap on phones) and icon `className="hidden sm:block"`.
- Tiles, in order:
  1. "Cash in the bank" — value `moneyCompact(o.cash)`, icon `Landmark`; delta value `"$0"` when flat else `signedCompact(o.cash_change_30d)` (`+` prefix when positive), direction from `directionOf(cash_change_30d)` (flat when `|diff| < 0.005`); sub: `vs. 30 days ago · about {runway_months.toFixed(1)} months of runway` when `runway_months` is not null/undefined, else `vs. 30 days ago`.
  2. "Revenue this month" — `moneyCompact(o.revenue_mtd)`, `TrendingUp`; delta `relativeDelta(revenue_mtd, revenue_prior)` (uses `changePct`; **no delta chip** when `changePct` returns falsy); sub `vs. {money(revenue_prior, {cents:false})} last month`.
  3. "Profit this month" — `moneyCompact(o.net_income_mtd)`, `PiggyBank`; delta `relativeDelta(net_income_mtd, net_income_prior)`; sub `vs. {money(net_income_prior, {cents:false})} last month`.
  4. "Gross margin" — `pct(o.gross_margin)`, `Percent`; delta `pointsDelta`: `(current - prior) * 100`, flat when `< 0.05` -> `"0.0 pts"`, else `"+N.N pts"` / `"-N.N pts"`; sub `vs. {pct(gross_margin_prior)} last month`.
  5. "Owed to you" — `moneyCompact(o.ar_open)`, `HandCoins`, `href="/client/finances#ar"`; sub: when `o.ar_overdue > 0` a `<span className="font-medium text-rose-700">{money(ar_overdue)} overdue</span>`, else `"Nothing overdue"`. No delta.
  6. "Bills to pay" — `moneyCompact(o.ap_open)`, `Receipt`, `href="/client/finances#ap"`; sub: `{money(ap_due_7d)} due in the next 7 days` when `ap_due_7d > 0`, else `"Nothing due in the next 7 days"`. No delta.
- `Jump` wrapper: when `onJump` is passed (Finances overview), tiles 5 and 6 are wrapped in `<div className="contents" onClick={...}>` that calls `onJump("ar" | "ap")` **in addition to** the link navigation. Fragile: `display: contents` wrapper must not break the grid; the click bubbles from the link.
- `Stat` delta default colouring (up = emerald, down = rose) applies — note cash/profit/revenue rely on that default.
- `KpiTilesSkeleton`: same grid, 6 `ui-card ui-card-pad` boxes with three `Skeleton`s (`h-3 w-24`, `h-7 w-28`, `h-3 w-32`).

#### `todos-card.tsx` — `TodosCard({ todos, count, today })`
- `Card padded={false}` + `CardHeader inset`. Title "Needs your attention" plus `Badge tone="blue"` with `total = Math.max(count, todos.length)` when `total > 0`.
- Subtitle: `total > 0` -> "Nothing moves without your OK. These are waiting on you."; else "Approvals, questions and requests from your accounting team".
- Empty (`todos.length === 0`): `EmptyState` icon `CircleCheckBig`, title "You are all caught up", description "Nothing needs your sign-off right now. We will let you know the moment something does."
- Otherwise `ul.divide-y` of `TodoRow` keyed by `item.approval.id`; footer line "Showing the {todos.length} most urgent of {total}." only when `total > todos.length`.
- `TodoRow`: icon tile + label per `approval.kind` (falls back to `ClipboardCheck` / "Needs your OK" / slate tint):

  | kind | icon | label | tint classes |
  |---|---|---|---|
  | `payment_authorization` | `Banknote` | "Payment to authorize" | `bg-blue-50 text-blue-600 ring-blue-100` |
  | `transaction_explanation` | `CircleHelp` | "Question about a transaction" | `bg-amber-50 text-amber-600 ring-amber-100` |
  | `missing_document` | `FileUp` | "Document needed" | `bg-cyan-50 text-cyan-700 ring-cyan-100` |
  | `bank_change_verification` | `ShieldAlert` | "Bank details check" | `bg-rose-50 text-rose-600 ring-rose-100` |
  | `journal_entry_review` | `FileCheck` | "Entry to review" | `bg-amber-50 text-amber-600 ring-amber-100` |
  | `close_signoff` | `ClipboardCheck` | "Month-end sign-off" | `bg-emerald-50 text-emerald-600 ring-emerald-100` |
  | `learning_rule` | `Sparkles` | "Rule to approve" | `bg-violet-50 text-violet-600 ring-violet-100` |

  (Note: these labels differ from the To-do page's `kindMeta` labels, e.g. "Transaction to explain" there.)
- Row text: `approval.title`; meta line `{kind.label} · Requested by {approval.requested_by_label}` and, when `approval.due_date` is set, a due fragment from `dueState(due, today)` comparing `due.slice(0,10)` to `today` **as strings**: past -> `Was due {dateShort}` (`font-medium text-rose-700`), same day -> "Due today" (`font-medium text-amber-700`), future -> `Due {dateShort}` (`text-slate-500`).
- Right side: `<Money value={approval.amount}>` only when amount is not null/undefined; `<GuardrailBadge klass={approval.guardrail_class} compact />`; "Review" button (CH-07).
- Layout: stacked on phones (`flex-col`, right block gets `pl-12`), row at `sm`.

#### `in-progress-card.tsx` — `InProgressCard({ workflows })`
- `Card padded={false}`, `CardHeader inset title="In progress" subtitle="Work our team is doing for you right now"`.
- Empty: `EmptyState` icon `Workflow`, title "Nothing in progress", description "Upload a bill or receipt and you can follow it here, step by step, until it is paid and booked." + CH-10.
- Row (keyed `wf.id`): title (`truncate`, `title={wf.title}`), `{wf.type_label} · updated {timeAgo(wf.updated_at)}`, `Money` when `wf.amount` not null/undefined, `<StatusChip kind="workflow" status={wf.status} viewer="client" />`, chevron, and `<WorkflowStepper steps={wf.steps} compact viewer="client" className="mt-2.5" />` **inside the link**.

#### `monthly-chart.tsx` — `MonthlyChartCard({ overview, height = 240 })`
- Hard-coded series colours: Revenue `#2563eb`, Costs `#94a3b8`, Profit `#10b981`.
- Title: `Last {n} months` when `months.length > 0 && months.length !== 6`, else "Last 6 months". Subtitle "Revenue, costs and profit for each month". Icon `ChartColumn`.
- Header action (only when `cash.length > 1`): wrapper `title="Cash in the bank at the end of each month"`, label "Cash at month end", value `money(lastCash, {cents:false})`, `<Sparkline values={cash} width={88} height={30} ariaLabel="Cash at the end of each month" />` (default colour = `var(--accent)`).
- `<BarChart height={height} format={moneyCompact} ariaLabel="Revenue, costs and profit by month" data=…>` with series keys `revenue` / `costs` (`m.cogs + m.expenses`) / `profit` (`m.net_income`), labels "Revenue", "Costs", "Profit". Empty data -> BarChart's own "No data to chart yet" box.

#### `work-completed-card.tsx` — `WorkCompletedCard({ events, stats })`
- `CardHeader title="Work completed for you" subtitle="What your accounting team and its AI assistants handled in the last 30 days" icon={<ListChecks />}`.
- `@container` > `grid grid-cols-2 gap-2.5 @2xl:grid-cols-4` of four `MiniStat`s: "Documents processed" (`FileCheck`, `stats.documents_processed_30d`), "Transactions categorized" (`ListChecks`, `transactions_categorized_30d`), "Hours saved" (`Clock`, `hours_saved_30d`), "Handled automatically" (`Zap`, `pct(stats.auto_rate, 0)`). `count()` = `toLocaleString("en-US", {maximumFractionDigits: 1})`, or "—" when not finite.
- `<ActivityFeed events={events} compact limit={10} linkWorkflows="client" emptyText="Nothing to report yet. As soon as we process something for you it shows up here." />`.

#### `setup-checklist.tsx` — `SetupChecklist({ steps, onChanged })`
- Returns `null` when `steps.length === 0` **or every step is done** (card disappears).
- `CardHeader title="Finish setting up" subtitle="{done} of {total} steps done" icon={<Rocket />}`; `<ProgressBar value={done/total} label="{done} of {total} setup steps done" className="mb-4" />`.
- Each step (keyed `step.key`): done -> `CircleCheckBig` emerald, label `text-slate-500 line-through`, sr-only " (done)", row `border-slate-100 bg-slate-50/60`; not done -> `CircleDashed` slate, label `font-medium text-slate-900`, sr-only " (not done yet)", plus the CH-13 / CH-14 buttons indented `pl-[1.625rem]`.
- The page passes `steps={home.client.setup ?? []}`.

#### `contact-card.tsx` — `ContactCard({ client, meeting, unread })`
- `CardHeader title="Your accounting team" subtitle="A real person is always one message away" icon={<UserRound />}`.
- `<BotAvatar bot={client.controller_name} size="md" actorType="employee" />` + `client.controller_name` + `client.controller_title`.
- Messages row badge: `unread > 0` -> `<Badge tone="blue" dot>{unread} unread</Badge>`, else `<Badge tone="slate">No new messages</Badge>`.
- `upcoming = meeting && meeting.status !== "cancelled" ? meeting : null`.
  - With meeting (`MeetingBlock`): label "Next meeting" (`CalendarClock`), `meeting.title`, `{dateFull(start)} · {timeOnly(start)} – {timeOnly(end)}`, `With {meeting.with_name}` + ` · {meeting.topic}` when topic set; CH-16, CH-17.
  - Without: dashed box, "Next meeting", "Nothing on the calendar. Pick a time to walk through your numbers with {client.controller_name}.", CH-18.

#### `plain-english.tsx` — `PlainEnglishCard({ overview })`
- One-off styling: `Card className="border-violet-200/80 bg-gradient-to-b from-violet-50/60 to-white"`, violet icon tile (`bg-violet-100 text-violet-700`), violet `Sparkles` bullets (`text-violet-500`), footer `border-t border-violet-100`.
- Heading "In plain English", sub "What your numbers say for {overview.period_label}".
- `bullets = overview.plain_english` filtered for non-blank lines (keyed by **index**). Empty -> dashed box: "There is not enough activity this month to summarize yet. Upload a bill or connect an account and this will fill in."
- Footer: CH-19 + "Grok answers from your own books."

#### `grok-button.tsx` — `GrokButton({ prefill?, children = "Ask Grok", size = "md", solid = false, block?, before?, className?, title? })`
- Always violet regardless of portal accent. `SOLID` = `border-violet-600 bg-violet-600 text-white hover:border-violet-700 hover:bg-violet-700 focus-visible:outline-violet-500`; `SOFT` = `border-violet-200 bg-white text-violet-700 hover:border-violet-400 hover:bg-violet-50 focus-visible:outline-violet-500`. Kit variant `primary` when `solid`, else `outline`. Icon `Sparkles`.
- `onClick`: `before?.()` first (used elsewhere to close a drawer/modal that would cover the panel), then `assistant.open(prefill)`.

### 1.7 Fragile points (Home)
- Greeting depends on the browser's local hour, not `meta.today`.
- Due-date comparison in `TodosCard` is a string comparison of `YYYY-MM-DD` slices against `meta.today`.
- Three nested `@container` contexts (page grid `@4xl`, KPI grid `@3xl`, mini-stats `@2xl`); these respond to the Grok panel opening.
- `SetupChecklist` success refreshes both the home payload and the portal session (sidebar / other pages read `client.setup`).
- `encodeURIComponent` on ids in hash links; consumers decode (see `useHash`).
- "Add to calendar" is a plain `<a download>` to the API with the session token in the query string.

---

## 2. `/client/todo` — To-do

### 2.1 Files

| File | Lines | Role |
|---|---|---|
| `app/client/todo/page.tsx` | 225 | Page: data, tabs, hash deep-link, master/detail layout, optimistic move to Done |
| `components/client/todo/TodoList.tsx` | 134 | Left list (pending / done modes) |
| `components/client/todo/TodoDetail.tsx` | 69 | Right panel header + per-kind body switch |
| `components/client/todo/PaymentAuthorization.tsx` | 174 | Body for `payment_authorization`; exports `paymentHeadline` |
| `components/client/todo/TransactionExplanation.tsx` | 158 | Body for `transaction_explanation` |
| `components/client/todo/MissingDocument.tsx` | 114 | Body for `missing_document` (uses `documents/FileDropzone`) |
| `components/client/todo/GenericDecision.tsx` | 121 | Body for every other kind |
| `components/client/todo/parts.tsx` | 198 | `Section`, `ActionBar`, `DuePill`, `WhoChecked`, `ImpactNote`, `TxnCard`, `BillSummary`, `DecisionBanner` |
| `components/client/todo/helpers.ts` | 146 | `kindMeta`, `paymentFacts`, `formatMethod`, `daysUntil`, `dueInfo`, `outcomeOf` |
| `components/client/todo/useDecide.ts` | 34 | `useDecide(approvalId, onDecided)` |
| `components/client/documents/useHash.ts` | 38 | `useHash()` (shared with Documents; see section 4) |

### 2.2 Data

- `useApi(() => clientApi.todos(), { topics: ["approvals", "workflows", "documents"] })` — default polling; uses `data`, `error`, `loading`, `refreshing`, `refresh`, `setData`. `TodoList = { pending: TodoItem[]; completed: TodoItem[] }`.
- Mutations: `clientApi.decideTodo(approvalId, DecisionInput)` (via `useDecide`), `clientApi.uploadForTodo(approvalId, file)` (MissingDocument).
- `usePortal().meta` (`period_label`, `today`), `useAssistant()`.

### 2.3 Page state and hash handling (`page.tsx`)

- State: `tab: "todo" | "done"` (default `"todo"`), `picked: string | null`, `appliedHash: string` (hash value already consumed). Refs: `listRef`, `detailRef`, `revealNext` (boolean ref).
- `hash = useHash()` (decoded `location.hash` without `#`).
- **Render-phase state sync** (lines 40-53): when `data` is loaded and `hash !== appliedHash`:
  - empty hash -> just mark applied;
  - id found in `pending` -> `setTab("todo")`, `setPicked(hash)`, mark applied;
  - id found in `completed` -> `setTab("done")`, `setPicked(hash)`, mark applied;
  - found in neither -> **not** marked applied, so it is retried on every data refresh (the item may appear later).
- `items = tab === "todo" ? pending : completed`; `selected = items.find(id === picked) ?? items[0] ?? null` (first item auto-selected).
- Effect `[selectedId, hash]`: if `revealNext.current || selectedId === hash`, and the layout is stacked (`detail.top - list.top > 8` px), `detail.scrollIntoView({ behavior: "smooth", block: "start" })`. The detail wrapper has `scroll-mt-4`.
- `select(id)`: sets `revealNext`, `setAppliedHash(hash)` (dismisses the deep link), `setPicked(id)`; when the same id is tapped again it scrolls immediately (the effect would not re-run).
- `changeTab(id)`: `setAppliedHash(hash)`, `setTab(id === "done" ? "done" : "todo")`, `setPicked(null)`.
- `handleDecided(updated)` (passed down as `onDecided`):
  - missing data / malformed result -> `refresh()` only;
  - `updated.approval.status === "pending"` (e.g. upload that leaves it open) -> replace the item in `pending` via `setData`;
  - otherwise -> remove from `pending`, prepend to `completed` (dedup by id), select the item that takes its index (`rest[index] ?? rest[index-1] ?? null`), set `revealNext`, mark hash applied;
  - always followed by `refresh()`.
- Layout constant: `grid gap-4 @4xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] @4xl:items-start` inside `@container`. List wrapper: `@4xl:sticky @4xl:top-0 @4xl:max-h-[calc(100dvh-7rem)] @4xl:overflow-y-auto @4xl:pb-1`.
- `<TodoDetail key={selected.approval.id} …>` — the **key resets all form/dialog state** when the selection changes. Must stay.

### 2.4 Page states

- Header (always): eyebrow `meta.period_label`, title "To-do", subtitle "The short list of things only you can decide: payments to authorize, transactions to explain and documents we are missing. Everything else is handled for you."
- `!data`: `error && !loading` -> `ErrorState` with retry; otherwise two `Card`s with `LoadingBlock rows={5}` and `rows={9}` in the same layout grid.
- Tabs (`label="To-do lists"`, `className="mb-4"`): "To do" (`ListChecks`, `count: pending.length` — shows 0), "Done" (`History`, count `completed.length` or `null` when 0).
- `items.length === 0` on "To do": `EmptyState` icon `CircleCheck` (`text-emerald-600`), title "You are all caught up - nothing needs you right now.", description "When a payment needs your authorization or we have a question about a transaction, it shows up here.", actions CT-05, CT-06.
- `items.length === 0` on "Done": `EmptyState` icon `History`, title "Nothing decided yet", description "Payments you authorize and questions you answer are kept here, with who decided and when.", action CT-07.

### 2.5 Interactive elements

| ID | Element (label) | Where | Behaviour | Conditions / feedback |
|---|---|---|---|---|
| CT-01 | IconButton `label="Refresh"` (outline, `RefreshCw`) | header | `refresh()` | `loading={refreshing}` |
| CT-02 | Button "Ask Grok" (secondary, `Sparkles` with `text-violet-600`) | header | `assistant.open("What needs my attention today, and why?")` | always. Note: NOT the shared `GrokButton` |
| CT-03 | Tab "To do" | Tabs | `changeTab("todo")` | count badge = `pending.length` |
| CT-04 | Tab "Done" | Tabs | `changeTab("done")` | count hidden when 0 |
| CT-05 | LinkButton "Upload a document" (secondary) | empty "To do" state | `/client/documents` | pending empty |
| CT-06 | Button "See what you decided" (ghost, `History`) | empty "To do" state | `changeTab("done")` | only when `completed.length > 0` |
| CT-07 | Button "Go to your to-dos" (secondary, `ListChecks`) | empty "Done" state | `changeTab("todo")` | only when `pending.length > 0` |
| CT-08 | List row button (title = `approval.title`; `aria-current="true"` when selected) | `TodoList` | `onSelect(approval.id)` -> `select()` | one per item; selected row `bg-accent-soft` + 3px accent left bar + `text-accent-strong` title |
| CT-09 | Deep link `#<approval id>` | URL | selects item and switches tab (see 2.3), scrolls detail into view when stacked | waits until the id appears in data |
| CT-10 | Button "Authorize payment" (primary, `Check`) | PaymentAuthorization action bar | opens approve ConfirmDialog (CT-11) | `!readOnly && allowed_decisions.includes("approve")`; `disabled={busy}` |
| CT-11 | ConfirmDialog "Authorize this payment?" — confirm "Authorize payment" | PaymentAuthorization | `decideTodo(id, { decision: "approve" })` | description "Your authorization covers exactly this payee, amount and bank account. If any of them changes, we ask you again."; body restates Payee / Amount / To account ending / From / Payment date + "This demo simulates the payment - no real money moves."; no note field. Toast "Payment authorized". On failure the dialog stays open showing the error message |
| CT-12 | Button "Decline" (outline, `X`) | PaymentAuthorization action bar | opens reject dialog (CT-13) | `!readOnly && allowed.includes("reject")`; `disabled={busy}` |
| CT-13 | ConfirmDialog "Decline this payment?" (`tone="danger"`) — confirm "Decline payment" | PaymentAuthorization | `decideTodo(id, { decision: "reject", note })` | description `{money(amount)} to {payee}` (or `The payment to {payee}`) + " will not be sent. Your accountant sees your reason and follows up."; `noteLabel="Why are you declining?"`, `notePlaceholder="For example: wrong amount, already paid, or I want to talk to the vendor first"`, `noteRequired`. Toast "Payment declined" |
| CT-14 | Quick-answer chips (`role="radio"` inside `role="radiogroup" aria-label="Quick answers"`), label = `option.label` | TransactionExplanation | toggles `optionId` (click the selected chip again to clear) | only when `canExplain` and `approval.options.length > 0`; `disabled={busy}`; selected = accent fill + `Check` icon |
| CT-15 | Textarea (Field label "Add details (optional if you picked an option)" when options exist, else "Tell us what this was"; hint "A sentence is plenty. We use it to book this correctly and to recognize it next time."; placeholder "For example: an equipment lease payment, a customer refund, or a personal expense"; `rows={3}`) | TransactionExplanation | sets `text` | only when `canExplain`; `disabled={busy}` |
| CT-16 | Keyboard: Cmd/Ctrl+Enter in the textarea | TransactionExplanation | `send()` | no-op unless `ready && !busy` |
| CT-17 | Button "Send explanation" (primary, `Send`) | TransactionExplanation action bar | `decideTodo(id, { decision: "approve", option_id?, explanation? })` (`option_id` only when a chip is selected, `explanation` only when trimmed text is non-empty) | `canExplain`; `loading={sending}`, `disabled={!ready || busy}` where `ready = optionId || trimmed text`. Toast "Explanation sent - thank you". On failure the form keeps its contents (error toasted, rejection swallowed). Helper text "Pick a quick answer or type a few words to continue." shown while `!ready` |
| CT-18 | Button "I do not recognize this" (outline) | TransactionExplanation action bar | opens CT-19 | `!readOnly && allowed.includes("reject")`; `disabled={busy}` |
| CT-19 | ConfirmDialog "You do not recognize this transaction?" (`tone="danger"`) — confirm "Yes, flag it" | TransactionExplanation | `decideTodo(id, { decision: "reject", note: "Client does not recognize this transaction" })` (fixed note, no note field) | description "We flag it for your accountant right away so it can be checked with the bank. Nothing is booked until that is settled." Toast "Flagged for your accountant" |
| CT-20 | `FileDropzone compact` (title "Drag the document here", busy label "Sending to Document Intelligence") — click-to-browse, drag and drop, file input | MissingDocument "Send the document" | `clientApi.uploadForTodo(approval.id, file)`; `onSuccess: onDecided` | shown when `!readOnly` (regardless of allowed decisions); `busy={upload.busy}`, `disabled={deciding}`. Toast "Document sent - thank you"; failure toast title "Upload failed". See FileDropzone in section 4 for validation |
| CT-21 | Button "I do not have it" (outline) | MissingDocument action bar | opens CT-22 | `!readOnly && allowed.includes("reject")`; `disabled={upload.busy || deciding}`; helper "No document? Tell us why and your accountant takes it from there." |
| CT-22 | ConfirmDialog "You do not have this document?" — confirm "Send note" | MissingDocument | `decideTodo(id, { decision: "reject", note })` | description "Add a short note so your accountant knows how to treat it - for example where the purchase was made or who might have the receipt."; `noteLabel="What should we know?"`, `notePlaceholder="For example: paid in cash at the market, no receipt was given"`, `noteRequired`. Toast "Thanks - your accountant has your note" |
| CT-23 | Button "Approve" (primary, `Check`) | GenericDecision action bar | opens CT-24 | `!readOnly && allowed.includes("approve")`; `disabled={busy}` |
| CT-24 | ConfirmDialog "Approve this?" — confirm "Approve" | GenericDecision | `decideTodo(id, note ? { decision: "approve", note } : { decision: "approve" })` | description `approval.action?.description || approval.title`; optional note (`noteLabel="Add a note"`). Toast "Approved" |
| CT-25 | Button "Decline" (outline, `X`) | GenericDecision | opens CT-26 | `allowed.includes("reject")`; `disabled={busy}` |
| CT-26 | ConfirmDialog "Decline this?" (`tone="danger"`) — confirm "Decline" | GenericDecision | `decideTodo(id, { decision: "reject", note })` | description "Nothing is done without your approval. Your accountant sees your reason and follows up."; `noteLabel="Why are you declining?"`, `noteRequired`. Toast "Declined" |
| CT-27 | Button "Send back with a question" (ghost, `Undo2`) | GenericDecision | opens CT-28 | `allowed.includes("return")`; `disabled={busy}` |
| CT-28 | ConfirmDialog "Send this back?" — confirm "Send back" | GenericDecision | `decideTodo(id, { decision: "return", note })` | description "It returns to the firm with your question. You will see it here again once it is answered."; `noteLabel="Your question"`, `noteRequired`. Toast "Sent back to the firm" |
| CT-29 | `DocumentPreview` "Open in new tab" (domain component) | PaymentAuthorization ("The invoice"), MissingDocument read-only ("What you sent"), GenericDecision ("Related document") | opens `fileUrl("client", doc.id)` | whenever `item.document` is present (see per-kind rules) |
| CT-30 | "Try again" in `ErrorState` | page | `refresh()` | first-load error only |

All ConfirmDialogs also have the kit's Cancel / close / Esc / backdrop behaviours and close themselves on success; `decide` **throws** on failure so the dialog stays open and shows the reason (`error.message`, or "That did not go through. Please try again.").

### 2.6 Component detail

#### `TodoList.tsx`
- `Card padded={false} className="overflow-hidden"`; `<ul aria-label="Things to do" | "Completed items">`; rows keyed `approval.id`.
- Icon tile: `kindMeta(kind).tint` in pending mode; in done mode always `bg-slate-100 text-slate-500 ring-slate-200`. `title={meta.label}` + sr-only label.
- Title `line-clamp-2 break-words`.
- Pending meta: `from {approval.requested_by_label}` and, when `due = approval.due_date ?? bill?.due_date`, `· Due {dateShort(due)}` coloured by `dueInfo(bill ? bill.days_until_due : daysUntil(due, today))` tone (`rose` = `font-medium text-rose-700`, `amber` = `font-medium text-amber-700`, `slate` = `text-slate-500`), with `title={info.text}` tooltip ("3 days overdue", "Due today", "Due tomorrow", "Due in N days").
- Done meta: `{decided_by} · {dateTime(decided_at)}` (either may be missing) or "Closed" when both missing; then `decision_note` in curly quotes (`line-clamp-2`) when present.
- Right column: `Money` when amount not null/undefined; pending -> `<GuardrailBadge compact />`; done -> `<StatusChip kind="approval" status={approval.status} />`. Chevron hidden below `sm`.

#### `TodoDetail.tsx`
- `Card padded={false} className="@container"` (the per-kind bodies use `@3xl:` against this container).
- Header: kind tile + `ui-label` kind label (`kindMeta`), `<GuardrailBadge klass={approval.guardrail_class} />` (full), and when `readOnly` (`status !== "pending"`) `<StatusChip kind="approval" status={approval.status} />`.
- Headline: `paymentHeadline(item)` when kind is `payment_authorization` and pending — `Authorize payment[ of {money(amount)}][ to {payee}]`; otherwise `approval.title`.
- Amount (`Money`, top right) only when `(readOnly || !isPayment)` and amount not null/undefined.
- Meta row: "Asked by" + `<ActorChip actor={approval.requested_by} label={approval.requested_by_label} />`, `· {timeAgo(requested_at)}` (tooltip = raw timestamp) when set, `· {approval.id}` in mono when set.
- Body: `DecisionBanner` when read-only, then switch on kind: `payment_authorization` -> `PaymentAuthorization`; `transaction_explanation` -> `TransactionExplanation`; `missing_document` -> `MissingDocument`; anything else (`bank_change_verification`, `journal_entry_review`, `close_signoff`, `learning_rule`, unknown) -> `GenericDecision`.

#### `helpers.ts`
- `kindMeta`: `payment_authorization` "Payment to authorize" `Banknote` `bg-blue-50 text-blue-600 ring-blue-200`; `transaction_explanation` "Transaction to explain" `CircleQuestionMark` `bg-amber-50 text-amber-600 ring-amber-200`; `missing_document` "Document needed" `FileUp` `bg-cyan-50 text-cyan-700 ring-cyan-200`; fallback `titleCase(kind) || "Decision"`, `ClipboardCheck`, `bg-slate-100 text-slate-600 ring-slate-200`.
- `paymentFacts(item)` reads `approval.action.payload` first, bill second:
  - `payee`: payload `payee | payee_name | vendor_name | vendor` -> `bill.vendor_name`
  - `amount`: `approval.amount` -> payload `amount` -> `bill.amount`
  - `toLast4`: payload `bank_last4 | payee_bank_last4 | to_bank_last4 | remit_to_bank_last4 | remit_bank_last4`
  - `from`: payload `from_account | pay_from | source_account | funding_account | from`
  - `method`: payload `method | payment_method` -> `bill.payment_method`, formatted by `formatMethod` (<= 4 chars upper-cased e.g. "ACH", otherwise `titleCase`)
  - `payDate`: payload `pay_date | payment_date | scheduled_date`
- `daysUntil(dateIso, todayIso)`: whole days between the `YYYY-MM-DD` slices (rounded), null when either is missing.
- `dueInfo(days)`: `<0` `"{n} day(s) overdue"` rose; `0` "Due today" amber; `1` "Due tomorrow" amber; `<=7` "Due in N days" amber; else "Due in N days" slate.
- `outcomeOf(approval)` (DecisionBanner title / tone):

  | status | payment_authorization | transaction_explanation | missing_document | other | tone |
  |---|---|---|---|---|---|
  | `approved` | "Payment authorized" | "Explanation sent" | "Document received" | "Approved" | success |
  | `corrected` | "Approved with a correction" (all kinds) | | | | success |
  | `rejected` | "Payment declined" | "Marked as not recognized" | "Marked as not available" | "Declined" | warning |
  | `returned` | "Sent back with a note" | | | | info |
  | `superseded` | "Replaced by a newer request" | | | | info |
  | anything else | `titleCase(status)` | | | | info |

#### `parts.tsx`
- `Section({ title, children, aside?, className? })`: `ui-label` h3 + optional aside.
- `ActionBar`: `flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:flex-wrap sm:items-center` (buttons stack full width on phones).
- `DuePill({ days })`: `Badge tone={info.tone}` with `dueInfo` text; nothing when days is null.
- `WhoChecked({ approval, title = "Who checked this" })`: nothing when no evidence and no recommendation. Evidence list (keys `${type}-${id ?? index}-${index}`) with icon per `Evidence.type`: `document FileText`, `journal_entry BookOpen`, `bank_txn Landmark`, `rule Sparkles`, `report ChartLine`, `note StickyNote`, `vendor Store`, `bill Receipt`, fallback `StickyNote`; shows `item.label` and optional `item.detail`. Recommendation -> `Callout tone="ai" title="Recommendation from {requested_by_label || "the firm"}"`.
- `ImpactNote({ approval, title = "What happens next" })`: nothing when `!approval.impact`.
- `TxnCard({ txn })`: `moneyIn = txn.amount > 0`; icon `ArrowDownLeft` (emerald tile `bg-emerald-50 text-emerald-600 ring-emerald-200`) / `ArrowUpRight` (white/slate tile); `txn.description` in mono; `{dateLong(txn.date)} · {txn.account}`; `<Money value={txn.amount} colored />`; caption "Money in" / "Money out"; when `txn.explanation`: "Explanation on file" + text.
- `BillSummary({ bill })`: vendor name + `<StatusChip kind="bill" status={bill.status} />` (default viewer -> "Needs your OK" wording) + `KeyValue columns={2}`: Amount, Invoice number, Invoice date, Due date.
- `DecisionBanner({ approval })`: `Callout tone={outcome.tone} title={outcome.title}`; line `By {decided_by} · {dateTime(decided_at)}`; "Note: {decision_note}"; when neither -> "This item is closed. Nothing more is needed from you."

#### `PaymentAuthorization.tsx`
- Layout: `grid gap-5`, two columns `@3xl:grid-cols-2 @3xl:items-start` **only when `doc` exists**; invoice section `@3xl:sticky @3xl:top-4`, preview `h-[30rem] @3xl:h-[36rem]`, `key={doc.id}`.
- `approval.summary` paragraph when present.
- "Payment details" `KeyValue columns={2}` rows, in order and conditionally: "Invoice number", "Invoice date" (only with `bill`); "Due date" (`bill?.due_date ?? approval.due_date`, with `DuePill` only while pending; days = `bill.days_until_due` or `daysUntil(approval.due_date, meta.today)`); "Pays from" (when `facts.from`); "Pays to" (`payee` or "the vendor", plus ` · account ending ••{last4}` when known); "Payment method" (when known); "Payment date" (when known); "Amount"; "What it is for" (when `bill.description`).
- "How we booked it" (icon `BookOpen`) when `item.booked_as ?? bill?.category_name`.
- `WhoChecked` (default title), `ImpactNote title="What happens when you authorize"`.
- `approval.policy` -> "Why this comes to you: {policy}".
- Always: `Callout tone="info"` with `ShieldCheck` icon: "You authorize every payment. Nothing leaves your account without you. This demo simulates the payment - no real money moves."
- Action bar (CT-10, CT-12) only when at least one is allowed.

#### `TransactionExplanation.tsx`
- "The bank transaction" (`TxnCard`) when `txn`.
- "What we need to know": `CircleQuestionMark` amber + `approval.summary || "What was this transaction for?"`.
- Quick answers + textarea only when `canExplain` (`!readOnly && allowed.includes("approve")`).
- While pending and `approval.recommendation`: `Callout tone="ai" title="Best guess from {requested_by_label || "the firm"}"`; `WhoChecked title="What we looked at"` is then given the approval with `recommendation: ""` (evidence only). When read-only, `WhoChecked` gets the full approval (shows "Recommendation from …").
- `ImpactNote` default title.
- `sending` local state drives the button spinner; `busy` (from `useDecide`) disables inputs.

#### `MissingDocument.tsx`
- "What we need": `FileText` cyan + `approval.summary || "Please send the document that goes with this item."`
- "The transaction it belongs to" (`TxnCard`) when `txn`; "The bill it belongs to" (`BillSummary`) when `bill`.
- `doc && !readOnly` -> `Callout tone="success" title="We received a file for this"`: "{doc.filename} is with the bots now. You can send a different file below if that was the wrong one."
- "Send the document" dropzone when `!readOnly`.
- `WhoChecked title="Why we are asking"`, `ImpactNote`.
- `doc && readOnly` -> "What you sent" `DocumentPreview className="h-[30rem]" key={doc.id}`.

#### `GenericDecision.tsx`
- `approval.summary`; "What you are approving" box when `approval.action?.description`; "Related bill" (`BillSummary`); "Related bank transaction" (`TxnCard`); `WhoChecked`; `ImpactNote`; "Why this comes to you: {policy}"; "Related document" `DocumentPreview h-[30rem]`.
- `allowed = readOnly ? [] : approval.allowed_decisions ?? []`. Action bar only when any of approve / reject / return is allowed.

#### `useDecide.ts`
- `decide(input, successToast)`: `run(() => clientApi.decideTodo(approvalId, input), { success, onSuccess: onDecided, onError })`; throws `Error(reason || "That did not go through. Please try again.")` when `run` returned `undefined`.

### 2.7 Fragile points (To-do)
- State is set during render for the hash sync; `appliedHash` guards against loops. Any manual selection or tab change marks the current hash as applied so polling does not yank the selection back.
- Optimistic `setData` after a decision, followed by `refresh()`; selection moves to the neighbouring item.
- Scroll-into-view only when stacked, measured with `getBoundingClientRect` (8px threshold); the scroll container is the shell content area.
- `key={selected.approval.id}` on `TodoDetail`, `key={doc.id}` on every `DocumentPreview`.
- `useHash` (see section 4) listens to `hashchange`, `popstate` and a 400 ms timer — in-app `Link` navigations to the same route with a new hash must still update the selection.
- Sticky list column with its own scroll (`max-h-[calc(100dvh-7rem)]`).
- Two different kind-label maps (Home card vs. To-do `kindMeta`).

---

## 3. `/client/finances` — Finances

### 3.1 Files

| File | Lines | Role |
|---|---|---|
| `app/client/finances/page.tsx` | 126 | Page: hash-driven tabs, period picker, per-tab Grok prompt |
| `components/client/finances/use-hash-tab.ts` | 75 | `useHashTab(ids, fallback)` -> `[tab, setTab, ready]` |
| `components/client/finances/overview-tab.tsx` | 257 | `OverviewTab` (+ `CloseCard`, `MonthNumbers`, `ClosedDetails`, `OpenDetails`) |
| `components/client/finances/pnl-tab.tsx` | 180 | `PnlTab` (+ `HowToRead`) |
| `components/client/finances/balance-sheet-tab.tsx` | 145 | `BalanceSheetTab` (+ `Pillar`, `Operator`) |
| `components/client/finances/cash-flow-tab.tsx` | 198 | `CashFlowTab` (+ `CashBridge`, `Breakdown`) |
| `components/client/finances/receivables-tab.tsx` | 166 | `ReceivablesTab` |
| `components/client/finances/payables-tab.tsx` | 207 | `PayablesTab` |
| `components/client/finances/ledger-drawer.tsx` | 211 | `LedgerDrawer` (account drill-down) |
| `components/client/finances/document-modal.tsx` | 98 | `DocumentModal` (source document) |
| `components/client/finances/export.ts` | 152 | CSV builders (`slug`, `exportPnl`, `exportBalanceSheet`, `exportCashFlow`, `exportReceivables`, `exportPayables`, `exportLedger`) |
| reused from home | — | `GrokButton`, `KpiTiles`, `KpiTilesSkeleton`, `MonthlyChartCard`, `PlainEnglishCard` |

### 3.2 Data sources

| Where | Call | useApi options |
|---|---|---|
| page | `clientApi.periods()` | `{ topics: ["finance", "workflows"] }` |
| OverviewTab | `clientApi.overview()` | `{ topics: ["finance"] }` |
| OverviewTab > CloseCard | `clientApi.closePackage(period)` | `{ deps: [period], topics: ["finance", "workflows", "approvals"], keepPrevious: false }` (result may legitimately be `null`; `ready = data !== undefined`) |
| OverviewTab > MonthNumbers | `clientApi.pnl(period)` | `{ deps: [period], topics: ["finance"] }` |
| PnlTab | `clientApi.pnl(period)` | `{ deps: [period], topics: ["finance"] }` |
| BalanceSheetTab | `clientApi.balanceSheet(asOf)` where `asOf = period ? periodEnd(period) : undefined` | `{ deps: [asOf], topics: ["finance"] }` |
| CashFlowTab | `clientApi.cashFlow(period)` | `{ deps: [period], topics: ["finance"] }` |
| ReceivablesTab | `clientApi.ar()` | `{ topics: ["finance"] }` |
| PayablesTab | `clientApi.ap()` | `{ topics: ["finance", "workflows", "approvals"] }` |
| LedgerDrawer | `clientApi.accountLedger(code, period)` | `{ deps: [code, period], enabled: !!target, topics: ["finance"], keepPrevious: false }` |
| DocumentModal > DocumentBody | `clientApi.document(id)` | `{ deps: [id], topics: ["documents"], pollMs: 0, keepPrevious: false }` (mounted only while the modal is open) |

All others use the default 8 s poll. No mutations on this route (read-only + CSV export + Grok prefill + navigation).

### 3.3 Page (`page.tsx`)

- Tabs (`Tabs label="Finance views"`), ids and labels: `overview` "Overview", `pnl` "Profit & loss", `balance-sheet` "Balance sheet", `cash-flow` "Cash flow", `ar` "Owed to you", `ap` "Bills to pay". No counts.
- `[tab, setTab, tabReady] = useHashTab(TAB_IDS, "overview")`.
- Period: `picked` state (`string | null`); `list = periods.data ?? []` (newest first); `info = list.find(p.period === picked) ?? list[0]`; `period = info?.period` (may be `undefined` — the API then uses the current period); `label = info?.label ?? formatPeriod(period ?? meta.period)`.
- Period picker shown only on `overview`, `pnl`, `balance-sheet`, `cash-flow` (`PERIOD_TABS`).
- Panel wrapper: `<div role="tabpanel" aria-label={current tab label}>`.
- Panel content: while `!tabReady || (showPeriod && periods.loading)` -> `Card` + `LoadingBlock rows={8}` (so a deep link never loads the default tab first, and period tabs wait for the period list); else the tab component. If periods fail to load, the tabs still render with `period = undefined`.
- Header: title "Finances", subtitle "Your numbers in plain English. Click any line of a statement to see the transactions behind it." No eyebrow.

### 3.4 Interactive elements

| ID | Element (label) | Where | Behaviour | Conditions / feedback |
|---|---|---|---|---|
| CF-01 | Tab "Overview" | page Tabs | `setTab("overview")` -> `history.replaceState` to `#overview` | — |
| CF-02 | Tab "Profit & loss" | page Tabs | `#pnl` | — |
| CF-03 | Tab "Balance sheet" | page Tabs | `#balance-sheet` | — |
| CF-04 | Tab "Cash flow" | page Tabs | `#cash-flow` | — |
| CF-05 | Tab "Owed to you" | page Tabs | `#ar` | — |
| CF-06 | Tab "Bills to pay" | page Tabs | `#ap` | — |
| CF-07 | Hash deep link / Back / Forward (`#overview|pnl|balance-sheet|cash-flow|ar|ap`) | URL | selects the tab; unknown or empty hash -> `overview` | see `useHashTab` |
| CF-08 | Period `Select` (label sr-only "Period", `CalendarDays` icon, `className="w-56"`) | header | `setPicked(value)`; options `"{p.label} - {statusInfo("close", p.status).label.toLowerCase()}"` keyed by `p.period` | only on period tabs; `disabled` when the list is empty; `aria-busy` while loading; single placeholder option "Loading periods…" (loading) or `formatPeriod(meta.period)` (failed/empty) |
| CF-09 | `GrokButton` "Ask Grok" (md, outline violet) | header | `assistant.open(grokPrompt(tab, label))`: overview `How did {label} go compared with the month before?`; pnl `Why did my profit change in {label}?`; balance-sheet `Explain my balance sheet at the end of {label} in plain English.`; cash-flow `Where did my cash go in {label}?`; ar "Who owes me money, and who should I follow up with first?"; ap "Which bills should I pay first, and can I afford them?" | always |
| CF-10 | KPI tile "Owed to you" (link `/client/finances#ar`) | Overview > `KpiTiles onJump={onOpenTab}` | `setTab("ar")` via the `Jump` wrapper click **and** link navigation to the same hash | — |
| CF-11 | KPI tile "Bills to pay" (link `/client/finances#ap`) | Overview | `setTab("ap")` + link | — |
| CF-12 | Bar chart tooltip (hover / tap / arrow keys) | Overview > `MonthlyChartCard height={260}` | built in | — |
| CF-13 | `GrokButton` "Ask a follow-up" (sm) | Overview > `PlainEnglishCard` | `assistant.open()` no prefill | — |
| CF-14 | LinkButton "Open To-do" (secondary sm, `iconRight ArrowRight`) | Overview > CloseCard > warning callout | `/client/todo` | only when the month is not closed and `waitingOnYou > 0` |
| CF-15 | Button "See the full profit & loss" (secondary sm, `iconRight ArrowRight`) | CloseCard footer | `onOpenTab("pnl")` | always |
| CF-16 | `GrokButton` "Ask Grok about {label}" (sm) | CloseCard footer | prefill `Walk me through how {label} went for my business.` | always |
| CF-17 | "Try again" ErrorStates | Overview (overview fetch), CloseCard (close fetch), MonthNumbers (pnl fetch) | respective `refresh()` | each independently |
| CF-18 | Button "Export CSV" (secondary sm, `Download`) | PnlTab card header | `exportPnl(pnl, clientName)` -> file `{slug(client)}-profit-and-loss-{pnl.period}` | always enabled once loaded; no toast |
| CF-19 | P&L account lines (buttons "View transactions", from `PnLTable onLineClick`) | PnlTab | `setTarget({ code, name })` -> opens LedgerDrawer with `period = pnl.period || period`, `periodLabel = pnl.label || periodLabel` | every account row |
| CF-20 | Button "Export CSV" | BalanceSheetTab card header | `exportBalanceSheet(bs, clientName)` -> `{slug}-balance-sheet-{bs.as_of}` | — |
| CF-21 | Balance-sheet account lines (`BalanceSheetTable onLineClick`) | BalanceSheetTab | opens LedgerDrawer with `period = bs.as_of.slice(0, 7)` (falls back to `period`); label = `formatPeriod(shownPeriod)` when it differs from the picked period, else `periodLabel` | computed line `3900 Current year earnings` is never clickable (domain component) |
| CF-22 | Button "Export CSV" | CashFlowTab statement header | `exportCashFlow(cf, clientName)` -> `{slug}-cash-flow-{cf.period}` | — |
| CF-23 | `GrokButton` "Who should I chase first?" (sm) | ReceivablesTab aging card header | prefill "Which customers owe me money, and who should I follow up with first?" | only when `overdueCount > 0` |
| CF-24 | Button "Export CSV" | ReceivablesTab "Unpaid invoices" header | `exportReceivables({ ...ar, invoices: sorted }, clientName, meta.today)` -> `{slug}-owed-to-you-{meta.today}` | `disabled` when no invoices |
| CF-25 | `GrokButton` "Draft a reminder with Grok" (sm) | ReceivablesTab row | prefill `Draft a friendly payment reminder to {customer_name} for invoice {number} ({money(balance)}), {days_overdue} days overdue.` | only on overdue rows (`status === "overdue"` or not paid with `days_overdue > 0`) |
| CF-26 | Stat tile "Waiting for your OK" (link) | PayablesTab | `/client/todo` | a link only when at least one bill is `awaiting_authorization` |
| CF-27 | `GrokButton` "What should I pay first?" (sm) | PayablesTab aging card header | prefill "Which bills should I pay first, and can I afford them with the cash I have?" | only when `bills.length > 0` |
| CF-28 | Button "Export CSV" | PayablesTab "Open bills" header | `exportPayables({ ...ap, bills: sorted }, clientName, meta.today)` -> `{slug}-bills-to-pay-{meta.today}` | `disabled` when no bills |
| CF-29 | LinkButton "Upload a bill" (secondary sm, `Upload`) | PayablesTab empty state | `/client/documents` | no bills |
| CF-30 | Button "View invoice" (`aria-label="View invoice {invoice_number} from {vendor_name}"`, secondary sm, `FileText`) | PayablesTab row | `setViewing(bill)` -> `DocumentModal` with `title="Invoice {invoice_number} · {vendor_name}"`, `description="{money(amount)} due {dateLong(due_date)}"` | only when `bill.document_id` |
| CF-31 | LinkButton "Authorize" (`aria-label="Authorize payment to {vendor_name}"`, primary sm, `iconRight ArrowRight`) | PayablesTab row | `/client/todo` (no hash — does not deep-link to the specific approval) | only when `bill.status === "awaiting_authorization"` |
| CF-32 | LedgerDrawer close (×, Esc, backdrop) | LedgerDrawer | `close()` = `setSourceId(null)` then `onClose()` | — |
| CF-33 | Button "View source" (`aria-label="View source document for {memo || entry_id}"`, secondary sm, `FileText`) | LedgerDrawer row | `setSourceId(row.document_id)` -> opens `DocumentModal` on top of the drawer (default title "Source document", description "The original file and what our team read from it.") | only for rows with `document_id` |
| CF-34 | `GrokButton` "Ask Grok about this" (sm) | LedgerDrawer footer | `before={close}` (closes drawer + modal first), prefill `Explain the activity in {name} (account {code}) for {periodLabel}.` | when `target` |
| CF-35 | Button "Export CSV" (secondary sm, `Download`) | LedgerDrawer footer | `exportLedger(rows, target, period, clientName)` -> `{slug}-{code}-{slug(name)}-{period ?? "ledger"}` | `disabled` when `rows.length === 0` |
| CF-36 | LinkButton "All documents" (ghost, `iconRight ArrowRight`) | DocumentModal footer | `/client/documents` | — |
| CF-37 | Button "Close" (secondary) + modal ×/Esc/backdrop | DocumentModal | `onClose` | — |
| CF-38 | `DocumentPreview` "Open in new tab", `ExtractionFields` source toggles | DocumentModal body | built in | — |
| CF-39 | "Try again" ErrorStates | each tab, LedgerDrawer, DocumentModal | respective `refresh()` | first-load error |

### 3.5 Component detail

#### `use-hash-tab.ts`
- Per-component external store (`useState(createHashStore)`), snapshot is `null` until React has subscribed (`live` flag) so the first render never trusts a hash belonging to the previous page during client navigation; `ready = hash !== null`. Server snapshot `null`.
- Subscribes to `hashchange`, `popstate` and a custom window event `"arbor:hash-tab"`; `queueMicrotask(onChange)` right after subscribing.
- `setTab(id)`: `history.replaceState(null, "", "#" + encodeURIComponent(id))` (in try/catch), remembers `manual = { id, hash: location.hash }`, dispatches `arbor:hash-tab`. **`replaceState`, not `pushState`**: tab clicks do not add history entries.
- `tab = manual && manual.hash === hash ? manual.id : (parse(hash, ids) ?? fallback)`; `parse` strips `#`, decodes, and accepts only known ids.

#### `overview-tab.tsx`
- Loading (`loading && !overview`): `KpiTilesSkeleton` + `Card`/`LoadingBlock rows={6}`. Error: `ErrorState`. `CloseCard` is rendered **regardless** of the overview state.
- With data: `<section aria-label="Where you stand today">` label "Where you stand today · as of {dateFull(overview.as_of)}" + `KpiTiles`; then `@container` grid `@4xl:grid-cols-3` with `MonthlyChartCard height={260}` (2 cols) and `PlainEnglishCard`.
- `CloseCard`: `CardHeader title="Month-end close" subtitle="{label} · how final these numbers are" icon={<ClipboardCheck />}`; action `<StatusChip kind="close" status={status} />` once `ready`. `status = close?.status ?? periodStatus ?? "open"`; `label = close?.label ?? periodLabel`; `controller = client?.controller_name ?? "your controller"`.
  - `loading && !ready` -> `LoadingBlock rows={3}`; `error && !ready` -> ErrorState.
  - `close && close.status === "closed"` -> `ClosedDetails`: `Callout tone="success" title="Closed and signed off by {signed_off_by ?? "your accounting team"} on {dateLong(signed_off_at)}"` body "The books for {label} are final. The numbers below will not change unless your controller reopens the month."; when commentary lines exist: "What happened in {label}" list with emerald `CircleCheck` bullets (keyed by index); when `reconciliation`: `Scale` icon line "Bank statement {money(bank_balance)} · books {money(book_balance)} · {"they match to the cent" when |difference| < 0.005, else "difference {money(difference)}"} · {matched} transactions matched".
  - no package but `status === "closed"` -> `Callout tone="success" title="The books for {label} are closed"`: "The month has been reviewed and locked by your accounting team."
  - otherwise `OpenDetails`: `Callout tone="info"` with `openSentence`:
    - `in_progress`: "The books for {label} are still open: the month-end close is under way, and we are matching your bank feed to the books and preparing the month's adjustments."
    - `awaiting_signoff`: "The books for {label} are still open: the close is prepared and is waiting for {controller} to review and sign it off."
    - else: "The books for {label} are still open: we are recording transactions as they come in and will start the month-end close once the month is over."
    - when `close.checklist` has items: "Close checks passed" + "{passed} of {n}" + `<ProgressBar value={passed/n} tone="emerald" label="{passed} of {n} close checks passed" />` (`passed` = checks with `status === "pass"`).
    - `waitingOnYou` = exceptions with `status === "open"` and `kind` not `variance` / `duplicate`; when > 0: `Callout tone="warning" title="{n} item needs|items need a quick answer from you"` body "We found transactions we cannot explain on our own. Your answer lets us finish the month." + CF-14.
  - `MonthNumbers`: skeleton of 4 boxes (`role="status"`, sr-only "Loading the month's numbers…"); then `dl grid-cols-2 sm:grid-cols-4`: "Revenue" `money(total_revenue)` hint "Everything you sold"; "Costs" `money(total_cogs + total_expenses)` hint "Product costs plus running costs"; "Profit" `money(net_income)` hint "What was left" (`text-rose-700` when negative); "Gross margin" `pct(gross_margin)` hint "Kept from each sales dollar".
  - Footer: CF-15, CF-16.

#### `pnl-tab.tsx`
- Loading `Card`/`LoadingBlock rows={10}`; error `ErrorState`.
- `HowToRead` (`@container`, `ol aria-label="How your profit is worked out"`, `grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-5`), five cards:
  1. "Revenue" — `total_revenue` — "Everything you sold in the month, before any costs come out."
  2. "−" (sr "minus") "Cost of goods" — `total_cogs` — "What it cost to make or buy the things you sold: ingredients, materials, packaging."
  3. "=" (sr "equals") "Gross profit" — `gross_profit`, note "{pct(gross_margin)} margin" — "What is left from sales after product costs. The margin is the share of each sales dollar you keep." — emphasis `result` (`border-slate-300 bg-slate-50`)
  4. "−" "Expenses" — `total_expenses` — "The cost of running the business whatever you sell: payroll, rent, utilities, software."
  5. "=" "Net income" — `net_income` — "Your profit: what is left after every cost. A negative number means a loss for the month." — emphasis `final` (`border-emerald-200 bg-emerald-50/50`, or `border-rose-200 bg-rose-50/50` when negative), `wide` (`@xl:col-span-2 @4xl:col-span-1`).
  Amount text is `text-rose-700` only for emphasised cards with a negative amount.
- Statement card: title "Profit & loss · {pnl.label}" + `Spinner label="Updating"` while `refreshing`; subtitle "Compared with the month before. Click any line to see the transactions behind it." when `pnl.prior`, else "Click any line to see the transactions behind it."; `<PnLTable pnl onLineClick>`.

#### `balance-sheet-tab.tsx`
- Three `Pillar` cards in `flex flex-col gap-3 md:flex-row md:items-stretch` separated by `Operator` circles (`role="img"`, `aria-label="minus"` / `"equals"`, icons `Minus` / `Equal`):
  - "What you own" (`Landmark`, blue tint `bg-blue-50 text-blue-600 ring-blue-100`) `money(total_assets)` — "Assets: cash in the bank, money customers owe you, inventory and equipment."
  - "What you owe" (`HandCoins`, amber) `money(total_liabilities)` — "Liabilities: unpaid bills, card balances, payroll and taxes due, and loans."
  - "What is left" (`PiggyBank`, emerald) `money(total_equity)` — "Equity: your stake in the business - what would remain if you paid off everything you owe."
  - Negative amounts render `text-rose-700`.
- Statement card: title "Balance sheet · {dateLong(bs.as_of)}" + updating spinner; subtitle "A snapshot of the business on that day. Click any line to see that month's transactions."; `<BalanceSheetTable bs className="pt-3" onLineClick>`.

#### `cash-flow-tab.tsx`
- Hard-coded colours: `EMERALD #10b981`, `ROSE #f43f5e`, `SLATE #94a3b8`, `BLUE #2563eb`.
- Layout `@container` > `grid items-start gap-6 @4xl:grid-cols-5`: left card (2 cols) "Where your cash went" (`Waves`), subtitle "From the first to the last day of {cf.label}"; right card (3 cols) statement.
- `CashBridge`: sentence — up (`net_change > 0.005`): "Your cash went **up by {money(net_change)}** in {label}: more came in than went out." (emerald); down (`< -0.005`): "Your cash went **down by {money(|net_change|)}** in {label}: more went out than came in." (rose); flat: "Your cash ended {label} where it started: what came in matched what went out."
  - `dl aria-label="Cash from the start to the end of the month"` with four waterfall rows (keyed by label): "You started with" (slate bar 0 -> opening, `money(opening_cash)`), "Money in" (emerald, opening -> peak, `+{money(totalIn)}`, `text-emerald-700`), "Money out" (rose, peak -> peak − totalOut, `money(-totalOut)`, `text-rose-700`), "You ended with" (blue, 0 -> closing, `money(closing_cash)`).
  - Geometry: `totalIn/Out` = sum of absolute line amounts; scale from `lo = min(0, opening, closing, peak − out)` to `hi = max(0, opening, closing, peak)`; bars are absolutely positioned spans with inline `left` (capped 99.25%) / `width` (min 0.75%) / `backgroundColor`, `transition-all duration-500`.
- `Breakdown` x2 ("Where it came from" `ArrowDownLeft` emerald, empty "No cash came in this month."; "Where it went" `ArrowUpRight` rose, empty "No cash went out this month."): lines sorted by absolute amount desc, top 5 shown, remainder collapsed into "{n} smaller item(s)"; bar width `max(amount / max * 100, 1.5)%`; keys `${name}-${i}`. Grid `sm:grid-cols-2 @4xl:grid-cols-1`.
- Statement card: "Cash flow · {cf.label}" + updating spinner; subtitle "Money that actually moved through your bank account: what was received and what was paid."; `<CashFlowTable cf />`.

#### `receivables-tab.tsx`
- Sorting: overdue first, then `days_overdue` desc, then `due_date` asc.
- Stats (`grid-cols-1 sm:grid-cols-3`): "Total owed to you" `money(ar.total)` (`HandCoins`), sub "{n} unpaid invoice(s) from {c} customer(s)" (customers = distinct `customer_id || customer_name`); "Overdue" `money(ar.overdue)` (rose when > 0), sub "{n} invoice is|invoices are past the due date" or "Every invoice is still within its payment terms"; "Not due yet" `money(max(0, total − overdue))`, sub "Still within payment terms".
- Aging card: title "How long invoices have been waiting", subtitle "The older an unpaid invoice gets, the harder it is to collect.", `<AgingBars buckets={ar.aging} noun="invoice" />`.
- Table card "Unpaid invoices", subtitle "As of {dateLong(meta.today)}. Overdue invoices are listed first." Empty: `EmptyState` (`CircleCheckBig`) "Nobody owes you money" / "Every invoice you have sent has been paid. New unpaid invoices will show up here."
- Columns: Customer (+ "Last reminder {dateShort}" when `last_reminder_at`), Invoice (mono), Issued, Due, Days overdue (numeric; rose "{n} day(s)" when overdue and > 0, else "—"), Balance (numeric `Money`; "of {money(amount)}" sub-line when partially paid, i.e. `|amount − balance| >= 0.005`), Status (`<StatusChip kind="invoice" />`), Actions (sr-only header; CF-25). Rows keyed `invoice.id`; rows are not clickable.

#### `payables-tab.tsx`
- Sorting: `days_until_due` asc, then `due_date` asc.
- Aging buckets are **reversed** when the first bucket label matches `/overdue/i` (so overdue ends up last / red in `AgingBars`).
- Stats: "Total to pay" `money(ap.total)` (`Receipt`), sub "{n} open bill(s)"; "Due in the next 7 days" `money(ap.due_7d)` (amber when > 0, `CalendarClock`), sub "Make sure this much is in the bank" / "Nothing is due this week"; "Waiting for your OK" `money(awaitingTotal)` (sum of `awaiting_authorization` bills), sub "{n} payment needs|payments need your authorization" / "No payment is waiting on you" (CF-26).
- Aging card: "When your bills fall due", subtitle "Nothing is paid without your authorization. Payments in this demo are simulated; no real money moves.", `<AgingBars buckets={aging} noun="bill" />`.
- Table card "Open bills", subtitle "As of {dateLong(meta.today)}. The soonest due dates are listed first." Empty: `EmptyState` (`CircleCheckBig`) "No bills waiting to be paid" / "Upload a vendor invoice and it will appear here once our team has read and booked it." + CF-29.
- Columns: Vendor (+ truncated description with title), Invoice (mono), Due date, Days until due (`dueText`: "{n} day(s) overdue" rose; "Due today" amber; "In {n} day(s)" amber for <= 7; "In {n} days" slate), Amount, Category (`{category_code} {category_name}` or "Not categorized yet"), Status (`<StatusChip kind="bill" viewer="client" />`), Actions (CF-30, CF-31). Rows keyed `bill.id`.

#### `ledger-drawer.tsx`
- `Drawer width="xl" padded={false}`; title "Transactions - {target.name}" (or "Transactions"); subtitle "Account {code} · {periodLabel}" + " · {n} transaction(s)" once loaded.
- Intro strip: "Every entry our team booked to this account in {periodLabel}. A positive amount adds to the account, a negative amount reduces it."
- States: `LoadingBlock rows={6}`; `ErrorState`; empty `EmptyState` (`ReceiptText`) "No transactions in this period" / "Nothing was booked to this account in {periodLabel}. Pick another month to see earlier activity."
- Table columns: Date (`dateShort`), What it was (`row.memo || "No description"`; source label from `SOURCE_LABEL`: `document` "Vendor bill", `bank_txn` "From the bank feed", `adjustment` "Month-end adjustment", `payment` "Payment", `payroll` "Payroll", `invoice` "Customer invoice", `seed` "Opening / historical", else `titleCase`; plus `<StatusChip kind="entry" />` only when `row.status !== "posted"`), Amount, Booked by (`<ActorChip actor={row.created_by} />`), Approved by (`ApprovedBy`: "—" when null; a value starting with `policy` / `rule` (case-insensitive) -> `Badge tone="emerald" icon={<ShieldCheck />} title="Approved automatically under a rule your controller signed off"`; otherwise `ActorChip`), Source document (sr-only header; CF-33).
- Row keys `${row.entry_id}-${i}` (an entry can appear more than once).
- Footer: "Net change in {periodLabel}: {Money net}" ("…" until loaded; `net` = rounded sum of `row.amount`), CF-34, CF-35.
- `DocumentModal documentId={target ? sourceId : null}` rendered as a sibling of the drawer (modal over drawer stacking must keep working).

#### `document-modal.tsx`
- `Modal size="xl"`; props `title = "Source document"`, `description = "The original file and what our team read from it."`.
- Body (mounted only when open): loading -> `Skeleton h-[26rem]` + `LoadingBlock rows={6}` in `lg:grid-cols-2`; error -> ErrorState; data -> `DocumentPreview portal="client" className="h-[30rem] lg:h-[34rem]"` + `KeyValue columns={2}`: "Status" `<StatusChip kind="doc" viewer="client" />`, "Type" `titleCase(doc.kind)`, "Uploaded" `dateTime(uploaded_at)`, "Uploaded by" `actorLabel(uploaded_by)`; then "What we read from it" -> `ExtractionFields` or `EmptyState` (`FileSearch`) "No details read yet" / "This file has not been read by Document Intelligence yet, or it is not an invoice." (dashed border).
- Note: uses viewport `lg:` breakpoints, unlike most of this area.

#### `export.ts` (CSV; all via `downloadCsv(filename, rows)` from `@/lib/format`)
- `slug(text)`: lower-case, non-alphanumerics -> `-`, trimmed; empty -> `"arbor-ledger"`.
- Every export starts with a title row `[title, period/as-of, clientName ?? ""]`, a blank row, then a header row.
- `exportPnl`: header `Section, Code, Account, {pnl.period}[, {pnl.prior_period ?? "Prior"}]`; sections "Revenue", "Cost of goods sold", "Operating expenses" with rows `[section, code, name, amount(, prior)]`; totals "Total revenue", "Total cost of goods sold", "Gross profit", "Gross margin (ratio)", "Total operating expenses", "Net income". Prior column only when `pnl.prior`.
- `exportBalanceSheet`: title row 2nd cell `As of {bs.as_of}`; header `Section, Code, Account, Balance[, Prior]` (prior when any line has one); sections "Assets", "Liabilities", "Equity" with totals "Total assets", "Total liabilities", "Total equity", "Total liabilities & equity" (rounded sum).
- `exportCashFlow`: header `Section, Item, Amount`; "Opening cash"; "Cash in" lines (absolute); "Total cash in"; "Cash out" lines (negative); "Total cash out" (negative); "Net change in cash"; "Closing cash".
- `exportReceivables`: title "Owed to you (accounts receivable)", `As of {asOf}`; header `Customer, Invoice, Issued, Due, Days overdue, Invoice amount, Balance, Status, Last reminder`; rows in on-screen order (`days_overdue` floored at 0, status `titleCase`, reminder date sliced to 10 chars); footer "Total owed to you", "Of which overdue".
- `exportPayables`: title "Bills to pay (accounts payable)"; header `Vendor, Invoice, Invoice date, Due, Days until due, Amount, Category, Status, Description`; footer "Total to pay", "Due in the next 7 days".
- `exportLedger`: title `Transactions - {code} {name}`; header `Date, Description, Amount, Debit, Credit, Booked by, Approved by, Status, Entry, Source document`; footer "Net change".
- Exports use exactly the on-screen (sorted) data; AR/AP pass the sorted arrays.

### 3.6 Fragile points (Finances)
- `useHashTab`: null-until-subscribed snapshot, custom `arbor:hash-tab` event, `replaceState`, the `manual` override keyed to the hash it was set under. The KPI tiles on the Overview tab are real links to `#ar` / `#ap` on the same page **and** call `setTab` — both paths must keep landing on the right tab.
- First render shows a loading card until `tabReady`; period tabs additionally wait for `periods.loading`.
- Each tab component is unmounted when switching tabs (drawer/modal state and fetched data are dropped; data is refetched on return).
- `keepPrevious: false` on the ledger drawer, close package and document modal.
- Balance sheet converts the period to `periodEnd(period)` and back (`as_of.slice(0, 7)`) for the drill-down.
- Payables aging reversal depends on the label text of the first bucket.
- Sorting comparators (AR, AP, cash-flow breakdown) and rounded sums (`Math.round(x * 100) / 100`).
- Cash bridge bars use inline percentage geometry with clamps; colours are hex constants.
- `GrokButton before={close}` in the ledger drawer; overlays would otherwise cover the Grok panel.
- CSV file names depend on `client.name`, `meta.today`, period strings.
- Index keys for commentary bullets; `${entry_id}-${i}` keys for ledger rows.

---

## 4. `/client/documents` — Documents

### 4.1 Files

| File | Lines | Role |
|---|---|---|
| `app/client/documents/page.tsx` | 137 | Page: data, upload actions, hash deep link, drawer state |
| `components/client/documents/UploadCard.tsx` | 42 | Upload card wrapping `FileDropzone` |
| `components/client/documents/FileDropzone.tsx` | 193 | Drag-and-drop + file input + validation (also used by To-do MissingDocument) |
| `components/client/documents/PipelineLegend.tsx` | 86 | Static 3-step legend |
| `components/client/documents/SampleInvoices.tsx` | 144 | Sample invoice cards |
| `components/client/documents/DocumentsTable.tsx` | 212 | Search + filter tabs + table |
| `components/client/documents/DocumentDrawer.tsx` | 368 | Drawer + `DocumentDetailBody` (exported) |
| `components/client/documents/helpers.ts` | 62 | `flagTone`, `flagLabel`, `fileIcon`, `KIND_LABEL`, `docGroup`, `isInFlight`, `byUploadedDesc` |
| `components/client/documents/useHash.ts` | 38 | `useHash()` (also used by To-do) |

### 4.2 Data

| Call | Options | Notes |
|---|---|---|
| `clientApi.documents()` | `{ topics: ["documents", "workflows"] }` (default 8 s poll) | `docs`; uses `data`, `loading`, `error`, `refresh`, `setData` |
| `clientApi.samples()` | `{ topics: [], pollMs: 0 }` | fetched once (still refetches on window focus per `useApi`) |
| `clientApi.document(docId ?? "")` | `{ deps: [docId], enabled: Boolean(docId), topics: ["documents", "workflows", "approvals"], pollMs: 3000, keepPrevious: false }` | in `DocumentDrawer`; fast 3 s poll while open; `keepPrevious: false` clears to loading when switching documents |
| `clientApi.uploadDocument(file)` | `useAction` `upload` | toast "Sent to Document Intelligence"; error title "Upload failed"; `onSuccess: onUploaded` |
| `clientApi.uploadSample(item.id)` | `useAction` `sample`, `key: item.id` | toast "Sent to Document Intelligence"; error title "Could not send the sample"; `onSuccess: onUploaded` |

Two separate `useAction` instances; `anyUpload = upload.busy || sample.busy`.

### 4.3 Page state and hash handling (`page.tsx`)

- State: `openId: string | null`, `seed: Doc | null` (row that opened the drawer, displayed until detail loads), `appliedHash: string`.
- **Render-phase sync** (lines 33-45): when `docs.data` exists and `hash !== appliedHash`: empty hash -> mark applied; else find a doc with `doc.id === hash || doc.workflow_id === hash`; when found mark applied, `setSeed(match)`, `setOpenId(match.id)`; when not found, do nothing (retried on each refresh until the doc appears).
- `openDoc(doc)`: `setAppliedHash(hash)`, `setSeed(doc)`, `setOpenId(doc.id)`.
- `onUploaded(result)`: malformed -> `docs.refresh()`; else prepend `result.document` to the list via `docs.setData` (deduplicating by id), **open the drawer on the new document**, then `docs.refresh()`.
- `liveSeed = docs.data.find(id === openId) ?? seed` — the drawer's seed follows the live list row.
- Closing the drawer = `setOpenId(null)`. **The hash is not cleared**; it stays "applied" so the drawer does not reopen, and re-clicking the same hash link elsewhere will not reopen it (value unchanged).
- Layout: `space-y-4 sm:space-y-5`; first row `@container` > `grid gap-4 @4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] sm:gap-5` (UploadCard | PipelineLegend), then SampleInvoices, then DocumentsTable; drawer rendered last.
- Header: title "Documents" (no eyebrow), subtitle "Send us invoices, receipts and statements, then watch each one get read, booked and checked. Open any document to see exactly what was done with it."

### 4.4 Interactive elements

| ID | Element (label) | Where | Behaviour | Conditions / feedback |
|---|---|---|---|---|
| CD-01 | LinkButton "To-do" (secondary, `ListChecks`) | header | `/client/todo` | always |
| CD-02 | Button "Ask Grok" (secondary, `Sparkles` `text-violet-600`) | header | `assistant.open("What is the status of the last document I sent?")` | always |
| CD-03 | Dropzone area click (whole dashed box) | `UploadCard` > `FileDropzone` | opens the native file picker (`inputRef.click()`) | ignored while `locked = busy || disabled` |
| CD-04 | Button "Choose file" (primary md, `FileUp`) | `FileDropzone` | opens the picker (`stopPropagation` so the box click does not fire twice) | `disabled={locked}`; hidden while `busy` |
| CD-05 | Hidden file input (`aria-label="Choose a file to upload"`, `accept=".pdf,.png,.jpg,.jpeg,.txt,.csv"`, `sr-only`, `tabIndex={-1}`) | `FileDropzone` | `take(files)` then resets `value = ""` (same file can be picked again) | `disabled={locked}` |
| CD-06 | Drag and drop a file onto the box | `FileDropzone` | `dragenter/over/leave/drop` only react when the drag carries `"Files"`; highlight `border-accent bg-accent-soft`, title changes to "Drop it to send"; drop -> `take(files)` | when locked: `dropEffect = "none"`, no highlight, drop ignored |
| CD-07 | File validation toasts | `FileDropzone.take` | first file only. Unsupported extension -> warning toast "That file type is not supported" / "Please send a PDF, PNG, JPG, TXT or CSV file."; size 0 -> warning "That file is empty" / "Please pick a file with something in it."; over 20 MB -> warning "That file is too large" / "{name} is {size}. The limit is {fileSize(20 MB)}."; more than one file -> info "One file at a time" / "We took {name}. Send the others next." (and continues with the first) | valid file -> `onFile(file)` -> `clientApi.uploadDocument(file)`; toast "Sent to Document Intelligence"; drawer opens on the new doc |
| CD-08 | Button "Send this invoice" / "Send again" (sm, `Send`; primary when never sent, secondary once sent) | each sample card | `clientApi.uploadSample(sample.id)` | `loading` on the card being sent (`sample.busyKey === sample.id`); `disabled` on all cards while any upload is in flight. Toast "Sent to Document Intelligence"; drawer opens on the new doc |
| CD-09 | Button "View" (ghost sm, `Eye`) | sample card | `onView(sent)` -> opens drawer on the latest document created from that sample | only when a doc with `doc.sample_id === sample.id` exists |
| CD-10 | "Try again" (ErrorState) | SampleInvoices | `samples.refresh()` | samples failed to load |
| CD-11 | Search input (`type="search"`, `aria-label="Search documents by file name or vendor"`, placeholder "Search file name or vendor") | DocumentsTable header action | sets `query`; filters immediately (no debounce) | always (even while loading / empty) |
| CD-12 | Button `aria-label="Clear search"` (`X`) | inside the search input | `setQuery("")` | only when `query` is non-empty |
| CD-13 | Filter tabs (`label="Filter documents"`): "All", "In progress", "Needs attention", "Processed", each with a count | DocumentsTable | `setGroup(id)` | only when there is at least one document |
| CD-14 | Button "Show all documents" (secondary sm) | "No documents match" empty state | `reset()` -> clears query and group | only when a filter/search is active |
| CD-15 | Table row (`aria-label="Open {doc.filename}"`, keyboard-activatable `Tr onClick`) | DocumentsTable | `onOpen(doc)` -> opens drawer | `selected={doc.id === selectedId}` highlights the open row |
| CD-16 | "Try again" (ErrorState) | DocumentsTable | `docs.refresh()` | first-load error |
| CD-17 | Deep link `#<doc id or workflow id>` | URL | opens the drawer for the matching document | waits for the doc to appear in the list |
| CD-18 | Drawer close (kit ×, Esc, backdrop) | `DocumentDrawer` | `onClose` -> `setOpenId(null)` | — |
| CD-19 | Button "Ask Grok about this" (ghost, `Sparkles` `text-violet-600`) | drawer footer | **closes the drawer first**, then `assistant.open("What is happening with {filename or "this document"}, and do you need anything from me?")` | `disabled={!doc}` |
| CD-20 | LinkButton "Open original" (secondary, `ExternalLink`, `target="_blank"`) | drawer footer | opens `fileUrl("client", doc.id)` in a new tab | only when `doc` is known |
| CD-21 | Button "Close" (secondary) | drawer footer | `onClose` | always |
| CD-22 | LinkButton "Go to To-do" (primary sm, `iconRight ArrowRight`) | drawer > "Needs your decision(s)" callout | `/client/todo#${encodeURIComponent(approval.id)}` | one per pending todo on the document's workflow |
| CD-23 | `CopyButton` (icon only) next to the payment reference | drawer > "The bill" | copies `bill.payment_ref` | only when `bill.payment_ref` is set (and the paid block is shown) |
| CD-24 | `DocumentPreview` "Open in new tab" | drawer left column | `fileUrl("client", doc.id)` | built into the domain component |
| CD-25 | `ExtractionFields` "source" toggles | drawer | show the source snippet per field | built in; only for fields with a snippet |
| CD-26 | "Try again" (ErrorState, title "We could not load the latest on this document") | drawer body | `refresh()` of the detail | detail failed while a seed doc is shown |
| CD-27 | "Try again" (ErrorState, default title) | drawer body | `refresh()` | detail failed and no seed doc |
| CD-28 | ActivityFeed (non-compact, no workflow links) | drawer "What has happened so far" | read-only | — |

### 4.5 Component detail

#### `useHash.ts`
- `useSyncExternalStore(subscribe, readHash, serverHash)`. `subscribe` listens to `hashchange`, `popstate` **and a 400 ms `setInterval`** (Next client navigation uses `pushState`, which fires neither event). `readHash` = `location.hash` without `#`, `decodeURIComponent`'d (falls back to the raw value on a malformed escape). Server snapshot = `""`.
- Fragile: the timer must be cleaned up on unmount; the snapshot must be a stable string.

#### `UploadCard.tsx`
- `Card className="flex h-full flex-col"`; `CardHeader icon={<Upload />} title="Upload a document" subtitle="Invoices, receipts, statements - upload anything. The bots read it, book it and ask you only when a decision is yours."`
- `<FileDropzone className="flex-1" onFile busy={uploading} disabled={disabled} title="Drag and drop a file here" busyLabel="Sending to Document Intelligence" />`.
- Footer note (`Lock` icon): "Files go to your private vault. Anything written inside a document is treated as information to record, never as an instruction to the bots."

#### `FileDropzone.tsx`
- Props: `onFile`, `busy=false`, `disabled=false`, `title="Drag a file here"`, `hint?`, `buttonLabel="Choose file"`, `busyLabel="Uploading"`, `compact=false`, `className?`.
- Exports `ACCEPTED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".txt", ".csv"]`; label "PDF, PNG, JPG, TXT or CSV"; `MAX_BYTES = 20 * 1024 * 1024`. Extension check is by **file name** (lower-cased), not MIME.
- Default hint: "PDF, PNG, JPG, TXT or CSV · one file at a time".
- State: `over` (drag highlight), `picked { name, size }`; refs `inputRef`, `dragDepth` (enter/leave counter so child elements do not flicker the highlight; reset to 0 on drop).
- Busy view: spinner in a white circle, `role="status" aria-live="polite"` with `busyLabel` and `{picked.name} · {fileSize(picked.size)}`; root gets `aria-busy`.
- Idle view: `CloudUpload` icon circle (larger when not compact), title (or "Drop it to send" while dragging over), hint, button (primary md normally; secondary sm when `compact`).
- Root classes: dashed 2px border, `compact ? "gap-2 px-4 py-6" : "gap-3 px-4 py-9 sm:py-11"`, `opacity-60` when `disabled && !busy`, `cursor-pointer` + hover accent when not locked.
- The root `div` is clickable but has no role / tabIndex; keyboard users use the button.

#### `PipelineLegend.tsx` (static, no interaction)
- `Card className="h-full"`, `CardHeader title="What happens after you upload" subtitle="Three steps, in plain English"`.
- Steps (icon tile `bg-accent-soft text-accent-strong ring-accent/15`, numbered "1." etc., `ArrowDown` between):
  1. "Intake" (`Inbox`) — "Your file lands in your private vault and is logged with who sent it and when. Nothing is booked yet." — who: text "You send it" — chips: `StatusChip kind="doc"` `received`.
  2. "Extraction" (`ScanText`) — "A bot reads the vendor, dates, amounts and bank details, and keeps a link from every field back to the exact words on the page." — `<BotChip bot="document_intelligence" />` — chips `extracting`, `extracted`.
  3. "Processing" (`Workflow`) — "It is booked to the right category and double-checked. Your accountant reviews anything unusual, and a payment only goes out after you authorize it." — `BotChip` `accounting`, `controller`, `cash_operations` — chips `needs_review`, `processed`.

#### `SampleInvoices.tsx`
- `Card className="@container"`, `CardHeader icon={<FlaskConical />} title="No invoice handy? Try a sample" subtitle="Each one takes a different path through the firm. Send one and watch it move, step by step."`
- Grid `grid gap-3 @xl:grid-cols-2 @5xl:grid-cols-4`.
- States: samples with length > 0 -> cards; `samples` loaded but empty -> `EmptyState` (`FileText`) "No sample invoices are available" / "Upload one of your own files above instead."; not loaded + `error && !loading` -> `ErrorState`; otherwise 4 skeleton cards (`role="status" aria-busy`, sr-only "Loading sample invoices…").
- `latestBySample`: for each doc with `sample_id`, keep the one with the greatest `uploaded_at` (string compare).
- Card: `FileText` tile, `sample.title`, `sample.vendor` (truncate + title), `<Money value={sample.amount} />`, text `sample.scenario || sample.description`, optional amber hint, buttons (CD-08, CD-09) and `<StatusChip kind="doc" status={sent.status} className="ml-auto" />` when sent.
- `orderHint`: only for the sample with id **`"S4"`** when a sample **`"S1"`** exists and S4's own scenario/description does not match `/\bS1\b|\bafter\b|\bfirst\b/i` -> `Best sent after "{S1.title}", so what the firm learns there is reused here.` (hard-coded sample ids).

#### `DocumentsTable.tsx`
- `Card padded={false}`, `CardHeader inset icon={<FolderOpen />} title="Your documents"`; subtitle when loaded: `{n} file(s) in your vault` + ` · {counts.working} being worked on now` when `counts.working > 0`; before load: "Everything you have sent us".
- Search box wrapper `w-72 max-w-[calc(100vw-4.5rem)]`; input `pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden`.
- `sorted = useMemo([...docs].sort(byUploadedDesc))` (newest first, string compare of `uploaded_at`); `counts = useMemo(...)` per group.
- Groups (`docGroup`): `working` = `received | extracting | extracted`; `attention` = `needs_review | blocked | duplicate | rejected`; everything else (`processed`) = `processed`.
- Search `matches`: lower-cased haystack of `filename`, `extracted.vendor_name`, `extracted.invoice_number`; **every** whitespace-separated word of the query must be included.
- States: `!docs` -> padded box with `ErrorState` (when `error && !loading`) or `LoadingBlock rows={6}`; no documents -> `EmptyState` (`FolderOpen`) "No documents yet" / "Upload a file or send one of the sample invoices above. It shows up here the moment it arrives." (tabs hidden); no visible rows -> `EmptyState` (`FileSearch`) "No documents match" with description `Nothing found for "{query}"` + `" in this view"` when a group filter is on, or "There is nothing in this view right now." when only the tab filters.
- Columns: File (icon from `fileIcon`, filename truncated `max-w-[18rem]` with title, `{doc.id} · {fileSize(doc.size)}`), Kind (`KIND_LABEL[doc.kind] ?? doc.kind`), Uploaded (`timeAgo`, tooltip `dateTime`), Vendor (`extracted.vendor_name` or "—"), Total (numeric; `<Money value={doc.extracted.total} />` when extracted, else "—"), Status (`<StatusChip kind="doc" />`), Flags (`Badge tone={flagTone(flag)}` `flagLabel(flag)` per flag, or "—"; keyed by flag string).
- Rows keyed `doc.id`.

#### `helpers.ts`
- `flagTone(flag)` (regex on lower-cased flag): `inject|fraud|block|bank|mismatch|untrusted` -> rose; `duplic|review|vendor|capital|confidence|unusual|threshold|missing` -> amber; `rule|auto|learned|verified` -> emerald; else slate. Order matters (rose wins).
- `flagLabel` = `titleCase(flag) || flag`.
- `fileIcon`: pdf -> `FileText`; image mime or `.png/.jpg/.jpeg/.gif/.webp` -> `FileImage`; csv -> `FileSpreadsheet`; text or `.txt` -> `FileText`; else `File`.
- `KIND_LABEL`: invoice "Invoice", receipt "Receipt", statement "Statement", other "Other", unknown "Not identified yet".
- `isInFlight(doc)` = status in `received | extracting | extracted`.

#### `DocumentDrawer.tsx`
- `Drawer open={Boolean(docId)} width="xl"`; title = filename (`break-all`) or "Document"; subtitle `Uploaded {timeAgo} [by {uploaded_by}] · {fileSize(size)} · {doc.id}` (tooltip `dateTime(uploaded_at)`), or "Loading…" when no doc.
- `fresh = data && data.document.id === docId ? data : undefined` (guards against a stale response for the previous document); `doc = fresh?.document ?? (seed matching docId)`.
- Body: with `doc` -> `DocumentDetailBody`; no doc + `error && !loading` -> `ErrorState`; else two `LoadingBlock rows={8}` side by side (`sm:grid-cols-2`).
- `DocumentDetailBody({ doc, detail, error, onRetry })` (exported; `detail` undefined while loading):
  - `@container` > `grid gap-5 @2xl:grid-cols-2 @2xl:items-start`. Left: `<DocumentPreview key={doc.id} portal="client" doc={doc} className="h-[28rem] @2xl:h-[calc(100dvh-10.5rem)]" />` in a `@2xl:sticky @2xl:top-0` wrapper.
  - Chips row: `<StatusChip kind="doc" status={doc.status} />`, `<Badge tone="slate">{KIND_LABEL[doc.kind] ?? doc.kind}</Badge>`, `<StatusChip kind="workflow" status={workflow.status} viewer="client" />` when there is a workflow, then flag badges.
  - Workflow progress (when workflow): `workflow.title`, percentage `Math.round(clamp(progress, 0, 1) * 100)%`, `<ProgressBar value={workflow.progress} tone=…>`: `emerald` when `completed`, `rose` when `blocked` or `failed`, otherwise default accent.
  - Story area: `!detail && error` -> ErrorState (CD-26); `!detail && !isInFlight(doc)` -> bordered `LoadingBlock rows={2}`; otherwise `Callout tone={story.tone} title={story.title}` with a `Spinner` icon when `story.live`.
  - `narrative(doc, workflow, controller)` where `controller = client?.controller_name || "Your accountant"`:

    Without a workflow:

    | condition | tone | title | body | live |
    |---|---|---|---|---|
    | `isInFlight(doc)` | ai | "The bots are picking this up" | "Document Intelligence is reading it now. This panel updates on its own - there is nothing you need to do." | yes |
    | `doc.status === "processed"` | success | "Processed" | "This document is read, booked and filed in your records." | no |
    | `duplicate` | warning | "This looks like a duplicate" | "We already have this document, so it will not be booked or paid a second time." | no |
    | `blocked` | danger | "On hold for a safety check" | "Something on this document did not match what we have on file. {controller} is checking it before anything moves." | no |
    | `rejected` | warning | "Not processed" | "This document was set aside and nothing was booked from it." | no |
    | otherwise (e.g. `needs_review`) | info | "With your accountant" | "{controller} is taking a look at this document." | no |

    With a workflow (`step` = `"Current step: {stage_label}. "` when `stage_label` is set):

    | `workflow.status` | tone | title | body | live |
    |---|---|---|---|---|
    | `queued`, `running` | ai | "The bots are working on this now" | "{step}This panel updates on its own - there is nothing you need to do." | yes |
    | `awaiting_client` | info | "Waiting on you" | "The checks are done. One decision is yours before this can move on - it is in your To-do." | no |
    | `awaiting_employee` | warning | "With your accountant" | "{step}{controller} is reviewing something the bots flagged. You do not need to do anything yet." | no |
    | `blocked` | danger | "On hold for a safety check" | `workflow.error` or "Something on this document did not match what we have on file. {controller} is verifying it before anything is paid." | no |
    | `paused` | warning | "Paused" | "The firm paused work on this for the moment. It picks up where it left off." | no |
    | `completed` | success | "All done" | "Every step is finished and the paper trail is saved below." | no |
    | `failed` | danger | "This got stuck" | `workflow.error` or "Something went wrong while processing this. {controller} has been notified." | no |
    | `rejected` | warning | "Not processed" | `workflow.error` or "This was declined, so nothing was paid." | no |
    | `cancelled` | warning | "Cancelled" | "Work on this document was cancelled. Nothing further will happen." | no |
    | default | info | `workflow.status_label` | `step.trim()` | no |

  - "Needs your decision" / "Needs your decisions" (plural when > 1): one `TodoCallout` per `flow.todos` with `approval.status === "pending"` (keyed by approval id): `Callout tone="info" title={approval.title}`, `approval.summary`, `<GuardrailBadge klass=… />` (full), `Money` when amount present, `Due {dateLong(due_date)}` when set, CD-22.
  - Extraction: `doc.extracted` -> `<ExtractionFields extraction={doc.extracted} />`; otherwise block "Extracted fields" with either a `LoadingBlock rows={4}` + "Reading the document - the fields appear here in a moment." (in flight) or dashed "No fields were read from this document."
  - "Where it is" (aside: workflow id in mono) -> `<WorkflowStepper steps={workflow.steps} viewer="client" />` (full mode; container-query driven, stays vertical in this narrow column).
  - "The bill" (aside `<StatusChip kind="bill" status={bill.status} />`) -> `BillBlock`: `KeyValue columns={2}`: Vendor, Amount, Invoice number, Due date, "Booked to" (when `category_name`); when `bill.status === "paid" || bill.paid_at || bill.payment_ref`: "Paid on" (`dateTime(paid_at)` or —), "Payment reference" (mono + `CopyButton`, or —), "Paid by" (when `payment_method`; upper-cased when <= 4 chars, **raw otherwise** — unlike To-do's `formatMethod`). When `status === "paid"`: "This demo simulates the payment - no real money moved."
  - "What has happened so far": `!detail` -> "The history will appear once the document loads." (on error) or `LoadingBlock rows={3}`; else `<ActivityFeed events={flow?.events ?? []} emptyText="Nothing has been logged for this document yet." />`.

### 4.6 Fragile points (Documents)
- Render-phase `setState` for the hash; `appliedHash` prevents re-opening after a manual close and stops polling from re-triggering it.
- `useHash` 400 ms interval.
- Optimistic prepend via `docs.setData` then refresh; drawer opens automatically after every successful upload (both real and sample).
- Drawer detail poll at 3 s + SSE; `keepPrevious: false` + the `fresh` id guard + `seed` fallback give an instant drawer with no stale content. Overlays unmount content while closed.
- `DocumentPreview key={doc.id}` forces a fresh iframe per document; its height uses `100dvh` inside the drawer's own `@container`.
- "Ask Grok about this" closes the drawer before opening the panel (the drawer would cover it).
- File input value reset after each change; `dragDepth` counter; `stopPropagation` on the input and on the button.
- Sorting / filtering are memoised on `docs` identity (`useApi` keeps the same reference for identical payloads).
- Hard-coded sample ids `S1` / `S4` in `orderHint`.
- File URLs carry the session token in the query string (`fileUrl`).

---

## 5. `/client/connect` — Connect

### 5.1 Files

| File | Lines | Role |
|---|---|---|
| `app/client/connect/page.tsx` | 186 | Page: three fetches, hash tabs, per-tab skeletons, shared loading/error wrapper |
| `components/client/connect/tabs.ts` | 71 | `CONNECT_TABS`, `ConnectTabId`, `useConnectTab()`, `firstName()` |
| `components/client/connect/MessagesTab.tsx` | 172 | Message thread, quick questions, "On this thread" |
| `components/client/connect/MeetingsTab.tsx` | 370 | Upcoming / past meetings, booking form, slot picker, cancel dialog; exports `MeetingsSkeleton` |
| `components/client/connect/BusinessChangesTab.tsx` | 186 | Report-a-change form + history + stages |
| `components/client/connect/BillingTab.tsx` | 219 | Firm invoices, pay dialog, CSV export, engagement list |
| `components/client/connect/AccountsTab.tsx` | 248 | Connections: sync / connect / reconnect / disconnect |
| `components/client/connect/TeamTab.tsx` | 214 | Controller card, call-back form, "Who does what" |

### 5.2 Data

| Call | Options | Used by |
|---|---|---|
| `clientApi.connect()` | `{ topics: ["messages", "meetings", "billing", "connections"] }` | Meetings, Business changes, Billing, Connected accounts, Your team (via `withView`); tab count pills; header subtitle |
| `clientApi.messages()` | `{ topics: ["messages"] }` | Messages tab (the whole `UseApiResult` is passed down: `data`, `error`, `loading`, `refresh`, `setData`); `messages.refresh` is also passed to Team tab |
| `clientApi.meetingSlots()` | `{ topics: ["meetings"], enabled: tab === "meetings" }` | Meetings tab (the whole result is passed down) |

All three hooks live in the page, so they keep polling (8 s default) whichever tab is shown, and data survives tab switches. Tab components are conditionally rendered, so **their local form state is lost on a tab switch** (draft change details, selected slot, call-back reason).

Mutations: `sendMessage(body)`, `bookMeeting(start, topic)`, `cancelMeeting(id)`, `submitBusinessChange({ type, details, effective_date? })`, `payFirmInvoice(id)`, `syncAccount(id)`, `connectAccount(id)`, `disconnectAccount(id)`, `completeSetupStep(key)` (side effect of connect), `requestCallback(reason)`.

### 5.3 Page (`page.tsx`)

- `[tab, setTab] = useConnectTab()`.
- `controllerName = view?.controller.name ?? client?.controller_name ?? "your controller"`; `controllerTitle = view?.controller.title ?? client?.controller_title ?? "Controller"`.
- Header: eyebrow `client?.name`, title "Connect", subtitle "Message your team, book time with {firstName(controllerName)}, tell us what is changing, and manage billing and linked accounts."
- Tabs (`label="Connect sections"`), ids / labels / icons: `messages` "Messages" `MessageSquare`; `meetings` "Meetings" `CalendarDays`; `changes` "Business changes" `Building2`; `billing` "Billing" `Receipt`; `accounts` "Connected accounts" `Link2`; `team` "Your team" `Users`.
- Count pills: `meetings` = number of meetings with `status === "booked"` (note: includes past booked ones); `billing` = firm invoices with `status === "due"`; a 0 count is passed as `null` (no pill). Other tabs have none.
- Panel: `<div className="mt-5" role="tabpanel" aria-label={tab label}>`.
- `withView(render)`: `view` -> render; else `connect.error` -> `ErrorState` with retry; else `TabSkeleton`:
  - meetings -> `MeetingsSkeleton` (two cards, `LoadingBlock` 4 / 6, grid `lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]`);
  - billing -> 3 skeleton stat cards + card with `LoadingBlock rows={5}`;
  - accounts -> 3 skeleton cards in `md:grid-cols-2 xl:grid-cols-3`;
  - others -> two cards (`LoadingBlock` 5 / 4) in `lg:grid-cols-2`.
- The Messages tab does **not** go through `withView` — it renders immediately from the `messages` hook with its own skeleton / error.
- This route uses viewport breakpoints (`sm:`, `md:`, `lg:`, `xl:`) rather than container queries.

### 5.4 Interactive elements

| ID | Element (label) | Where | Behaviour | Conditions / feedback |
|---|---|---|---|---|
| CC-01 | Button "Ask Grok" (kit `outline`, `Sparkles`; not the violet `GrokButton`) | header | `assistant.open()` (no prefill) | always |
| CC-02 | Button "Book a call" (primary, `CalendarPlus`) | header | `setTab("meetings")` | always |
| CC-03 | Tabs "Messages", "Meetings" (pill), "Business changes", "Billing" (pill), "Connected accounts", "Your team" | page | `setTab(id)` -> `history.replaceState("#id")` + synthetic `hashchange` | — |
| CC-04 | Hash deep link `#messages|meetings|changes|billing|accounts|team` + aliases `message`, `meeting`, `calls`, `business-changes`, `business_changes`, `invoices`, `connections`, `connected-accounts`, `controller` (case-insensitive, trimmed) | URL | selects the tab; anything else -> `messages` | listens to `hashchange` only |
| CC-05 | "Try again" (`withView` ErrorState) | any view-backed tab | `connect.refresh()` | connect view failed and no data |
| **Messages** | | | | |
| CC-06 | Message composer (domain `MessageThread`, `viewer="client"`, placeholder "Ask a question or leave a note for {first}"); Enter sends, Shift+Enter new line | Messages card | `clientApi.sendMessage(body)`; on success the sent message and the bot `reply` (if any, deduplicated by id) are appended locally via `setData`, then `refresh()` | `sending={busy}`. Success toast **only when there is no instant reply**: "Message sent" / "{first} will reply in this thread." Failure: toast title "Message not sent", `onSend` throws so the draft stays in the composer |
| CC-07 | Quick-question buttons (outline sm, multi-line): "What do you still need from me this month?", "How much cash do we have right now?", "Which bills are due this week?" | "Quick questions" card | `send(question)` — sent as an ordinary message (same path as CC-06) | `disabled` while `busy`, while first load, or on load error |
| CC-08 | Button "Book a call" (secondary sm, `CalendarPlus`) | "On this thread" card | `onNavigate("meetings")` | — |
| CC-09 | Button "Request a call back" (secondary sm, `PhoneCall`) | "On this thread" card | `onNavigate("team")` | — |
| CC-10 | "Try again" (ErrorState) | Messages card | `messages.refresh()` | messages failed, no data |
| **Meetings** | | | | |
| CC-11 | LinkButton "Add to calendar" (secondary sm, `Download`, `download="{meeting.id}.ics"`) | each upcoming meeting | downloads `icsUrl("client", meeting.id)` | upcoming only |
| CC-12 | Button "Cancel" (ghost sm, `CalendarX2`) | each upcoming meeting | opens CC-13 | upcoming only |
| CC-13 | ConfirmDialog "Cancel this call?" (`tone="danger"`, confirm "Cancel call", cancel "Keep it") | Meetings | `clientApi.cancelMeeting(id)`; then `onChanged()` + `slots.refresh()` | description "{title} on {timeRange} with {with_name or controllerName}. The time opens up again and you can rebook whenever you like." Success toast "Call cancelled" / "{title} · {timeRange}". Failure: error toast "Could not cancel the call" + message, rethrown so the dialog stays open |
| CC-14 | Select "What is it about?" — options "Monthly review", "Cash planning", "Payroll question", "Tax document question", "Something else" | Book a call form | `setTopic` | `disabled` while booking |
| CC-15 | Input "Anything we should prepare?" (hint "Optional. Added to the topic so nobody walks in cold.", placeholder "A sentence is plenty", `maxLength={140}`) | Book a call form | `setNote` | `disabled` while booking |
| CC-16 | Slot buttons (`role="radio"` in `role="radiogroup" aria-label="Available times"`; visible text = time part, `aria-label` / `title` = full `slot.label`) | `SlotPicker` | `setSelectedStart(slot.start)` | `disabled` while booking; active = solid `blue-600` |
| CC-17 | Submit button "Book {selected.label}" / "Pick a time to book" (block, `CalendarCheck`; form submit, Enter in the note input also submits) | Book a call form | `clientApi.bookMeeting(selected.start, fullTopic)` where `fullTopic = note ? "{topic} - {note}" : topic`; on success clears the selected slot and the note (topic kept), `onChanged()` + `slots.refresh()` | `disabled={!selected}`, `loading={booking}`. Success toast "Call booked for {selected.label}" / "{with_name or controllerName} has it on the calendar. Add it to yours from the Upcoming list." Failure: toast title "Could not book that time" and `slots.refresh()` (slot may have been taken) |
| CC-18 | "Try again" (ErrorState) | Pick a time | `slots.refresh()` | slots failed, no data |
| **Business changes** | | | | |
| CC-19 | Select "What changed?" — "New hire", "New location", "New loan or financing", "Major purchase", "Pricing change", "Ownership change", "Something else"; the Field hint changes with the selection (`TYPE_HINTS`) | Report a change form | `setType` | `disabled` while busy |
| CC-20 | Textarea "Details" (required, `rows={4}`, `maxLength={1000}`, placeholder "Tell us in your own words") | form | `setDetails`; `onBlur` sets `touched` | error "Add a sentence or two so we know what to do." when touched and blank |
| CC-21 | Input `type="date"` "Effective date" (hint "Optional. When it starts or started.") | form | `setEffectiveDate` | `disabled` while busy |
| CC-22 | Submit button "Send to my accounting team" (block, `Send`; `<form noValidate>`) | form | sets `touched`; if details blank, stops; else `clientApi.submitBusinessChange({ type, details: trimmed, effective_date? })` (date only when set); on success clears details + date + touched (type kept) and `onChanged()` | `loading={busy}`. Toast "Thanks - we have it"; failure title "Could not send that change" |
| **Billing** | | | | |
| CC-23 | Button "Export CSV" (ghost sm, `Download`) | Invoices card header | `downloadCsv("{firmName slug}-invoices", …)` with header `Invoice, Period, Description, Amount, Due date, Status, Paid on`; then toast "Invoice list downloaded" | only when there is at least one invoice |
| CC-24 | Button "Pay now" (primary sm, `CreditCard`) | invoice row | opens CC-25 | only when `invoice.status === "due"` |
| CC-25 | ConfirmDialog "Pay {money(amount)} to {firmName}?" (confirm "Pay {money(amount)}") | Billing | `clientApi.payFirmInvoice(id)`; then `onChanged()` | description "Simulated payment - no real money moves"; body: Invoice / For / Due / Amount list + `Callout tone="info"` "This is a demo. The invoice is marked paid, and no card or bank account is charged." Success toast "Paid {money(amount)}" / "{periodLabel(period)} invoice marked paid. Simulated - no real money moved." Failure: error toast "Payment did not go through" + message, rethrown (dialog stays open) |
| **Connected accounts** | | | | |
| CC-26 | Button "Sync now" (secondary sm, `RefreshCw`) | connection card | `clientApi.syncAccount(id)` (`key: "{id}:sync"`); then `onChanged()` | only when `status === "connected"`; `loading` on that card, `disabled` on all while any action is busy. Toast: `new_transactions > 0` -> success "Pulled {n} new transaction(s)" / "From {provider}. They are on their way into your books."; else info "Already up to date" / "Nothing new from {provider}." Failure title "Could not sync {provider}" |
| CC-27 | Button "Connect" / "Reconnect" (primary sm, `PlugZap`) | connection card | `clientApi.connectAccount(id)` (`key: "{id}:connect"`); then, if an open setup step matches (`!done`, key matches `/connect/i` and contains `connection.kind`), `clientApi.completeSetupStep(step.key)` (errors swallowed); then `onChanged()` + `refreshSession()` | shown when not connected ("Reconnect" when `needs_attention`). Toast "{provider} reconnected" / "{provider} connected"; failure title "Could not connect {provider}" |
| CC-28 | Button "Disconnect" (ghost sm, `Unplug`, `ml-auto`) | connection card | opens CC-29 | shown unless `status === "disconnected"`; `disabled={busy}` |
| CC-29 | ConfirmDialog "Disconnect {provider}?" (`tone="danger"`, confirm "Disconnect", cancel "Keep connected") | Accounts | `clientApi.disconnectAccount(id)`; then `onChanged()` | description "New activity from {connection.label} stops coming in until you reconnect. Everything already in your books stays where it is." Success toast "{provider} disconnected" / "You can reconnect it at any time." Failure: error toast "Could not disconnect {provider}" + message, rethrown |
| **Your team** | | | | |
| CC-30 | Contact row "Email" (`<a href="mailto:{email}">`) | controller card | opens mail client | only when `controller.email || client.controller_email` |
| CC-31 | Contact row "Phone" (`<a href="tel:{digits and + only}">`) | controller card | dials | only when a phone exists |
| CC-32 | Button "Message {first}" (primary, `MessageSquare`) | controller card | `onNavigate("messages")` | — |
| CC-33 | Button "Book a call" (secondary, `CalendarPlus`) | controller card | `onNavigate("meetings")` | — |
| CC-34 | Input "What would you like to talk about?" (required, `maxLength={200}`, placeholder "A few words about the reason", hint "The request is also added to your message thread.") | Request a call back form | `setReason` | error "Add a few words so the call starts in the right place." after a blank submit (`touched` is set on submit only, not on blur) |
| CC-35 | Submit button "Request a call back" (`PhoneCall`; `<form noValidate>`, Enter submits) | form | `clientApi.requestCallback(reason.trim())`; on success clears the field and calls `onMessagesChanged()` (= `messages.refresh`) | `loading={busy}`. Toast "{first} will call you back"; failure title "Could not send the request" |

### 5.5 Component detail

#### `tabs.ts`
- `useConnectTab()`: `useSyncExternalStore(subscribe, readHash, readServerHash)`; subscribes to **`hashchange` only** (no `popstate`, no timer — different from `useHash` and `useHashTab`). Server snapshot `""` (so the first server/hydration render is the Messages tab).
- `setTab(id)`: no-op when the hash already resolves to `id` and is non-empty; otherwise `history.replaceState(null, "", "#" + id)` and `window.dispatchEvent(new Event("hashchange"))` (a **synthetic global `hashchange`** — anything else listening on the page, e.g. `useHash`, would react too).
- `firstName(name)`: strips a leading `Dr.`, returns the first word, or `"your controller"` when empty. (Different from the Home page's own `firstName`.)

#### `MessagesTab.tsx`
- Violet info strip (`border-violet-200 bg-violet-50/70`, `Sparkles text-violet-600`): "Routine questions are answered right away by Grok. Advice, approvals and anything sensitive go to **{controllerName}**."
- Grid `lg:grid-cols-[minmax(0,1fr)_18rem]`.
- Thread card: `CardHeader icon={<MessagesSquare />} title="Your thread with {firmName}"`; subtitle "Last message {timeAgo(last.at)}" (last = max `at` by string compare) / "Loading the conversation" / "One place for questions, requests and updates".
- `loading && !data` -> `ThreadSkeleton` (`h-[26rem]`, `role="status"`, sr-only "Loading messages…"); `error && !data` -> ErrorState; else `<MessageThread className="h-[min(36rem,calc(100dvh_-_22rem))] min-h-[24rem]" viewer="client" messages sending placeholder onSend />`.
- "Quick questions" card: `CardHeader icon={<Zap />} subtitle="Tap one to send it. Grok answers in seconds."`; buttons `className="h-auto justify-start whitespace-normal py-2 text-left leading-snug"`.
- "On this thread" card: `<BotAvatar bot="client_relations" size="md" />` "Grok · Client Relations" / "Answers routine questions right away"; controller initials circle (teal: `bg-teal-50 text-teal-700 ring-teal-200`) + name + "{controllerTitle} · advice, approvals, anything sensitive"; CC-08, CC-09 in `sm:grid-cols-2 lg:grid-cols-1`.

#### `MeetingsTab.tsx`
- `timeRange(m)` = `"{dateTime(start)} - {timeOnly(end)}"`.
- `upcoming` = `status === "booked"` and `end >= start of demo today` (sorted by start asc); `past` = everything else (sorted desc). Memoised on `[meetings, today]`.
- Layout `lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]`.
- "Upcoming" card (`CalendarCheck`), subtitle "{n} call(s) on the calendar" when any. Empty: `EmptyState` (`CalendarDays`) "No calls booked" / "Pick a time that works and {first} will be there."
- Upcoming row: `DateTile` (hard-coded blue: `border-blue-200 bg-blue-50 text-blue-700`; month short via `toLocaleDateString("en-US")`, day number), title, `<StatusChip kind="meeting" status />`, time range (`Clock`), "With {with_name || controllerName}" (`UserRound`), "Topic: {topic}" when set; CC-11, CC-12.
- "Past and cancelled" card (only when `past.length > 0`, `bg-slate-50/60`, `History`): muted `DateTile`; title struck through when cancelled; `<StatusChip kind="meeting" status="cancelled" />` or text "Completed"; "{timeRange} · with {name}"; topic.
- "Book a call" card (`CalendarPlus`), subtitle "30 minutes with {controllerName}"; "Pick a time" header with "{n} open time(s)".
  - Slots loading -> 3 skeleton rows (`role="status"`, sr-only "Loading available times…"); error -> ErrorState; empty -> `EmptyState` (`CalendarX2`) "No open times this week" / "Send {first} a message and we will find a time that works." (`className="py-6"`); else `SlotPicker`.
  - `SlotPicker`: slots sorted by start; grouped by the **day part of the server label** (`slotParts`: split at the last `" - "`; fallback `dateFull(start)` / `label || timeOnly(start)`); memoised on `slots`. Row grid `sm:grid-cols-[7.5rem_minmax(0,1fr)]`. Buttons keyed by `slot.start`; hard-coded blue (`border-blue-600 bg-blue-600`, hover `blue-50/300/700`, focus ring `blue-500`) rather than the accent tokens.
  - `selected` is re-derived from the live slot list, so a slot that disappears on refresh deselects itself.

#### `BusinessChangesTab.tsx`
- `Callout tone="info" title="Tell us when something changes so the books stay right"`: "A new hire, a loan or a big purchase changes how we record your money. Tell us early and {controllerName} adjusts the books before month-end, instead of asking you about a surprise afterwards."
- Layout `lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]`.
- Form card: `CardHeader icon={<Building2 />} title="Report a change" subtitle="Takes a minute. No accounting terms needed."`
- `TYPE_HINTS`: New hire "Who, roughly how many hours and the pay rate, so payroll costs land in the right month."; New location "The address and opening date, so rent, utilities and sales are tracked separately."; New loan or financing "Lender, amount and monthly payment, so the loan and interest are booked correctly."; Major purchase "What you bought and roughly what it cost, so large equipment is spread over its useful life."; Pricing change "What is changing and when, so a swing in sales or margin is not flagged as a problem."; Ownership change "Who is joining or leaving and their share, so owner accounts stay accurate."; Something else "Anything that changes how money moves in or out of the business."
- History card: `CardHeader icon={<History />} title="What you have told us"`, subtitle "{n} change(s) on file" when any. Empty: `EmptyState` (`ClipboardList`) "Nothing reported yet" / "When something changes in the business, report it here and you can follow it to done."
- History row (sorted by `created_at` desc, keyed `change.id`): `<Badge tone="slate">{change.type}</Badge>`, `<StatusChip kind="change" status />`, "Sent {timeAgo(created_at)}" (tooltip `dateLong`), details (`whitespace-pre-wrap break-words`), "Effective {dateLong(effective_date)}" or "No effective date given", "Reported by {created_by} on {dateLong(created_at)}".
- "What happens next" card: three numbered stage boxes (`sm:grid-cols-3`) with `<StatusChip kind="change" />` for `received` "We have it and your controller has been told.", `in_progress` "We are updating the books, rules or payroll setup.", `done` "Reflected in your numbers from the effective date."

#### `BillingTab.tsx`
- `sorted` by `period` desc; `due` / `paid` subsets; `amountDue` = sum of due; `nextDue` = earliest `due_date` among due; `lastPaid` = latest `paid_at`; `isOverdue(inv)` = due and `due_date < today` (demo today from `meta.today`).
- Stats (`sm:grid-cols-3`): "Monthly fee" `money(client.monthly_fee)` (`Wallet`), sub "Billed once a month"; "Amount due" `money(amountDue)` (`Receipt`), sub "{n} invoice(s) · due|was due {dateLong(nextDue.due_date)}" (`font-medium text-rose-600` when overdue) or "Nothing to pay right now"; "Last payment" `money(lastPaid.amount)` or "—" (`CalendarClock`), sub "{periodLabel(period)} · paid {dateLong(paid_at)}" or "No payments yet".
- Layout `lg:grid-cols-[minmax(0,1fr)_20rem]`.
- Invoices card: `CardHeader inset icon={<CreditCard />} title="Invoices from {firmName}" subtitle="Simulated payment - no real money moves"`. Empty: `EmptyState` (`Receipt`) "No invoices yet" / "Invoices from the firm appear here as soon as they are issued."
- Columns: Period (`periodLabel`), Description, Amount (numeric), Due date (`dateLong`), Status (`<StatusChip kind="firm_invoice" />` + `<Badge tone="rose">Overdue</Badge>` when overdue), Action (sr-only header; CC-24 or "Paid {dateShort(paid_at)}" with emerald `CircleCheck`). Rows keyed `invoice.id`.
- "What is included" card (`ListChecks`), subtitle "Covered by your {money(monthly_fee, {cents:false})} monthly fee"; list of `client.engagement` strings (keyed by the string; emerald check bullets) or "Your service list is being set up. Message your controller if you need it sooner."; footer "Client since {dateLong(client.onboarded_at)}. Need something that is not on the list? Message {client.controller_name} and we will scope it together."
- CSV: amount `toFixed(2)`, raw `status`, `paid_at.slice(0, 10)`; file name from `firmName` lower-cased with non-alphanumerics -> `-` (no trimming of leading/trailing dashes).

#### `AccountsTab.tsx`
- Empty (`connections.length === 0`): `Card` + `EmptyState` (`Plug`) "No accounts linked yet" / "Your controller sets up the first connections during onboarding. Send a message if you would like to add one."
- Summary card: "{connected} of {n} accounts connected"; line: attention -> "{providers joined by ", "} needs|need a quick reconnect."; all connected -> "Everything is flowing into your books."; else "Connect the rest so nothing has to be typed in by hand."; `<ProgressBar value={connected/n} tone={attention.length > 0 ? "amber" : "emerald"} className="sm:ml-auto sm:w-56" />`.
- Card grid `md:grid-cols-2 xl:grid-cols-3`, keyed `connection.id`; card gets `border-amber-300` when `needs_attention`.
- Kind map (label / icon / feeds text): `bank` "Bank account" `Landmark` "Deposits and payments flow into your books every day."; `card` "Credit card" `CreditCard` "Card purchases are categorized as they post."; `payroll` "Payroll" `Users` "Each pay run is recorded with wages and taxes split out."; `pos` "Point of sale" `Store` "Daily sales totals are matched to your bank deposits."; `billing` "Invoicing" `FileText` "Customer invoices and payments keep what you are owed current."; fallback "Account" `Plug` "Activity flows into your books."
- Icon tile colour by status: `connected` `bg-emerald-50 text-emerald-700 ring-emerald-200`; `needs_attention` `bg-amber-50 text-amber-700 ring-amber-200`; `disconnected` `bg-slate-100 text-slate-500 ring-slate-200`.
- Card body: kind label, `connection.provider` (truncate + title), `<StatusChip kind="connection" status />`, `connection.label`, feeds text; when `needs_attention`: amber note (`TriangleAlert`) "This connection needs a quick refresh. Reconnect so new activity keeps coming in."; "Last synced {timeAgo(last_sync)}" (tooltip `dateTime`) or "Never synced"; action row (CC-26 / CC-27, CC-28).
- Footer `Callout tone="info" title="Connections are simulated in this demo"`: "No real bank, card, payroll or sales system is contacted and no sign-in details are collected. "Sync now" pulls sample activity so you can watch it move through your books."
- One `useAction` with keys `"{id}:sync"` / `"{id}:connect"`; `busy` disables every action button on the tab. Disconnect bypasses `useAction` (direct call inside the ConfirmDialog).

#### `TeamTab.tsx`
- Top grid `lg:grid-cols-2`.
- Controller card: label "Your controller"; teal avatar circle (`h-14 w-14 bg-teal-50 text-teal-700 ring-teal-200`) with `controller.initials || initials(controller.name)`; name; `title = controller.title || client.controller_title`; "Your named person for {client.name}"; contact rows (hard-coded blue hover: `hover:border-blue-300 hover:bg-blue-50/50`, value `text-blue-700`); CC-32, CC-33.
- Call-back card: `CardHeader icon={<PhoneCall />} title="Request a call back" subtitle="Rather talk it through? {first} will ring you[ on {client.phone}]."`
- "Who does what" card, subtitle "Grok keeps things moving. A person makes every judgment call."; two sections (`md:grid-cols-2`):
  - violet (`border-violet-200 bg-violet-50/50`, `aria-labelledby="grok-handles"`): `<BotAvatar bot="client_relations" size="md" />`, "What Grok handles" + `Sparkles`, "Right away, around the clock"; items: "Routine questions. Balances, what is due, where a bill stands - answered in seconds, any time."; "Document requests. Asks for the receipt or statement we are missing and files it when it arrives."; "Status updates. Tells you when a bill is paid, a month is closed or something is waiting on you."; "Reminders. Nudges you before a payment, a call or a deadline so nothing slips."
  - teal (`border-teal-200 bg-teal-50/40`, `aria-labelledby="person-handles"`): `UserRound` circle, "What a person handles", "{controller.name}, {title}"; items: "Advice. What the numbers mean for hiring, pricing, cash and big decisions."; "Approvals. Unusual entries and every month-end sign-off are reviewed by a person."; "Bad news. If something looks wrong, you hear it from a person, with a plan."; "Anything sensitive. Pay disputes, suspected fraud, changes to bank details."; "Your tax preparer and lenders. We work with them directly so you do not have to relay numbers."
  - The two heading ids (`grok-handles`, `person-handles`) are static DOM ids and must stay unique on the page.

### 5.6 Fragile points (Connect)
- `useConnectTab` relies on a synthetic `hashchange` after `replaceState`; it does not listen to `popstate` and has no polling, so a Next `<Link href="/client/connect#billing">` clicked **while already on the page** depends on the router emitting a hash change. Arriving from another route works because the hash is read on mount.
- Tab switch unmounts the tab component: form drafts, the selected slot and open dialogs are dropped; fetched data survives because the hooks live in the page.
- `meetingSlots` is only enabled on the Meetings tab.
- Optimistic append in Messages (`setData` + dedupe by id) followed by `refresh()`; `onSend` must throw on failure to keep the draft.
- Three ConfirmDialog flows (cancel call, pay invoice, disconnect) call the API directly and **rethrow** after toasting so the dialog stays open with the error; they do not use `useAction`.
- The connect flow chains a setup-step completion chosen by a regex on `step.key` and `connection.kind`, then refreshes the portal session.
- Meeting upcoming/past split and invoice overdue checks use the demo date `meta.today`, not the browser clock.
- Slot grouping depends on the server label format `"<day> - <time>"`.
- Hard-coded blue (date tiles, slot buttons, contact rows) and teal (controller avatars, "What a person handles") instead of accent tokens; violet for everything Grok.
- `MessageThread` height `h-[min(36rem,calc(100dvh_-_22rem))] min-h-[24rem]`.
- Static ids `grok-handles` / `person-handles`.

---

## 6. Cross-cutting notes for the redesign

### 6.1 Three different hash mechanisms (do not unify blindly)

| Hook | File | Used by | Listens to | Writes hash | Notes |
|---|---|---|---|---|---|
| `useHash()` | `components/client/documents/useHash.ts` | `/client/todo`, `/client/documents` | `hashchange`, `popstate`, 400 ms interval | never | returns the decoded hash; pages keep an `appliedHash` so a deep link is consumed once |
| `useHashTab(ids, fallback)` | `components/client/finances/use-hash-tab.ts` | `/client/finances` | `hashchange`, `popstate`, custom `arbor:hash-tab` | `replaceState` | snapshot `null` until subscribed; returns `ready` |
| `useConnectTab()` | `components/client/connect/tabs.ts` | `/client/connect` | `hashchange` | `replaceState` + synthetic `hashchange` | supports aliases |

### 6.2 Grok entry points (prefill is placed in the input, never auto-sent)

| Where | Prefill |
|---|---|
| Home header, Home / Finances "Ask a follow-up", Connect header | none |
| To-do header | "What needs my attention today, and why?" |
| Documents header | "What is the status of the last document I sent?" |
| Document drawer | "What is happening with {filename}, and do you need anything from me?" (drawer closes first) |
| Finances header | per tab, see CF-09 |
| Finances close card | "Walk me through how {label} went for my business." |
| Finances ledger drawer | "Explain the activity in {name} (account {code}) for {periodLabel}." (drawer closes first) |
| Receivables aging | "Which customers owe me money, and who should I follow up with first?" |
| Receivables row | "Draft a friendly payment reminder to {customer} for invoice {number} ({balance}), {days} days overdue." |
| Payables aging | "Which bills should I pay first, and can I afford them with the cash I have?" |

Three visual styles exist for the same action: shared violet `GrokButton` (Home, Finances), kit `secondary` button with a violet `Sparkles` icon (To-do, Documents, document drawer uses `ghost`), kit `outline` button (Connect).

### 6.3 File downloads and external URLs
- CSV (client-side, `downloadCsv`): P&L, balance sheet, cash flow, receivables, payables, account ledger (Finances), firm invoices (Connect > Billing; the only export that toasts).
- `.ics`: Home contact card (`download`), Connect > Meetings (`download="{id}.ics"`).
- Source files: `fileUrl("client", id)` in the document drawer ("Open original", new tab) and inside every `DocumentPreview`.
- `mailto:` / `tel:` links in Connect > Your team.

### 6.4 Hard-coded colours outside the token system
- Chart series: revenue `#2563eb`, costs `#94a3b8`, profit `#10b981` (`monthly-chart.tsx`).
- Cash-flow bridge / breakdown: `#10b981`, `#f43f5e`, `#94a3b8`, `#2563eb` (`cash-flow-tab.tsx`, applied through inline `style`).
- Tailwind palette classes used directly: kind tints (blue / amber / cyan / rose / emerald / violet / slate) in `todos-card.tsx` and `todo/helpers.ts`; balance-sheet pillars (blue / amber / emerald); connection status tiles (emerald / amber / slate); blue date tiles and slot buttons; teal controller avatars; violet Grok surfaces (`GrokButton`, `PlainEnglishCard`, Messages info strip, Team "What Grok handles").

### 6.5 Mutations and their refresh chains (quick reference)

| Action | API | After success |
|---|---|---|
| Mark setup step done (Home) | `completeSetupStep(key)` | home `refresh()` + `refreshSession()` |
| Decide a to-do | `decideTodo(id, input)` | optimistic `setData`, select neighbour, `refresh()` |
| Upload for a to-do | `uploadForTodo(id, file)` | same `handleDecided` path |
| Upload document / sample | `uploadDocument(file)` / `uploadSample(id)` | optimistic prepend, open drawer, `docs.refresh()` |
| Send message / quick question | `sendMessage(body)` | optimistic append, `messages.refresh()` |
| Book / cancel meeting | `bookMeeting(start, topic)` / `cancelMeeting(id)` | `connect.refresh()` + `slots.refresh()` |
| Report business change | `submitBusinessChange(input)` | `connect.refresh()` |
| Pay firm invoice | `payFirmInvoice(id)` | `connect.refresh()` |
| Sync / connect / disconnect account | `syncAccount` / `connectAccount` (+ `completeSetupStep`) / `disconnectAccount` | `connect.refresh()` (+ `refreshSession()` after connect) |
| Request call back | `requestCallback(reason)` | `messages.refresh()` |

### 6.6 Interactive element counts
Home 20 (CH-01..20) · To-do 30 (CT-01..30) · Finances 39 (CF-01..39) · Documents 28 (CD-01..28) · Connect 35 (CC-01..35) · total 152.
