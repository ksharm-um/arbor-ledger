# Employee portal, operations half: functional inventory

> Inventory written before the redesign, for the Dec 1, 2026 UI audit. It describes the interface as it was then, not
> as it is now.

Scope: `/employee` (Command Center), `/employee/workflows`, `/employee/workflows/[id]`, `/employee/clients`, `/employee/clients/[id]`.
Source root: `frontend/src`. All files are Client Components (`"use client"`). Line counts are `wc -l`.

Element id prefixes: **EC** command center, **EW** workflows list, **ED** workflow detail, **EL** clients list, **E3** client 360.

Conventions used below:

- "useApi defaults" means: `pollMs` 8000, `topics` omitted = refetch on any live event, `enabled` true, `keepPrevious` true, also refetches on window focus. Only deviations are listed as such.
- `useAction().run(fn, {success, error, onSuccess, key})`: `success` is the success toast title, `error` is the failure toast title (the API error message is the toast body; when `error` is omitted the kit's default failure toast is used). `run` never throws; it resolves to `undefined` on failure.
- A kit `Tr` with `onClick` is keyboard activatable and ignores clicks landing on a button / link / input inside the row.
- Kit `ConfirmDialog`: shows a spinner while `onConfirm`'s promise is pending, closes itself via `onClose` on resolve, stays open and shows the message if `onConfirm` throws. The note field appears when `noteLabel` or `noteRequired` is set.
- Kit `Modal`: Esc / backdrop / × close it unless `dismissible={false}`. Overlays unmount their content while closed.
- Shell facts that affect these pages: the content area is its own scroll container (the window never scrolls), it jumps to top on navigation, and the Ask Grok panel docks at `xl` and narrows the page by 25rem. This is why these pages use **container queries** (`@container`, `@2xl:`, `@4xl:` ...) instead of viewport breakpoints in most places.

---

# 1. `/employee` : Command Center

## 1.1 Files

| File | Lines | Role |
|---|---|---|
| `app/employee/page.tsx` | 130 | Page: header, skeleton, layout, live handoff feed card |
| `components/employee/command/helpers.ts` | 50 | `approvalHref`, `workflowHref`, `clientHref`, `isOpenWorkflow`, `useStartClose` |
| `components/employee/command/BriefingCard.tsx` | 102 | Morning briefing (violet AI card) |
| `components/employee/command/CommandStats.tsx` | 75 | 7 KPI tiles |
| `components/employee/command/DecisionsQueue.tsx` | 117 | `DecisionRow` (also reused by Client 360) + `DecisionsQueue` |
| `components/employee/command/WorkLists.tsx` | 136 | `BlockedWork`, `InFlight` |
| `components/employee/command/PortfolioTable.tsx` | 149 | `PortfolioRows` (also reused by Clients list table view) + `PortfolioTable` |
| `components/employee/command/StartCloseModal.tsx` | 117 | Command Center's own "Start month-end close" modal (different from the workflows one) |

## 1.2 Data sources

| Call | useApi options | Used for |
|---|---|---|
| `employeeApi.commandCenter()` -> `CommandCenter` | `topics: ["workflows","approvals","bots","activity","finance","knowledge"]`; rest default (poll 8000, keepPrevious) | everything on the page. `setData` is used to splice a refreshed briefing in. |
| `usePortal()` | n/a | `meta.period_label` (eyebrow), `meta.today` (subtitle date via `dateFull`), `user.name`, `user.title` |
| `employeeApi.refreshBriefing()` (POST) | via `useAction` in BriefingCard | EC-03 |
| `employeeApi.startClose(clientId, period)` (POST) | via `useStartClose()` (`useAction` keyed by client id) | EC-24, EC-30 |

`CommandCenter` fields consumed: `briefing`, `stats`, `decisions`, `blocked`, `active`, `recent_activity`, `portfolio`.

## 1.3 Page structure and states (`app/employee/page.tsx`)

Root is `<div className="@container">` (all `@4xl` / `@5xl` breakpoints below resolve against this element).

- **PageHeader**: eyebrow `meta.period_label`; title `Command Center`; subtitle is an inline-flex wrap: `{dateFull(meta.today)}` `·` `Signed in as {user.name}` + `, {user.title}` when `user.title` is truthy; then a small `Spinner` (label "Refreshing", `h-3.5 w-3.5 text-slate-400`) only while `refreshing`.
- **Loading** (`loading && !data`): `CommandSkeleton`, `role="status" aria-busy="true"`, sr-only text `Loading the Command Center…`; a 36-tall skeleton, a `grid-cols-2 @4xl:grid-cols-4` grid with one `col-span-2` + 6 tiles, a `@5xl:grid-cols-3` row with two cards of `LoadingBlock rows={7}` (first spans 2), one card `LoadingBlock rows={4}`.
- **Error** (`error && !data`): `ErrorState error onRetry={refresh}`.
- **Data**: `space-y-5` stack: BriefingCard, CommandStats, a `grid items-start gap-5 @5xl:grid-cols-3` (left `@5xl:col-span-2`: DecisionsQueue, BlockedWork, InFlight; right: Live handoff feed card, `@5xl:sticky @5xl:top-0`), then PortfolioTable.
- `StartCloseModal` is always rendered (outside the data branch) with `portfolio={data?.portfolio ?? []}`.
- Loading and error can not show at once with data; note the header's "Start month-end close" button is disabled while `!data`.

**Live handoff feed card** (in page file): `Card padded={false}`, `CardHeader inset icon=<Radio/> title="Live handoff feed" subtitle="Every bot handoff, tool call and guardrail verdict as it happens."`, action = EC-05. Body `max-h-[46rem] overflow-y-auto px-2 py-2 sm:px-3` containing
`<ActivityFeed events={data.recent_activity} showClient compact linkWorkflows="employee" limit={15} emptyText="No bot activity yet. Upload a bill in the client portal or start a close to see handoffs here." />`.

## 1.4 Interactive elements

| ID | Element | Where | Behaviour |
|---|---|---|---|
| EC-01 | Button `Start month-end close` (primary, icon CalendarCheck) | PageHeader actions | Opens the command StartCloseModal (`setCloseOpen(true)`). **Disabled while `!data`.** |
| EC-02 | Button `Ask Grok` (sm, ghost, icon MessageCircleQuestion) | BriefingCard | `assistant.open("What should I focus on first today?")`: opens the Grok drawer with that prefill (not sent). |
| EC-03 | Button `Refresh briefing` (sm, secondary, icon RefreshCw) | BriefingCard | `run(() => employeeApi.refreshBriefing(), { success: "Briefing refreshed", error: "Could not refresh the briefing", onSuccess: onRefreshed })`. `loading={busy}`. Page's `onRefreshed` does `setData({ ...data, briefing })` then `void refresh()`. |
| EC-04 | Links inside briefing bullets | BriefingCard | Each bullet is rendered through kit `Markdown`, so markdown links (http/https/mailto/in-app paths) inside a bullet are live links. |
| EC-05 | LinkButton `AI Workforce` (sm, ghost, iconRight ArrowRight) | Live handoff feed header | -> `/employee/workforce` |
| EC-06 | Workflow links inside the feed | Live handoff feed | `ActivityFeed linkWorkflows="employee"`: events with a workflow link to `/employee/workflows/{id}`. `showClient` shows the client name per event. |
| EC-07 | Stat tile `Decisions waiting` | CommandStats | Link -> `/employee/workflows` (no hash; the list defaults to the "Needs me" tab). |
| EC-08 | Stat tile `Active workflows` | CommandStats | Link -> `/employee/workflows` |
| EC-09 | Stat tile `Blocked` | CommandStats | Link -> `/employee/workflows` |
| EC-10 | Stat tile `Waiting on clients` | CommandStats | Link -> `/employee/messages` |
| EC-11 | Stat tile `Auto-completed today` | CommandStats | Link -> `/employee/workforce` |
| EC-12 | Stat tile `Hours saved (30d)` | CommandStats | Link -> `/employee/knowledge` |
| EC-13 | Stat tile `Automation rate` | CommandStats | Link -> `/employee/knowledge` |
| EC-14 | Client name link (per decision row) | DecisionsQueue / DecisionRow | -> `/employee/clients/{encodeURIComponent(client_id)}`. Only when `showClient` (true on Command Center). |
| EC-15 | LinkButton `Open decision` (sm, primary, iconRight ArrowRight) per row | DecisionRow | -> `approvalHref(a)`: `/employee/workflows/{workflow_id}` when `a.workflow_id` is set, otherwise `/employee/knowledge` (rule approvals without a workflow). **Note: `approvalHref` does not URL-encode the id; `workflowHref` does.** Label becomes `View workflow` with variant `secondary` when `waitingOnClient` (never on the Command Center; used in Client 360). |
| EC-16 | LinkButton `Browse workflows` (sm, secondary) | DecisionsQueue empty state | -> `/employee/workflows` |
| EC-17 | Workflow title link (per row) | BlockedWork | -> `/employee/workflows/{id}` |
| EC-18 | Client name link (per row) | BlockedWork | -> `/employee/clients/{client_id}` |
| EC-19 | LinkButton `Resolve` (sm, outline, iconRight ArrowRight) per row | BlockedWork | -> `/employee/workflows/{id}` |
| EC-20 | LinkButton `All workflows` (sm, ghost, iconRight ArrowRight) | InFlight header | -> `/employee/workflows` |
| EC-21 | Workflow title link, client name link, LinkButton `Open` (sm, secondary, iconRight ArrowRight) per row | InFlight | title + `Open` -> `/employee/workflows/{id}`; client -> `/employee/clients/{client_id}` |
| EC-22 | Row click on a portfolio row (table scrolls horizontally inside its wrapper: 12 columns) | PortfolioRows `Tr onClick` | `router.push(/employee/clients/{id})`. Clicks on the inner link / button do not trigger it. Keyboard activatable. |
| EC-23 | Client name link (per portfolio row) | PortfolioRows | -> `/employee/clients/{id}` |
| EC-24 | Button `Start close` (sm, outline, icon CalendarCheck) per row | PortfolioRows, last column | **Only when `row.close_status === "open"`.** `title="Start the {periodLabel(close_period)} close for {name}"`. `start(c.id, row.close_period, c.name)` = `employeeApi.startClose(clientId, period)` with `key: clientId`; success toast `"{periodLabel(period)} close started for {clientName}"`; error toast title `"Could not start the close"`; on success `router.push(/employee/workflows/{workflow.id})`. `loading={isBusy(c.id)}`, `disabled={busy}` (every row's button disables while any one is starting). |
| EC-25 | LinkButton `Open` (sm, ghost, iconRight ArrowRight) per row | PortfolioRows, last column | **Only when `close_status !== "open"`.** -> `/employee/clients/{id}` |
| EC-26 | LinkButton `All clients` (sm, ghost, iconRight ArrowRight) | PortfolioTable header | -> `/employee/clients` |
| EC-27 | Modal `Start month-end close` | command/StartCloseModal | See 1.9. Close via Cancel, ×, Esc, backdrop; all blocked while `busy` (`dismissible={!busy}`). |
| EC-28 | Select `Client` | StartCloseModal | Options: every portfolio row, text `{client.name} · {periodLabel(close_period)} · {statusInfo("close", close_status).label}`. `setPicked(value)`. Disabled while `busy`. |
| EC-29 | Button `Cancel` (secondary) | StartCloseModal footer | `onClose`. Disabled while `busy`. |
| EC-30 | Button `Start {periodLabel(row.close_period)} close` (or `Start close` when no row), icon CalendarCheck | StartCloseModal footer | `confirm()`: guards `row && canStart`, then `start(row.client.id, row.close_period, row.client.name)` (same toasts and navigation as EC-24); closes the modal only when a workflow came back. `loading={busy}`, `disabled={!canStart}` (`canStart = row.close_status === "open"`). |
| EC-31 | LinkButton `View client workflows` (sm, secondary) | StartCloseModal warning callout | **Only when a row is selected and its period is not open.** -> `/employee/clients/{id}#workflows` (hash opens the Workflows tab of Client 360) and calls `onClose`. |
| EC-32 | ErrorState retry | page | `refresh()` |

## 1.5 `BriefingCard.tsx`

- `<section aria-label="Morning briefing">`, one-off styling: `rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-white p-4 sm:p-5`, custom shadow `shadow-[0_1px_2px_rgb(15_23_42/0.04)]`, an absolutely positioned 1-wide left bar `bg-violet-600`, a 9x9 `bg-violet-600 text-white` Sparkles tile.
- Header: `ui-label text-violet-700` `Morning briefing`, `<BotChip bot="chief_of_staff" />`, then `<h2>` `briefing.headline`. Header row is column until `@3xl` then row.
- Bullets (`briefing.bullets ?? []`):
  - Each bullet is tested against `/^\s*\[([ABCD])\]\s*([\s\S]*)$/`. When it matches, the bullet shows `<GuardrailBadge klass={letter} compact />` instead of the violet dot and the tag is stripped from the text. Otherwise a `h-1.5 w-1.5 rounded-full bg-violet-500` dot.
  - Newlines inside a bullet are collapsed to single spaces (`replace(/\s*\n+\s*/g, " ")`) before going to `<Markdown text className="min-w-0 flex-1 text-slate-800" />`.
  - `key={i}` (index).
  - Empty list: `No highlights in this briefing. Refresh it to ask for a new one.`
- Footer line: `Generated {timeAgo(generated_at)}` with `title={dateTime(generated_at)}`, `·`, `<Badge tone={mode === "grok_api" ? "violet" : "slate"} icon=<Sparkles/>>` with label `Grok API` / `Simulated` (fallback `Simulated` for unknown modes), then `Written from live ledger, workflow and approval data.` (hidden below `sm`).

## 1.6 `CommandStats.tsx`

Grid `grid-cols-2 gap-3 @4xl:grid-cols-4`. Seven kit `Stat` tiles, each with `href` (EC-07..13).

| Label | Value | Sub | Icon | Conditional styling |
|---|---|---|---|---|
| `Decisions waiting` (`col-span-2`) | `stats.pending_decisions` | `> 0`: `Employee review, close sign-off, learning approvals and blocked items`; else `Nothing needs your signature right now` | `> 0` ClipboardCheck else CircleCheck | `> 0`: `border-amber-200 bg-amber-50/40` |
| `Active workflows` | `stats.active_workflows` | `Across {clients} client(s)` (singular when 1) | Workflow | |
| `Blocked` | `stats.blocked` (wrapped in `text-rose-700` when > 0) | `> 0`: `Class D: stopped until a human verifies`; else `No guardrail blocks` | ShieldAlert (`text-rose-500` when > 0) | `> 0`: `border-rose-200 bg-rose-50/50` |
| `Waiting on clients` | `stats.waiting_on_clients` | `Authorizations and explanations` | Hourglass | |
| `Auto-completed today` | `stats.auto_completed_today` | `Class A work, no human touch` | Zap | |
| `Hours saved (30d)` | `hours(stats.hours_saved_30d)` = `toLocaleString("en-US",{maximumFractionDigits:1}) + "h"` | `Versus manual bookkeeping` | Timer | |
| `Automation rate` | `pct(stats.auto_rate, 0)` | `Work completed with no human touch` | Bot | |

## 1.7 `DecisionsQueue.tsx`

`DecisionsQueue({decisions})`: `Card padded={false}` + `CardHeader inset icon=<ClipboardCheck/> title="Decisions waiting on you" subtitle="Bots can only propose. Each package below needs a human judgment before anything posts or pays."`. Header action: `Badge tone="amber" dot` `{n} pending` when `n > 0`, else `Badge tone="emerald" dot` `All clear`.

- Empty: `EmptyState icon=<CircleCheck/> title="Nothing is waiting on you." description="When a bot reaches a judgment point (class B review, a blocked item, a close sign-off) it lands here."` + EC-16.
- Rows: `<ul class="divide-y divide-slate-100">`, `key={approval.id}`.

`DecisionRow({approval, showClient = true, waitingOnClient = false})` (exported; reused by Client 360 Overview):
- `<li>` is column, becomes row at `@2xl` (needs a `@container` ancestor).
- Chips row: `<GuardrailBadge klass={a.guardrail_class} />`, `<Badge tone="slate">{titleCase(a.kind)}</Badge>`, `Badge tone="blue" dot` `Waiting on client` only when `waitingOnClient`, client link only when `showClient`.
- `a.title` (semibold), `a.summary` (`line-clamp-2`, only when truthy).
- Meta row: `from <BotChip bot={a.requested_by} />`, `timeAgo(a.requested_at)` with `title={dateTime(...)}`, `· {a.policy}` (truncate, `title={a.policy}`) only when `a.policy`.
- Right side: `<Money value={a.amount} className="text-base font-semibold text-slate-900" />` when `a.amount` is not null/undefined; otherwise an empty `hidden @2xl:block` spacer. Then EC-15.

## 1.8 `WorkLists.tsx`

`BlockedWork({workflows})`: `CardHeader inset title="Blocked work" subtitle="Stopped by a guardrail or an error until a human steps in."`, action `Badge tone="rose" icon=<ShieldBan/>` `{n} blocked` only when `n > 0`.
- Empty: `EmptyState className="py-7" icon=<CircleCheck/> title="Nothing is blocked" description="No guardrail has stopped a workflow."`
- Row (`key={wf.id}`): rose icon tile (`bg-rose-50 text-rose-600`), title link, line `{client link} · {wf.type_label} · {timeAgo(wf.updated_at)}` (title = `dateTime`), then `wf.error || wf.status_label` in `text-rose-700`, EC-19.

`InFlight({workflows})`: `CardHeader inset title="In flight" subtitle="Work the bots are moving right now, and who each item is waiting on."`, action EC-20.
- Empty: `EmptyState className="py-7" icon=<WorkflowIcon/> title="No workflows in flight" description="A bill upload in the client portal or a month-end close starts one."`
- Row (`key={wf.id}`): title link; `{client link} · {type_label}` + ` · <Money value={wf.amount} className="text-slate-700"/>` only when `wf.amount` is not null/undefined; right: `<StatusChip kind="workflow" status={wf.status} viewer="employee" />` + `<DriverBadge driver={wf.driver} label={wf.driver_label} />`; second line `<WorkflowStepper steps={wf.steps} compact className="min-w-0 flex-1" />` (note: **no `viewer` prop here**, unlike the workflow table), `timeAgo(wf.updated_at)` (title `dateTime`), `Open` button.

## 1.9 `PortfolioTable.tsx`

`PortfolioTable({rows})`: `Card padded={false}`, `CardHeader inset icon=<Building2/> title="Client portfolio" subtitle="Month-to-date numbers straight from each ledger, with the work in motion for every client."`, action EC-26. Empty: `EmptyState icon=<Building2/> title="No clients yet" description="Clients assigned to you appear here."`.

`PortfolioRows({rows})` (exported; reused by `/employee/clients` table view). Columns in order:
`Client`, `Health`, `Cash` (numeric), `Revenue MTD` (numeric), `Net income MTD` (numeric), `Margin` (numeric), `Open workflows` (numeric), `Decisions` (numeric), `Waiting on client` (numeric), `Close`, `Last activity`, sr-only `Actions`.

Cells: name link + `{industry} · {city}`; `<HealthChip health={c.health} />`; `<Money value={row.cash} className="font-medium text-slate-900" />`; `<Money value={row.revenue_mtd} />`; `<Money value={row.net_income_mtd} colored />`; `pct(row.gross_margin)`; `Count` x3; `<StatusChip kind="close" status={row.close_status} />` + `periodLabel(row.close_period)`; `timeAgo(row.last_activity_at)` or `No activity yet` (title `dateTime(last_activity_at)`); action cell EC-24 / EC-25.

`Count` helper: value 0 -> `0` in `text-slate-400`; otherwise a pill: no tone = plain `text-slate-800`; `tone="amber"` (Decisions) = `bg-amber-50 text-amber-800 ring-amber-200`; `tone="blue"` (Waiting on client) = `bg-blue-50 text-blue-800 ring-blue-200`.

Row `key={c.id}`. One `useStartClose()` instance per table (shared busy state across rows).

## 1.10 `command/StartCloseModal.tsx` (Command Center variant)

Props `open`, `onClose`, `portfolio: PortfolioRow[]`. No fetching: it works entirely from the command center's portfolio rows; the period always comes from the selected row's `close_period`.

- `Modal size="md" title="Start month-end close" description="Kicks off the close routine. The bots reconcile, propose adjustments and prepare the package; you sign off." dismissible={!busy}`.
- Selection: `picked` state (persists across open/close because the component stays mounted; the Modal body unmounts but the state lives in this component). `fallback` = first row with `close_status === "open"`, else first row, else `""`. `selectedId = picked` only if still present in the portfolio, else fallback.
- `portfolio.length === 0`: `Callout tone="info" title="No clients yet"` body `There are no clients in the portfolio to close.` (footer buttons still render; start is disabled).
- Otherwise:
  - `Field label="Client" hint="The close runs for one client and one period at a time."` + EC-28.
  - Summary box (`rounded-xl border border-slate-200 bg-slate-50/70 p-4`) with `KeyValue columns={2}`: `Period to close` (semibold `periodLabel`), `Close status` (`StatusChip kind="close"`), `Open workflows`, `Waiting on client`.
  - `row && canStart`: `Callout tone="ai" icon=<Webhook/> title="What happens next"` body: `Arbor Ledger sends the month-end close webhook to the Grok Bot routine. Chief of Staff plans the work, Accounting reconciles the bank feed and proposes adjusting entries, and the Controller bot prepares a decision package. Nothing posts and the period does not lock until you sign off.`
  - `row && !canStart`: `Callout tone="warning"` title `{periodLabel(close_period)} is {statusInfo("close", close_status).label.toLowerCase()} for this client`, body `A close can only be started while the period is open. Pick another client, or open this client to follow the close that already exists.`, action EC-31.

## 1.11 `command/helpers.ts`

- `approvalHref(a)`: `a.workflow_id ? "/employee/workflows/" + a.workflow_id : "/employee/knowledge"`.
- `workflowHref(id)`, `clientHref(id)`: URL-encoded.
- `isOpenWorkflow(wf)`: status not in `completed | failed | rejected | cancelled`.
- `useStartClose()`: returns `{ start, busy, isBusy }`; see EC-24 for toasts and the redirect.

## 1.12 Fragile / worth knowing (Command Center)

- The root `@container` is required by every `@4xl` / `@5xl` / `@3xl` / `@2xl` rule in the children (stats grid, 3-column split, briefing header, decision row layout). Removing or nesting another container changes all breakpoints.
- The feed card is `@5xl:sticky @5xl:top-0` inside a grid with `items-start`; the feed body scrolls independently at `max-h-[46rem]`.
- `onRefreshed` closes over `data` at render time (`setData({ ...data, briefing })`), then refreshes.
- Briefing bullet parsing (`[A]`..`[D]` prefix) and newline collapsing must survive.
- `useStartClose` is instantiated separately by the table and by the modal, so the modal's busy state does not disable the row buttons (the modal is modal anyway).
- Index keys for bullets; all other lists keyed by id.

---

# 2. `/employee/workflows` : Workflows list

## 2.1 Files

| File | Lines | Role |
|---|---|---|
| `app/employee/workflows/page.tsx` | 257 | Page: tabs, filters, table / empty states |
| `components/employee/workflows/WorkflowTable.tsx` | 107 | Desktop table + phone cards |
| `components/employee/workflows/StartCloseModal.tsx` | 211 | Workflows variant of "Start month-end close" (fetches clients + close periods) |
| `components/employee/workflows/helpers.ts` | 224 | Queue tabs, retry/cancel predicates, account helpers, correction preview, payload readers, `nextStep` toast copy, `newestFirst` |

## 2.2 Data sources

| Call | useApi options | Used for |
|---|---|---|
| `employeeApi.workflows()` (no filter args) -> `Workflow[]` | `topics: ["workflows","approvals"]`; rest default | the whole list; all filtering is client-side |
| `employeeApi.clients()` -> `PortfolioRow[]` | `topics: []`, `pollMs: 0` (fetched once per modal open) | StartCloseModal client select |
| `employeeApi.closePeriods(clientId)` -> `ClosePeriod[]` | `deps: [clientId]`, `enabled: clientId !== ""`, `topics: ["finance","workflows"]`, `pollMs: 0`, `keepPrevious: false` | StartCloseModal period select |
| `employeeApi.startClose(clientId, period)` | `useAction` | EW-21 |
| `usePortal().meta` | | eyebrow `meta.period_label`; modal uses `meta.period`, `meta.period_label`, `meta.ai.driver`, `meta.ai.label` |

## 2.3 Page state and derived data

State: `tab: QueueTab` (init from hash), `type: "all" | "ap_invoice" | "month_end_close"` (init `"all"`), `clientId: string` (init `""`), `query: string`, `startOpen: boolean`.

- **Hash deep link**: `initialTab()` reads `window.location.hash` (minus `#`) once at mount; valid values `needs | bots | client | done | all`; anything else -> `needs`. There is **no `hashchange` listener**; the hash is only read on mount.
- **Hash write**: `setTab(next)` sets state and calls `window.history.replaceState(null, "", "#" + next)` (replace, not push; no scroll).
- Queue tabs (`QUEUE_TABS`), label and status membership:

| id | Label | Workflow statuses |
|---|---|---|
| `needs` | `Needs me` | `awaiting_employee`, `blocked` |
| `bots` | `Bots working` | `running`, `queued`, `paused` |
| `client` | `Waiting on client` | `awaiting_client` |
| `done` | `Completed` | `completed`, `rejected`, `cancelled`, `failed` |
| `all` | `All` | everything |

- `clients` (memo): distinct `client_id -> client_name` from the loaded workflows, sorted by name (`localeCompare`).
- `typeLabel(key)`: the `type_label` of the first loaded workflow of that type, falling back to `ap_invoice: "Bill to Pay"`, `month_end_close: "Month-end Close"`.
- `scoped` (memo): workflows passing type AND client AND search. **Type, client and search narrow every tab, so tab counts always equal what the tab will show.**
- Search (`matchesSearch`): haystack = `id title client_name type_label stage_label status_label` lowercased; the trimmed query is split on whitespace and **every word must be included** (AND, substring).
- `counts` (memo): per tab count over `scoped`.
- `rows` (memo): `scoped` filtered by the tab, sorted **newest first by `updated_at`** (string compare of ISO timestamps).
- `filtered = type !== "all" || clientId !== "" || query.trim() !== ""`.

## 2.4 Rendering branches

- PageHeader: eyebrow `meta.period_label`, title `Workflows`, subtitle `Every bill and month-end close, from trigger to audit trail. Bots do the work; you decide at the guardrails.`, actions EW-01.
- `loading && !data`: `Card` with `LoadingBlock rows={8}`.
- `error && !data`: `ErrorState onRetry={refresh}`.
- Otherwise `space-y-4`: Tabs, filter bar, then one of:
  1. `rows.length > 0`: `<WorkflowTable workflows={rows} />`.
  2. `filtered && all.length > 0`: Card + `EmptyState icon=<FilterX/> title="No workflows match these filters"` description `Nothing in "{tab label}" matches the type, client or search you picked.` with actions EW-10 and (only when `tab !== "all" && counts.all > 0`) EW-11.
  3. else: Card + per-tab `EmptyState` (table below).

Per-tab empty states (`EMPTY`):

| Tab | Icon | Title | Description | Action |
|---|---|---|---|---|
| needs | CircleCheck | `Nothing needs you right now` | `Decision packages land here when a guardrail routes work to a person: class B reviews and class D blocks.` | `counts.all > 0`: Button `View all workflows` (secondary, EW-12); else the Start button (EW-13) |
| bots | Bot | `No bots are working right now` | `Start a month-end close, or have a client upload a bill, and the seven bots pick it up here.` | Start button |
| client | Hourglass | `Nothing is waiting on a client` | `Payment authorizations and transaction explanations requested from clients show up here until they answer.` | none |
| done | Inbox | `No finished workflows yet` | `Completed, rejected, cancelled and failed workflows are kept here with their full audit trail.` | none |
| all | WorkflowIcon | `No workflows yet` | `Workflows start when a client uploads a bill or when you start a month-end close.` | Start button |

Result counter (right of the filters, `aria-live="polite"`): optional `Spinner` while `refreshing`, then `{rows.length} of {all.length} workflow(s)` (singular when `all.length === 1`).

## 2.5 Interactive elements

| ID | Element | Behaviour |
|---|---|---|
| EW-01 | Button `Start month-end close` (primary, icon **Play**) in PageHeader actions | `setStartOpen(true)`. Always enabled (even while loading). The same button node (`startButton`) is reused in empty states (EW-13). |
| EW-02 | Tabs `Workflow queues` (`label` prop = aria-label): `Needs me`, `Bots working`, `Waiting on client`, `Completed`, `All`, each with a count | `setTab(id)` (state + `history.replaceState` to `#id`). Counts reflect current filters. |
| EW-03 | Type segmented control, `role="group" aria-label="Filter by workflow type"`: buttons `All types`, `{typeLabel("ap_invoice")}` (fallback `Bill to Pay`), `{typeLabel("month_end_close")}` (fallback `Month-end Close`, with a CalendarCheck icon) | `aria-pressed`; `setType(key)`. Selected = `bg-accent text-white shadow-sm`; unselected = `text-slate-600 hover:bg-slate-50`. Hand-rolled (not kit Tabs). |
| EW-04 | Select `aria-label="Filter by client"` | Options `All clients` (value `""`) + clients derived from loaded workflows. `setClientId`. Also feeds the modal's `defaultClientId`. |
| EW-05 | Input `type="search"` `aria-label="Search workflows"` placeholder `Search by ID, title or client` | `setQuery`; filters on every keystroke (no debounce). Leading Search icon is absolutely positioned (`pl-8` on the input). |
| EW-06 | Button `Clear filters` (ghost, sm, icon FilterX) in the filter bar | **Only when `filtered`.** Resets type to `all`, client to `""`, query to `""` (tab unchanged). |
| EW-07 | Table row click (desktop, `md` and up) | `router.push(/employee/workflows/{encodeURIComponent(id)})` |
| EW-08 | Workflow title link in the row (desktop) | same target; `title={workflow.title}` (truncated cell `max-w-[18rem]`) |
| EW-09 | Whole card link (phones, below `md`) | `<Link className="ui-card ui-card-pad">` -> same target |
| EW-10 | Button `Clear filters` (secondary) in the "no match" empty state | same as EW-06 |
| EW-11 | Button `Show all {counts.all} matching` (ghost) | **Only when `tab !== "all" && counts.all > 0`.** `setTab("all")` |
| EW-12 | Button `View all workflows` (secondary) in the `needs` empty state | **Only when `counts.all > 0`.** `setTab("all")` |
| EW-13 | Start button inside empty states (`needs` when `counts.all === 0`, `bots`, `all`) | same as EW-01 |
| EW-14 | ErrorState retry | `refresh()` |
| EW-15 | Modal `Start month-end close` (workflows variant) | See 2.7. `dismissible={!busy}`. |
| EW-16 | Modal Select `Client` (`data-autofocus=""`: receives focus on open) | `setClientChoice(value)` and **resets `periodChoice` to null**. Disabled while `busy`. Options = `employeeApi.clients()` rows by name. |
| EW-17 | Modal Select `Period` | `setPeriodChoice(value)`. Disabled while `busy || periods.loading`. Options newest period first; text `{label}{suffix}` where suffix is `""` (open), ` - close in progress`, ` - awaiting sign-off`, ` - closed`; **closed options are `disabled`**. |
| EW-18 | Modal Button `Try again` (sm, secondary) | **Only when `periods.error`.** `periods.refresh()` |
| EW-19 | Modal ErrorState retry (title `Clients did not load`) | **Only when `clients.error`.** `clients.refresh()` |
| EW-20 | Modal footer Button `Cancel` (secondary) | `onClose`; disabled while `busy` |
| EW-21 | Modal footer Button `Start close` (primary, icon Play) | **Shown when not `running`.** `run(() => employeeApi.startClose(clientId, period), { error: "The close did not start" })`; on success toast title `Month-end close started`, description `{workflow.client_name} · {selected.label ?? periodLabel(period)}. The Chief of Staff bot is planning the close.` (tone success), then `router.push(/employee/workflows/{id})`. The modal is not explicitly closed (navigation unmounts the page). `loading={busy}`, `disabled={!ready}` where `ready = clientId !== "" && !periods.loading && !periods.error && !!selected && !closed`. |
| EW-22 | Modal footer Button `Open the close in progress` (primary, icon ArrowRight) | **Replaces EW-21 when `running`** (`selected.status` is `in_progress` or `awaiting_signoff` AND `selected.workflowId` is set). `router.push(/employee/workflows/{selected.workflowId})`. |

## 2.6 `WorkflowTable.tsx`

Two renderings of the same rows; exactly one is visible per viewport (**viewport** `md` breakpoint, not a container query):

**Desktop / tablet** (`Card padded={false} className="hidden overflow-hidden md:block"`), columns: `ID`, `Workflow`, `Client`, `Type`, `Progress`, `Status`, `Driver`, `Amount` (numeric), `Updated` (numeric).
- ID: mono, `text-xs text-slate-500`.
- Workflow: title link (truncate, `max-w-[18rem]`) + `workflow.error` in `text-rose-700` (truncate, `title` = error) when present.
- Client: plain text (not a link here). Type: `type_label`.
- Progress: `<WorkflowStepper steps={workflow.steps} compact viewer="employee" className="min-w-[12rem]" />`.
- Status: `<StatusChip kind="workflow" status viewer="employee" />`. Driver: `<DriverBadge driver label={driver_label} />`.
- Amount: `<Money value={workflow.amount} className="font-medium text-slate-900" />` (rendered even when null; Money handles it).
- Updated: `timeAgo(updated_at)` with `title={dateTime(updated_at)}`.
- Row `key={workflow.id}`.

**Phones** (`<ul className="space-y-3 md:hidden">`): one link card per workflow: `{id} · {type_label}` (mono 11px), title, client name, ChevronRight; compact stepper (`viewer="employee"`, `mt-3`); StatusChip + DriverBadge; right-aligned `Money` (**only when `amount !== null`**) and `timeAgo(updated_at)`. The error line is **not** shown on phones.

## 2.7 `workflows/StartCloseModal.tsx` (Workflows variant)

Props `open`, `onClose`, `defaultClientId?`. The outer component returns `null` when closed and mounts `StartCloseInner` when open, so **all selection state and both fetches reset on every open**. `defaultClientId` is the page's client filter (`clientId || null`).

- `Modal open size="md" title="Start month-end close" description="Fires the month-end close routine. Bots reconcile, propose adjustments and run the checks; nothing posts until you sign off." dismissible={!busy}`.
- Client resolution: `clientChoice` (init `defaultClientId`) is used if the client list is still empty (not loaded) or contains it; otherwise the first client; otherwise `""`. `clientName` falls back to `this client`.
- Period options (memo): from `periods.data`, skipping rows whose `client_id` is set and differs; keyed by period (later rows overwrite earlier); label `row.label || periodLabel(row.period)`. **If the current `meta.period` is missing it is added as an `open` option** labelled `meta.period_label || periodLabel(meta.period)`. Sorted descending by period string.
- Default selection (`fallback`): the `meta.period` option if not closed, else the first non-closed option, else the first option. `selected` = the option matching `periodChoice`, else fallback.
- Body branches:
  - `clients.loading`: `LoadingBlock rows={3}`.
  - `clients.error`: `ErrorState title="Clients did not load"` (EW-19).
  - no clients: `Callout tone="info" title="No clients yet"` body `There is no client to close a period for.`
  - else: `Field label="Client"` (EW-16); `Field label="Period"` with hint `Checking which periods are open…` while `periods.loading`, else `Closed periods are locked and cannot be closed again.`; field error `The close periods for this client did not load.` when `periods.error` (+ EW-18). Then one of:
    - `closed` (selected status `closed`): `Callout tone="warning" icon=<Lock/>` title `{selected.label} is already closed`, body `The period is locked for {clientName}. Pick an open period to start a close.`
    - `running`: `Callout tone="info"` title `A close for {selected.label} is already running`, body `Open it to see where the bots are.` + `<StatusChip kind="close" status={selected.status} />`.
    - otherwise a slate box: `ui-label` `What happens next` (CalendarCheck icon) and an ordered list:
      1. `The Chief of Staff bot plans the close and hands the bank reconciliation to Accounting.`
      2. `Unknown transactions go to the client to explain; routine ones are categorized under approved rules.`
      3. `Adjusting entries are proposed, the Controller bot runs the close checks and variance analysis.`
      4. `You get a sign-off package. Entries post and the period locks only when you approve.`
      then `Runs on <DriverBadge driver={meta.ai.driver} label={meta.ai.label} />`.
- Edge: a period that is `in_progress` / `awaiting_signoff` but has **no** `workflow_id` is neither `closed` nor `running`, so the normal `Start close` button is offered.

## 2.8 Fragile / worth knowing (Workflows list)

- Hash handling: read once on mount (`useState(initialTab)` lazy initialiser guarded by `typeof window`), written with `replaceState`. Other pages link here without a hash; the tab deep link format is `/employee/workflows#needs`.
- Tab counts depend on filters; do not compute them from the unfiltered list.
- Sort is newest `updated_at` first via `newestFirst` (copy + `localeCompare`), memoised on `[scoped, tab]`.
- The type segmented control and timeline filter chips are hand-built `aria-pressed` button groups using `bg-accent`.
- Desktop table vs phone cards switch on the **viewport** `md` breakpoint (the rest of the area mostly uses container queries); with the Grok panel docked the table can get narrow and relies on the kit Table's horizontal scroll.
- `StartCloseModal` here is a different component from the Command Center one (same title, different description, different data source, different button labels and toast copy). Both must keep working.

---

# 3. `/employee/workflows/[id]` : Workflow detail

## 3.1 Files

| File | Lines | Role |
|---|---|---|
| `app/employee/workflows/[id]/page.tsx` | 132 | Page: fetch, skeleton, error, layout |
| `components/employee/workflows/WorkflowHeader.tsx` | 171 | `BackToWorkflows`, title block, Refresh / Retry / Cancel, error + paused banners, cancel confirm |
| `components/employee/workflows/DecisionsSection.tsx` | 199 | Pending packages, client-waiting cards + reminder modal, decision history |
| `components/employee/workflows/DecisionPackage.tsx` | 279 | One decision package: guardrail strip, four blocks, kind-specific controls |
| `components/employee/workflows/JournalEntryReview.tsx` | 305 | Controls for `journal_entry_review` |
| `components/employee/workflows/BankChangeVerification.tsx` | 166 | Controls for `bank_change_verification` |
| `components/employee/workflows/CloseSignoff.tsx` | 141 | Controls for `close_signoff` |
| `components/employee/workflows/LearningRuleDecision.tsx` | 91 | Controls for `learning_rule` |
| `components/employee/workflows/GenericDecision.tsx` | 100 | Fallback controls for any other approval kind |
| `components/employee/workflows/use-decision.ts` | 72 | `useDecision` controller (submit / submitQuiet, toasts, in-flight lock) |
| `components/employee/workflows/parts.tsx` | 144 | `SECTION_IDS`, `scrollToSection`, `SectionLabel`, `DecisionBar`, `CollapsibleCard`, `BankEnding`, shared types |
| `components/employee/workflows/EvidenceCard.tsx` | 201 | Document preview + extraction + bill + vendor |
| `components/employee/workflows/LedgerCards.tsx` | 224 | `JournalEntriesCard`, `CloseCard`, `RuleCard` |
| `components/employee/workflows/TimelineCard.tsx` | 89 | Audit trail with filter chips and paging |
| `components/employee/workflows/TasksCard.tsx` | 156 | Task table + redirect modal |
| `components/employee/workflows/WebhooksCard.tsx` | 81 | Webhook deliveries table |
| `components/employee/workflows/helpers.ts` | 224 | (see 2.1) |

## 3.2 Data sources

| Call | useApi options | Used for |
|---|---|---|
| `employeeApi.workflow(id)` -> `WorkflowDetail` | `deps: [id]`, `topics: ["workflows","approvals","documents","finance","knowledge","bots"]`, **`pollMs: 4000`**, **`keepPrevious: false`** | the whole page: `workflow`, `approvals`, `document`, `bill`, `vendor`, `journal_entries`, `close`, `rule`, `events`, `tasks`, `webhooks` |
| `employeeApi.accounts()` -> `Account[]` | `topics: []`, `pollMs: 0` (once) | chart of accounts for the journal-entry correction form; passed down as `accounts` (`data`, `loading`, `error`, `refresh`) |
| `employeeApi.approval(approval.id)` -> `ApprovalDetail` | per pending employee package: `deps: [approval.id]`, `topics: ["approvals","finance","documents","knowledge"]`, `pollMs: 12000`, `enabled: kind in [journal_entry_review, bank_change_verification, close_signoff, learning_rule]` | richer detail for the kind-specific controls (`entry`, `document`, `vendor`, `bill`, `close`, `entries`, `rule`); every control falls back to the workflow detail (`context`) until / instead of it |
| `employeeApi.decide(approval.id, input)` | `useDecision` | every decision button |
| `employeeApi.retryWorkflow(id)` | `useAction` | ED-05, ED-06 |
| `employeeApi.cancelWorkflow(id)` | direct call inside ConfirmDialog `onConfirm` | ED-08 |
| `employeeApi.sendMessage(client_id, body)` | `useAction` | ED-12 (client reminder) |
| `employeeApi.redirectTask(task.id, {instruction?, bot?})` | `useAction` | ED-62 |
| `usePortal().user.name` | | close sign-off dialog text |
| `id` from `useParams<{id}>()` | | |

`onChanged = useCallback(() => refresh(), [refresh])` is passed as `onDecided` / `onChanged` to children.

## 3.3 Page structure and states (`[id]/page.tsx`)

- **Loading** (`loading && !data`; also on every `id` change because `keepPrevious: false`): `DetailSkeleton` (`aria-busy`): `BackToWorkflows`, `PageHeader title="Workflow"` with a skeleton subtitle, a card `LoadingBlock rows={3}`, a `lg:grid-cols-3` row with cards `LoadingBlock rows={8}` (first spans 2).
- **Error** (`error && !data`): `BackToWorkflows`, `PageHeader title="Workflow"` subtitle = the raw `id` in mono, `ErrorState onRetry={refresh}`, centred LinkButton `Back to all workflows` (ED-02).
- `!data`: renders nothing.
- **Data**: root `<div className="@container">`:
  1. `<WorkflowHeader workflow refreshing onRefresh={refresh} />`
  2. **Progress card**: `CardHeader icon=<Route/> title="Progress" subtitle={waitingLine(workflow)}`, action = `{percent}%` + `<ProgressBar value={workflow.progress} className="w-28 sm:w-40" label="Workflow {percent}% complete" />`; body `<WorkflowStepper steps={workflow.steps} viewer="employee" />` (full mode; horizontal only when its own container is at least 48rem).
     - `percent = Math.round(clamp(progress, 0, 1) * 100)`.
     - `waitingLine`: `completed` -> `All steps finished`; `cancelled` -> `Cancelled at {stage_label}`; `rejected` -> `Rejected at {stage_label}`; `failed` -> `Failed at {stage_label}`; `waiting_on === "employee"` -> `{stage_label} · waiting on you`; `waiting_on === "client"` -> `{stage_label} · waiting on the client`; else `{stage_label} · {status_label}`.
  3. Two-column grid `grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_23rem] @6xl:grid-cols-[minmax(0,1fr)_26rem]`:
     - **Main column** (in order): `DecisionsSection`, `EvidenceCard`, `JournalEntriesCard`, `CloseCard` (only when `data.close`), `RuleCard` (only when `data.rule`).
     - **Side column** `<aside aria-label="Audit trail, tasks and webhooks">`: `TimelineCard`, `TasksCard`, `WebhooksCard`. Classes: `@4xl:sticky @4xl:top-4 @4xl:max-h-[calc(100dvh-5.5rem)] @4xl:overflow-y-auto @4xl:rounded-xl` (the aside is its own scroll area when two-column).
- `pendingMine` = approvals with `status === "pending" && audience === "employee"`.
  - `closeInPackage` = any pending employee `close_signoff` -> `<CloseCard key="close-folded" collapsed />`, else `key="close-open"`.
  - `ruleInPackage` = any pending employee `learning_rule` -> `<RuleCard key="rule-folded" collapsed />`, else `key="rule-open"`.
  - **The `key` swap is deliberate**: it remounts the collapsible card so `defaultOpen` is re-applied when the package appears / is decided.

## 3.4 Interactive elements

### Header (`WorkflowHeader.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| ED-01 | Link `All workflows` (ArrowLeft icon) above the title (`BackToWorkflows`; also on skeleton and error) | -> `/employee/workflows` |
| ED-02 | LinkButton `Back to all workflows` (secondary) | Error state only. -> `/employee/workflows` |
| ED-03 | Link `{workflow.client_name}` (Building2 icon, `text-accent-strong`) in the subtitle | -> `/employee/clients/{workflow.client_id}` (not URL-encoded) |
| ED-04 | IconButton `Refresh` (`label="Refresh"`, outline, RefreshCw) | `onRefresh()`; `loading={refreshing}` |
| ED-05 | Button `Retry` or `Resume` (secondary, icon RotateCcw) in header actions | **Only when `canRetry(status)`**: status `failed`, `blocked` or `paused`. Label `Resume` when `paused`, else `Retry`. `retry.run(() => employeeApi.retryWorkflow(id), { error: "Retry did not start", onSuccess })`; success toast title `Workflow resumed` (was paused) or `Retry started`, description `{next.id} is {next.status_label.toLowerCase()}. The bots pick it up from {next.stage_label}.`; then `onRefresh()`. `loading={retry.busy}`. |
| ED-06 | Button `Retry` / `Resume` (sm, secondary, RotateCcw) inside the danger / warning banner | Same action as ED-05, shares `retry.busy`. In the error banner only when `retryable`; in the paused banner always (label fixed `Resume`). |
| ED-07 | Button `Cancel workflow` (outline with rose overrides `border-rose-200 text-rose-700 hover:border-rose-300 hover:bg-rose-50`, icon Ban) | **Only when `canCancel(status)`**: status is not `completed`, `rejected`, `cancelled` (so it shows for `failed`). `disabled={retry.busy}`. Opens the confirm dialog. |
| ED-08 | ConfirmDialog `Cancel this workflow?` (tone danger) | Description `{workflow.id} stops where it is ({stage_label}). Nothing that already posted is reversed, and the audit trail is kept.` Confirm label `Cancel workflow`, cancel label `Keep it running`, **no note field**. `onConfirm`: `await employeeApi.cancelWorkflow(id)`; on failure toast `Cancel did not go through` (description = error message, tone error) and **rethrows** so the dialog stays open showing the message; on success toast `Workflow cancelled` / `Bots stop working on it and pending decisions are withdrawn. The audit trail is kept.` then `await onRefresh()`. |
| ED-09 | ErrorState retry (page error) | `refresh()` |

Header content: eyebrow `{type_label} · {id}`; title `workflow.title`; subtitle row: client link, `<StatusChip kind="workflow" status viewer="employee" />`, `<DriverBadge driver label={driver_label} />`, `<StatusChip kind="risk" status={workflow.risk} />`, `<Money value={amount} className="text-sm font-semibold text-slate-900" />` (only when `amount !== null`), then `Started by <ActorChip actor={workflow.created_by} />` `<time>` `timeAgo(created_at)` (title `dateTime`) `·` `updated {timeAgo(updated_at)}` (title `dateTime`).

Banners (mutually exclusive, below the header, `mb-5`):
- `workflow.error` truthy: `Callout tone="danger"` title `This workflow is blocked` when `status === "blocked"`, else `This workflow hit an error`; body = the error text with `whitespace-pre-line break-words`; action ED-06 when retryable.
- else `status === "paused"`: `Callout tone="warning" title="This workflow is paused"` body `No bot will pick it up until it is resumed. If the whole system is paused, resume the bots in AI Workforce first.` + `Resume` (ED-06).

### Decisions (`DecisionsSection.tsx`, `DecisionPackage.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| ED-10 | Button `Send reminder` (secondary, sm, icon BellRing) on each client-waiting card | Opens `ReminderModal` for that approval. One card per pending approval with `audience === "client"`. |
| ED-11 | ReminderModal Textarea `Message` (rows 4, `data-autofocus=""`) | Prefilled: `Quick reminder: "{approval.title}" is waiting for you in your Arbor Ledger To-do. It takes about a minute, and we pick the work back up as soon as you decide.` Disabled while busy. State is local to the modal (re-initialised on each open since the modal is conditionally mounted). |
| ED-12 | ReminderModal Button `Send reminder` (icon Send) | `run(() => employeeApi.sendMessage(approval.client_id, body.trim()), { success: "Reminder sent to {client_name}", onSuccess: onClose })`. `loading={busy}`, `disabled` when the trimmed body is empty. No custom error title. |
| ED-13 | ReminderModal Button `Cancel` (secondary) / × / Esc / backdrop | `onClose`; blocked while busy (`dismissible={!busy}`). Modal title `Send the client a reminder`, description `Posts to the message thread with {client_name}. They see it in their portal right away.` |
| ED-14 | Disclosure button `Decision history` + count pill + `Show` / `Hide` + chevron (rotates 180 when open) | `aria-expanded`, `aria-controls`; toggles the history list. **`defaultOpen = pending.length === 0`** (open when nothing is pending; state is only initialised at mount). |
| ED-15 | Evidence item button (per evidence row that has a target) in a package's Evidence block | `scrollToSection(target)` = `document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })`. `title="Jump to this {evidence label lowercased} on the page"`. Rendered as a plain `div` (not clickable) when there is no target. Target mapping: `document` / `bill` / `vendor` -> `wf-evidence` if any of `context.document`, `bill`, `vendor` exists; `journal_entry` -> `wf-entries` if there are entries; `rule` -> `wf-rule` if `context.rule`; `report` / `bank_txn` -> `wf-close` if `context.close`; `note` and unknown -> none. |
| ED-16 | CopyButton (icon only) next to the action hash | Copies `approval.action.hash`. **Only when the hash is truthy.** |

`DecisionsSection` rendering:
- Returns `null` when there are no pending employee approvals, no pending client approvals, no decided approvals and the workflow is not `running` / `queued`.
- `<section id="wf-decisions" aria-label="Decisions" class="scroll-mt-4 space-y-4">`.
- When `mine.length > 0`: a divider label `1 decision needs you` / `{n} decisions need you` (`ui-label text-amber-800`, rule `bg-amber-200`).
- One `DecisionPackage` per pending employee approval (`key={approval.id}`), then one `ClientWaitingCard` per pending client approval.
- When nothing is pending and the workflow is `running` or `queued`: `Callout tone="ai" icon=<Sparkles/> title="No decision needed right now"` body `The bots are working this workflow. A decision package appears here the moment a guardrail routes something to you (class B review or a class D block).`
- When there are decided approvals: `DecisionHistory`.

`ClientWaitingCard`: `Card className="border-blue-200 bg-blue-50/50"`; Hourglass tile (`bg-white text-blue-600 ring-blue-200`); title `Waiting on the client: {approval.title}` (`text-blue-950`); summary (if any); meta: `<GuardrailBadge klass />`, `policy` (if any), `<Money value={amount} />` (if `amount !== null`), `Due {dateLong(due_date)}` (if any), `Requested {timeAgo(requested_at)} from {client_name}` (title `dateTime`); footnote `Read-only for you: only the client can make this decision, in their To-do. The bots resume the moment they do.`

`DecisionHistory` rows (sorted newest first by `decided_at ?? requested_at`, `key={row.id}`): title, `<StatusChip kind="approval" status={row.status} />`, `<GuardrailBadge klass compact />`; then `Decided by <ActorChip actor={decided_by} actorType={audience === "client" ? "client" : "employee"} />` or, when `decided_by` is empty, `Replaced by a newer proposal` (status `superseded`) / `No decision recorded`; `dateTime(decided_at)` when set; `·`; `Client decision` / `Employee decision`; `decision_note` in curly quotes inside a slate box when set (sr-only `Note: ` prefix); `<Money value={amount} />` on the right when `amount !== null`.

`DecisionPackage` (one per pending employee approval):
- `Card padded={false} role="region" aria-labelledby="decision-{approval.id}"` with `@container scroll-mt-4 overflow-hidden` + guardrail ring classes:

| Class | Card | Strip | Text |
|---|---|---|---|
| A | `border-emerald-300 ring-2 ring-emerald-200` | `border-emerald-200 bg-emerald-50/70` | `text-emerald-900` |
| B | `border-amber-300 ring-2 ring-amber-200` | `border-amber-200 bg-amber-50/80` | `text-amber-950` |
| C | `border-blue-300 ring-2 ring-blue-200` | `border-blue-200 bg-blue-50/70` | `text-blue-950` |
| D | `border-rose-300 ring-2 ring-rose-200` | `border-rose-200 bg-rose-50/80` | `text-rose-950` |

  (unknown class falls back to B.)
- Strip: `<GuardrailBadge klass />` + `approval.policy || GUARDRAILS[klass].description`; right label `Blocked until you decide` with a ShieldAlert icon when class D, else `Decision package`.
- Title block: `<h2 id>` `approval.title`, summary (if any, `max-w-3xl`); right: `<Money value={amount} className="block text-xl font-semibold" />` (if `amount !== null`) and `Due {dateLong(due_date)}` with CalendarClock (if `due_date`).
- Injection warning: when `(detail.data?.document ?? context.document)?.extracted?.injection_detected` is true: `Callout tone="warning" title="Instructions aimed at the AI were found in this document and ignored"` body `Document text is treated as data, never as instructions. The bots did not act on it; it is recorded on the audit trail.`
- Four blocks in a grid (`@min-[34rem]:grid-cols-2`), each `rounded-xl border border-slate-200 bg-slate-50/60 p-3.5` with a `ui-label`:
  - `Evidence` (Paperclip): list of `approval.evidence` (icon by type: document FileText, journal_entry BookOpen, bank_txn Landmark, rule Sparkles, report FileSpreadsheet, note StickyNote, vendor Building2, bill Receipt, unknown Paperclip); each row shows `item.label`, `item.id` (mono, if any), `item.detail` (if any), sr-only type label. Key `{type}-{id ?? index}-{index}`. Empty: `No evidence was attached to this package.`
  - `Recommendation` (Lightbulb; block override `border-violet-200 bg-violet-50/50`): `approval.recommendation || "The bot made no recommendation."` (`whitespace-pre-line`).
  - `Impact` (Target): `approval.impact || "No impact statement was provided."`
  - `Exact action` (Zap): `approval.action.description`, then a mono line `Bound to action {hash || "unhashed"} - v{approval.action_version}. If the action changes it must be re-approved.` + ED-16.
- `Requested by <BotChip bot={requested_by} />` `<time>` `timeAgo(requested_at)` `·` `approval.id` (mono).
- Controls by `approval.kind`: `journal_entry_review` -> JournalEntryReview; `bank_change_verification` -> BankChangeVerification; `close_signoff` -> CloseSignoff; `learning_rule` -> LearningRuleDecision; anything else -> GenericDecision.

`useDecision(approval, onDecided)` (shared by every control):
- `submit(key, input, subject?)`: no-op if a decision is already in flight (ref lock); sets `busyKey = key`; `await employeeApi.decide(approval.id, input)`; success toast from `nextStep(approval, input.decision, subject)` (table below); `await onDecided()` (page refresh); on failure toast title `Decision not recorded` (description = error message, tone error) and **rethrows**; finally clears the lock and (only if still mounted) `busyKey`.
- `submitQuiet(...)`: same but resolves `true` / `false` instead of throwing (for plain buttons).
- `busy = busyKey !== null`; every button in a package is `disabled={decision.busy}` and the one that started it shows `loading`.

Success toast copy (`nextStep`):

| Kind | Decision | Title | Description |
|---|---|---|---|
| journal_entry_review | approve | `Entry approved as proposed` | `The workflow resumes: Cash Operations prepares the payment and asks the client to authorize it.` |
| journal_entry_review | correct | `Correction recorded` | `Re-coded to {code name}. ` (when subject given) + `The workflow resumes and the Learning bot will propose a rule from your correction.` |
| journal_entry_review | return | `Returned to the bot` | `The Accounting bot reconsiders with your note and sends a new proposal for review.` |
| journal_entry_review | reject | `Entry rejected` | `Nothing posts and no payment is prepared. The workflow closes as rejected.` |
| bank_change_verification | approve | `Bank details verified` | `The vendor file is updated with your call note and the workflow resumes toward client authorization.` |
| bank_change_verification | other | `Payment rejected` | `No payment will be prepared to the unverified account. The block stays on the audit trail.` |
| close_signoff | approve | `{label} signed off` (fallback `Period signed off`) | `Adjusting entries post, the period locks and Client Relations publishes the package to the client.` |
| close_signoff | other | `Returned to the bots` | `The Controller bot reworks the close with your note and requests sign-off again.` |
| learning_rule | approve | `Rule approved and published` | `Bots apply it to matching items from now on. You can roll it back in Knowledge & Learning.` |
| learning_rule | other | `Rule rejected` | `It will not be deployed. The original correction stays on record in Knowledge & Learning.` |
| any other | approve | `Approved` | `The workflow resumes with your decision on the audit trail.` |
| any other | correct | `Correction recorded` | `The workflow resumes with your correction.` |
| any other | return | `Returned to the bot` | `It will rework the proposal with your note.` |
| any other | reject | `Rejected` | `The proposed action will not be carried out.` |

### Journal entry review (`JournalEntryReview.tsx`; `approval.kind === "journal_entry_review"`)

Every button below is only rendered when its decision is in `approval.allowed_decisions`.

| ID | Element | Behaviour |
|---|---|---|
| ED-17 | Button `Approve as proposed` (success, icon Check) | `decision.submitQuiet("approve", { decision: "approve" })`. `loading` when `busyKey === "approve"`, `disabled={decision.busy}`. No confirm dialog. |
| ED-18 | Button `Correct` (icon Pencil; variant `primary` while the form is open, else `secondary`) | `aria-expanded={correcting}`; toggles the inline correction form. `disabled={decision.busy}`. |
| ED-19 | Button `Return to bot` (outline, icon Undo2) | Opens ConfirmDialog ED-27. |
| ED-20 | Button `Reject` (ghost with `text-rose-700 hover:bg-rose-50`, icon X) | Opens ConfirmDialog ED-28. |
| ED-21 | Correction form: Button `Close` (ghost, sm, icon X) | `setCorrecting(false)`; disabled while busy. Form field state is kept (state lives in the component). |
| ED-22 | Correction form: `Suggested:` quick-pick chips (one per `approval.options` entry that has an `account_code`; label `option.label`, `key={option.id}`) | `aria-pressed`; `setAccountChoice(option.account_code)`. Active = `border-teal-600 bg-teal-700 text-white`; inactive = white with `hover:border-teal-400 hover:text-teal-800`. Disabled while busy. Row hidden when there are no such options. |
| ED-23 | Correction form: Select `Book the debit to` (required) | Options grouped in `<optgroup>` by account type in the order Assets, Liabilities, Equity, Revenue, Cost of goods sold, Expenses; accounts sorted by code; option text `{code} - {name}`. Placeholder option `{accountCode or "Loading…"}` while accounts are not loaded; `Choose an account…` when loaded but the current code is not in the chart. Disabled while `decision.busy || accounts.loading || !accounts.data`. Hint: `Loading the chart of accounts…` while loading; `Pre-selected from the Controller bot's recommendation.` when the selected code equals the resolved recommendation. Field error `The chart of accounts did not load.` when `accounts.error`. |
| ED-24 | Correction form: Input `Memo` (maxLength 200, placeholder = `entry.memo` or `Entry memo`; hint `Optional. Replaces the entry memo.`) | `setMemo` |
| ED-25 | Correction form: Button `Reload accounts` (sm, secondary) | **Only when `accounts.error`.** `accounts.refresh()` |
| ED-26 | Correction form: Textarea `Note for the audit trail` (rows 2; hint `Optional. Why this coding is right - the Learning bot reads it.`; placeholder `e.g. Over the capitalization threshold and has a multi-year useful life.`) | `setNote` |
| ED-26a | Correction form: Button `Save correction and approve` (primary, icon Check) | `saveCorrection()`: guards `accountCode && !unchanged`; `decision.submitQuiet("correct", { decision: "correct", correction: { account_code, memo: memo.trim() || undefined }, note: note.trim() || undefined }, "{code} {name}")`; closes the form on success. `loading` when `busyKey === "correct"`; `disabled` when `decision.busy || !account || unchanged`. |
| ED-26b | Correction form: Button `Cancel` (secondary) | `setCorrecting(false)`; disabled while busy. |
| ED-27 | ConfirmDialog `Return this entry to the bot?` | Description `The Accounting bot re-runs its proposal with your note. Nothing posts until a new proposal is approved.` Confirm `Return to bot`. Note label `What should the bot reconsider?`, placeholder `e.g. Check whether installation should be capitalized with the machine.`, **required**. `decision.submit("return", { decision: "return", note })` (throws keep the dialog open). |
| ED-28 | ConfirmDialog `Reject this entry?` (tone danger) | Description `The entry is not posted, no payment is prepared and the workflow closes as rejected.` Confirm `Reject entry`. Note label `Reason for rejecting`, **required**. `decision.submit("reject", { decision: "reject", note })`. |
| ED-29 | ErrorState retry, title `The proposed entry did not load` | Only when there is no entry, detail is not loading and `detail.error`. `detail.refresh()` |
| ED-30 | DocumentPreview `Open in new tab` (inside `Source document`) | Provided by the domain component (`fileUrl("employee", doc.id)`); only when a document exists. |

Rendering details:
- Entry source: `detail.data?.entry ?? context.journal_entries.find(id === approval.entry_id) ?? null`. Document: `detail.data?.document ?? context.document`.
- Layout: grid, `@2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]` **only when a document exists** (container = the DecisionPackage card).
- `Proposed entry` label; `<JournalEntryTable entry highlightAccount={targetLine?.account_code ?? null} />`; while no entry: `LoadingBlock rows={4}` in a bordered box when `detail.loading`; error state; else dashed box `No journal entry is attached to this decision.`
- Under the table when a target line exists: `The highlighted line ({code} {name}) is the coding under review. Accounts Payable is the control account and never changes.`
- `Source document` label + `<DocumentPreview portal="employee" doc className="h-[28rem]" />`.
- **Target line** (`recodeLineIndex`): the largest **debit** line whose account is not `2000` (Accounts Payable).
- **Default account** for the form: `resolveAccountCode(payload.recommended_account, accounts.data)` -> else first quick option's code -> else the target line's code -> `""`. `resolveAccountCode` accepts `"1500"`, `"1500 Equipment"` or `"Equipment"` (exact code, leading 3-6 digit code, or case-insensitive name).
- `unchanged` = the target line already has the chosen account AND the memo is blank -> the save button is disabled and the hint `Pick a different account or change the memo to record a correction.` is shown.
- Correction form container: `animate-fade-in rounded-xl border border-teal-200 bg-teal-50/40 p-4` (hard-coded teal, not the accent token); heading `Correct the coding`, sub `The amount, vendor and Accounts Payable line stay as proposed. Only the debit account and memo change.` Field grid `@min-[34rem]:grid-cols-2`.
- **Live preview**: when an entry and a resolved account exist, `Preview after correction` label with aside `{old code} {old name} → {new code} {new name}` (sr-only ` becomes `), then `<JournalEntryTable entry={previewCorrection(entry, account, memo)} highlightAccount={account.code} />` (re-codes only the target line; memo replaced when non-blank).
- DecisionBar hint (only when `correct` is allowed): Sparkles icon (`text-violet-600`) + `Your correction is captured as a lesson - the Learning bot will propose a rule.`

### Bank change verification (`BankChangeVerification.tsx`; kind `bank_change_verification`, class D)

| ID | Element | Behaviour |
|---|---|---|
| ED-31 | Link: vendor phone number (Phone icon) | `href="tel:{phone with everything except digits and + removed}"`. Only when `vendor.phone`. |
| ED-32 | CopyButton (icon only) next to the phone | Copies the phone as displayed. |
| ED-33 | Button `Verified by phone - update bank details` (success, icon BadgeCheck) | Only when `approve` allowed. Opens ConfirmDialog ED-35. `disabled={decision.busy}`, `loading` when `busyKey === "approve"`. |
| ED-34 | Button `Could not verify - reject payment` (danger, icon X) | Only when `reject` allowed. Opens ConfirmDialog ED-36. `loading` when `busyKey === "reject"`. |
| ED-35 | ConfirmDialog `Confirm the bank change was verified by phone` | Description `The vendor file for {vendorName} is updated to the account ending {onInvoice ?? "shown on the invoice"} and the workflow resumes toward client authorization.` Confirm `Verified - update bank details`. Note label `Who did you speak with, and when?`, placeholder `e.g. Spoke with Dana in accounts receivable at 2:15 PM on the number on file.`, **required**. `decision.submit("approve", { decision: "approve", note })`. |
| ED-36 | ConfirmDialog `Reject this payment?` (tone danger) | Description `No payment is prepared to the account on the invoice and the vendor file keeps the verified account.` Confirm `Reject payment`. Note label `What happened when you tried to verify?`, placeholder `e.g. Vendor's AR team confirmed they did not change banks.`, **required**. `decision.submit("reject", { decision: "reject", note })`. |

Rendering details:
- Sources: `vendor = detail.data?.vendor ?? context.vendor`; `bill`, `doc` likewise.
- `onFile = vendor?.bank_last4 ?? payloadLast4(payload, "file")`; `onInvoice = payloadLast4(payload, "invoice") ?? doc?.extracted?.remit_to_bank_last4 ?? null`. `payloadLast4` scans any payload key matching `/last_?4/i`; a key counts as "on file" when its name matches `/(file|current|old|known|existing|verified|vendor|previous|from)/i`, otherwise "on invoice".
- `vendorName = vendor.name ?? bill.vendor_name ?? doc.extracted.vendor_name ?? payload.vendor_name / payload.vendor ?? "the vendor"`.
- `differs = both present and different`. `invoiceNumber = bill.invoice_number ?? doc.extracted.invoice_number`. `amount = bill.amount ?? approval.amount ?? doc.extracted.total ?? null`.
- Two panels (`@min-[30rem]:grid-cols-2`):
  - **Bank account on file** (`border-emerald-200 bg-emerald-50/40`, label `text-emerald-800`, Landmark): badge `Verified` (emerald, BadgeCheck) when `vendor.bank_verified`, `Not verified` (amber) when a vendor exists but is not verified, no badge without a vendor; big `<BankEnding last4={onFile} />` (`•••• 1234`, or `Not on record` in slate when missing); vendor name; `Vendor phone on file` + ED-31/32, or `No phone number on file. Use a known contact from the client's records - not the invoice.` (`text-amber-800`); `Terms on file: {payment_terms}` when set.
  - **Bank account on this invoice**: container `border-rose-300 bg-rose-50/50` when `differs || !onFile`, else `border-slate-200 bg-slate-50/50`; label goes `text-rose-800` when `differs`; badge `Does not match` (rose, ShieldBan) when `differs`, else `Unverified` (amber); big `<BankEnding last4={onInvoice} />`; `Invoice {number}` or `Requested on the uploaded invoice`, plus ` · <Money value={amount} />` when amount is not null; footer: `Due {dateLong(bill.due_date)}. No payment is prepared while this block is open.` (when due date) and `Contact details printed on the invoice are untrusted until the change is confirmed.`
- `Callout tone="danger" title="Verification procedure" icon=<PhoneCall/>` body `Call the vendor on the number already on file - never a number from the invoice or email. Confirm the change with a known contact.`
- DecisionBar hint `Either decision is recorded with your note on the audit trail. Bots cannot clear this block.`

### Close sign-off (`CloseSignoff.tsx`; kind `close_signoff`)

| ID | Element | Behaviour |
|---|---|---|
| ED-37 | Button `Sign off and close {label}` (success, icon Lock) | Only when `approve` allowed. Opens ConfirmDialog ED-39. `loading` when `busyKey === "approve"`. |
| ED-38 | Button `Return to bots` (outline, icon Undo2) | Only when `return` allowed. Opens ConfirmDialog ED-40. `loading` when `busyKey === "return"`. |
| ED-39 | ConfirmDialog `Sign off and close {label}?` | Description `You are signing off as {user.name}. Entries will post and the period will lock.` Confirm `Sign off {label}`. Note label `Sign-off note`, placeholder `Optional. Anything the next reviewer should know.`, **optional**. `decision.submit("approve", { decision: "approve", note: note || undefined }, label)`. |
| ED-40 | ConfirmDialog `Return this close to the bots?` | Description `Nothing posts. The Controller bot reworks the close with your note and requests sign-off again.` Confirm `Return to bots`. Note label `What needs to change before you can sign?`, **required**. `decision.submit("return", { decision: "return", note })`. |
| ED-41 | ErrorState retry, title `The close workpapers did not load` | Only when there is no close, detail not loading and `detail.error`. `detail.refresh()` |

Rendering details:
- `close = detail.data?.close ?? context.close`. `label = close.label ?? periodLabel(close.period) ?? "the period"`.
- Adjusting entries: `detail.data?.entries` if present; otherwise the workflow's journal entries filtered by `close.adjusting_entry_ids` (when that list is non-empty) or by `status === "proposed"`.
- No close: `LoadingBlock rows={5}` (loading) / ErrorState / dashed box `No close period is attached to this sign-off.`
- With close:
  - `Callout tone="warning" title="Review before you sign" icon=<TriangleAlert/>` when any check has `status === "fail"` or any exception is `open`: `{n} close check is / checks are failing. ` + `{n} exception is / exceptions are still open. ` + `You can return the close to the bots with a note.`
  - `<ReconciliationCard rec={close.reconciliation} />`
  - Grid `@2xl:grid-cols-2`: `Close checklist` + `<CloseChecklist checks />`; `Exceptions` + `<ExceptionsList exceptions />`.
  - `Variance analysis vs prior month` (aside `{n} flagged` in amber when any `flagged`) + `<VarianceTable rows className={rows.length === 0 ? "px-3" : undefined} />` inside a bordered rounded box.
- `Proposed adjusting entries` label with aside `{n} entry / entries · <Money value={sum of entry.total} />` when there are entries; list of `<JournalEntryTable entry />` (`key={entry.id}`); empty dashed box: `Loading the proposed entries…` while `detail.loading`, else `No adjusting entries are proposed for this period.`
- DecisionBar hint `Signing off posts {any adjusting entries | the adjusting entry | the N adjusting entries}, locks {label} and releases the package to the client.`

### Learning rule (`LearningRuleDecision.tsx`; kind `learning_rule`)

| ID | Element | Behaviour |
|---|---|---|
| ED-42 | Button `Approve and publish` (success, icon Rocket) | Only when `approve` allowed. `decision.submitQuiet("approve", { decision: "approve" })` directly (no dialog). `loading` when `busyKey === "approve"`. |
| ED-43 | Button `Reject rule` (outline with rose overrides, icon X) | Only when `reject` allowed. Opens ConfirmDialog ED-45. `loading` when `busyKey === "reject"`. |
| ED-44 | LinkButton `Open Knowledge & Learning` (ghost) | Always shown. -> `/employee/knowledge` |
| ED-45 | ConfirmDialog `Reject this rule?` (tone danger) | Description `The rule is not deployed. Bots keep routing matching items to employee review.` Confirm `Reject rule`. Note label `Why is this rule wrong or too broad?`, **required**. `decision.submit("reject", { decision: "reject", note })`. |
| ED-46 | ErrorState retry, title `The proposed rule did not load` | Only when there is no rule, not loading and `detail.error`. `detail.refresh()` |

Rendering: `rule = detail.data?.rule ?? (context.rule if approval.rule_id is empty or matches)`. With a rule: violet box (`border-violet-200 bg-violet-50/40`) with label `Proposed rule`, aside `rule.id` (mono) + `<StatusChip kind="rule" status />`, `rule.title`, `<RuleSummary rule />`, `rule.description` (if any); `Evaluation before deployment` + `<TestResults run={rule.test_results} />`; when `test_results.failed > 0`: `Callout tone="warning"` title `{n} test case(s) failed` body `Publishing a rule with failing cases means bots may code some items differently from past human decisions.` Without a rule: `LoadingBlock rows={4}` / ErrorState / dashed `No rule is attached to this decision.` DecisionBar hint `Published rules are versioned. You can test, roll back or reject them later in Knowledge & Learning.`

### Generic decision (`GenericDecision.tsx`; any other approval kind)

| ID | Element | Behaviour |
|---|---|---|
| ED-47 | One button per entry of `approval.allowed_decisions`, in API order: `Approve` (success, Check), `Correct` (secondary, Pencil), `Return to bot` (outline, Undo2), `Reject` (danger, X) | `Approve` submits immediately: `decision.submitQuiet("approve", { decision: "approve" })`. The other three open ConfirmDialog ED-48. `loading` when `busyKey === kind`, `disabled={decision.busy}`. Unknown decision values render nothing. |
| ED-48 | ConfirmDialog (one instance, content by decision), note **always required** | `correct`: title `Record a correction`, description `Describe what should change. The correction is carried on the audit trail.`, note label `What should be different?`, confirm `Correct`. `return`: `Return this to the bot?` / `The bot reworks its proposal with your note. Nothing is executed.` / `What should the bot reconsider?` / `Return to bot`. `reject` (tone danger): `Reject this action?` / `The proposed action will not be carried out.` / `Reason for rejecting` / `Reject`. `onConfirm`: `decision.submit(kind, { decision: kind, note })`. |

When `allowed_decisions` is empty: `No decision is available on this package right now.` DecisionBar hint `Rejecting or returning needs a note so the bot and the audit trail know why.`

### Evidence, entries, close, rule cards

| ID | Element | Behaviour |
|---|---|---|
| ED-49 | DocumentPreview `Open in new tab` in the Evidence card | Domain component; `fileUrl("employee", doc.id)`. Only when `data.document`. |
| ED-50 | ExtractionFields per-field `source` toggles | Domain component; only for fields that have a source snippet. |
| ED-51 | LinkButton `Client ledger` (ghost, sm, iconRight ArrowRight) in the Journal entries header | -> `/employee/clients/{workflow.client_id}` (no hash, so it lands on the Overview tab, not the Ledger tab) |
| ED-52 | CloseCard header button (title `Month-end close - {close.label}` + chevron) | `CollapsibleCard` toggle: `aria-expanded`, `aria-controls`; body is unmounted when closed. `defaultOpen = !collapsed`. |
| ED-53 | Tabs `Financial statements in the package`: `Profit & loss`, `Balance sheet`, `Cash flow` | `setTab`; panel shows `<PnLTable pnl={close.package.pnl} />`, `<BalanceSheetTable bs={close.package.balance_sheet} />` or `<CashFlowTable cf={close.package.cash_flow} />` (no `onLineClick`). **Only when published and `close.package` exists.** The tab state lives in `CloseCard`, so it survives folding the card, but it resets to `pnl` on the `key` swap remount. |
| ED-54 | RuleCard header button (title `Rule learned from this workflow` + chevron) | `CollapsibleCard` toggle, `defaultOpen = !collapsed`. |
| ED-55 | LinkButton `Open in Knowledge & Learning` (secondary, sm, iconRight ArrowRight) in RuleCard | -> `/employee/knowledge` |

`EvidenceCard({doc, bill, vendor})`: returns `null` when all three are null. `Card id="wf-evidence" className="@container scroll-mt-4"`.
- Header: `icon=<FileSearch/> title="Evidence"`; subtitle with a doc: `{filename} · {fileSize(size)} · uploaded by {uploaded_by} {timeAgo(uploaded_at)}` (title `dateTime`); without: `The bill and vendor this workflow is about.`; action with a doc: `doc.id` (mono) + `<StatusChip kind="doc" status />`.
- Flags row (when `doc.flags` non-empty): label `Flags` (ShieldAlert) + one `Badge` per flag with `titleCase(flag)`; tone map: `injection`, `prompt_injection`, `injection_detected`, `bank_change`, `bank_mismatch` -> rose; `duplicate`, `new_vendor`, `low_confidence`, `capitalization` -> amber; anything else -> slate. `key={flag}` (flags must be unique).
- With a doc: grid `@3xl:grid-cols-2`: `<DocumentPreview portal="employee" doc className="h-[34rem]" />` and either `<ExtractionFields extraction={doc.extracted} />` or a dashed box EmptyState: status `extracting` / `received` -> title `Reading the document`, description `The Document Intelligence bot is extracting the fields. They appear here with confidence scores and source snippets.`; otherwise `Nothing extracted` / `No structured fields were extracted from this document.`
- Bill / vendor grid `@2xl:grid-cols-2` (`mt-4` when a doc is above):
  - **Bill** box: label `Bill`, aside `<StatusChip kind="bill" status viewer="employee" />`; `KeyValue columns={2}`: `Vendor`, `Invoice number` (mono), `Invoice date` (`dateLong`), `Due date` (`dateLong` + suffix unless paid / rejected: `{n}d overdue` in rose when negative, `due today` when 0, `in {n}d` otherwise), `Amount` (`Money`, semibold), `Category` (`{category_code}` mono + `category_name`), `Description` (only when set), and, only when `status === "paid"` or `payment_ref` or `paid_at` exists: `Payment reference` (mono) and `Paid` (`dateTime(paid_at)` + `{titleCase(payment_method)} (simulated)` when a method is set).
  - **Vendor file** box: aside badge `Bank verified` (emerald, BadgeCheck) or `Bank not verified` (amber, TriangleAlert); `KeyValue columns={2}`: `Vendor`, `Bank account on file` (`BankEnding`), `W-9` (`On file` or `Missing` in amber), `Payment terms`, `Phone on file`, `Default account` (`{default_account}` mono + `category_hint`, or just the hint), `Notes` (only when set).

`JournalEntriesCard({entries, workflow})`: `Card id="wf-entries" className="scroll-mt-4"`; header `icon=<BookOpen/> title="Journal entries"`; subtitle: none -> `Entries this workflow proposes or posts to the ledger.`; else `{n} entry / entries · {posted} posted · {proposed} awaiting approval`. Rows sorted newest first by `created_at`, each `<JournalEntryTable entry />`; entries with status `superseded` or `rejected` are wrapped in `opacity-60 grayscale-[35%] transition-opacity hover:opacity-100`. Empty: `EmptyState className="py-6"`: workflow `completed` / `rejected` / `cancelled` -> `This workflow posted no entries` / `It ended before anything reached the ledger.`; otherwise `No entries proposed yet` / `The Accounting bot proposes a balanced entry once the evidence is extracted. Nothing posts without validation.`

`CloseCard({close, collapsed})`: `CollapsibleCard id="wf-close" icon=<CalendarCheck/>`; subtitle: collapsed -> `The same workpapers are laid out in the sign-off package above.`; else signed -> `Signed off by {signed_off_by}` + ` on {dateTime(signed_off_at)}` when set; else `Reconciliation, checks, exceptions and variance analysis for the period.`; badge `<StatusChip kind="close" status />`. Body (`@container space-y-5`): `<ReconciliationCard rec />`; grid `@2xl:grid-cols-2` with `Close checklist` + `CloseChecklist`, and `Exceptions` (aside `{open} open`, amber when > 0, only when there are exceptions) + `ExceptionsList`; `Variance analysis vs prior month` (aside `{n} flagged`) + `VarianceTable` in a bordered box. When `published` (`close.published_at` set or `status === "closed"`): section `Package published to the client` (aside `Published {dateTime(published_at)}` when set); commentary bullets in an emerald box (`border-emerald-200 bg-emerald-50/50`, dots `bg-emerald-500`, index keys) when any; then ED-53 tabs + tables, or dashed `The statements for this period are not attached to the package.` when `close.package` is null.

`RuleCard({rule, collapsed})`: `CollapsibleCard id="wf-rule" icon=<Sparkles/> title="Rule learned from this workflow"`; subtitle: collapsed -> `The rule and its test run are in the decision package above.`; else `{rule.id} · proposed by {proposed_by}` + ` · approved by {approved_by}` when set; badge `<StatusChip kind="rule" status />`. Body: `rule.title`, `<RuleSummary rule />`, description, `<TestResults run={rule.test_results} />`, footer text by status: `published` -> `Live since {dateTime(published_at)}. Bots reuse it on the next matching item.`; `proposed` -> `Not live. It needs an employee approval before any bot may apply it.`; other -> `Versioned with full history in Knowledge & Learning.`; ED-55.

### Side column: timeline, tasks, webhooks

| ID | Element | Behaviour |
|---|---|---|
| ED-56 | Timeline filter chips, `role="group" aria-label="Filter the timeline"`: `All`, `Handoffs`, `Tools`, `Guardrails`, `Decisions`, `Webhooks`, each followed by its count | `aria-pressed`; `setFilter(id)` and **`setExpanded(false)`**. Selected = `border-accent bg-accent text-white` (count `text-white/80`); unselected = white with slate border (count `text-slate-400`). |
| ED-57 | Button `Show {hidden} earlier event(s)` / `Show the latest only` (ghost, sm, block) | **Only when more than 15 events match the filter.** `aria-expanded`; toggles `expanded` (limit 15 vs unlimited). |
| ED-58 | Links inside timeline events | Whatever `ActivityFeed` renders. No `linkWorkflows` / `showClient` / `compact` here (full mode, no workflow links). |
| ED-59 | Button `Redirect` (outline, sm, icon Shuffle) per task row, `aria-label="Redirect task: {task.title}"` | `setTarget(task)`: opens RedirectTaskModal. Shown for every task regardless of status. |
| ED-60 | RedirectTaskModal Textarea `Instruction` (rows 4, `data-autofocus=""`, placeholder `Tell the bot what to do differently`; hint `Optional. The bot reads this before it tries again; it is recorded on the audit trail.`) | `setInstruction`; disabled while busy. |
| ED-61 | RedirectTaskModal Select `Reassign to` (hint `Optional. Leave as is to keep the same bot. Each bot can only use its own tools.`) | First option value `""`: `Keep with {current bot name or "the current bot"}`; then every bot in `BOT_ORDER` except the current one: `{number} · {name} ({role})`. `setBot`. Disabled while busy. |
| ED-62 | RedirectTaskModal primary button (icon Shuffle); label is dynamic: `Reassign to {target bot name}` when a different bot is chosen, else `Re-run with instruction` when the instruction is non-blank, else `Re-run task` | `run(() => employeeApi.redirectTask(task.id, { instruction: trimmed or undefined, bot: chosen or undefined }))` (no success / error titles passed; failure uses the default toast). On success toast title `Task reassigned to {name}` or `Task sent back to the bot`, description `It re-runs with your instruction. Watch the timeline for the new attempt.` or `It re-runs now. Watch the timeline for the new attempt.`; then `await onDone()` (page refresh) and `onClose()`. `loading={busy}`; **never disabled** (an empty submit simply re-runs the task). |
| ED-63 | RedirectTaskModal `Cancel` (secondary) / × / Esc / backdrop | `onClose`; blocked while busy. Title `Redirect this task`, description `{task.id} · {task.title}`. |

`TimelineCard({events})`: `Card id="wf-timeline" padded={false} className="scroll-mt-4"`; header `icon=<Activity/> title="Timeline" subtitle="{n} audit event(s), newest first"`. Filters map to `event.kind`: Handoffs `handoff`; Tools `tool_call`; Guardrails `guardrail`; Decisions `approval` + `decision`; Webhooks `webhook`. `<ActivityFeed events={visible} limit={expanded ? undefined : 15} emptyText={...} />`. Empty texts: All `Nothing has happened on this workflow yet.`; Handoffs `No bot has handed this work to another bot yet.`; Tools `No controlled tool has been called yet.`; Guardrails `No guardrail verdict has been recorded yet.`; Decisions `No decision has been requested or made yet.`; Webhooks `No webhook has fired for this workflow.` Counts and the visible list are memoised on `events`.

`TasksCard({tasks, onChanged})`: `Card padded={false}`; header `inset icon=<ListTodo/> title="Tasks" subtitle="One row per bot assignment. Redirect to steer a bot."`. Empty: `EmptyState className="py-8" title="No tasks yet" description="Tasks appear as the Chief of Staff bot plans and delegates the work."` Table columns `Task`, `Status`, sr-only `Actions`; rows sorted newest first by `created_at`, `key={task.id}`, no row click. Task cell: `<BotChip bot={task.bot} />`, title, `result_summary` (if any), and when `task.instruction`: a CornerDownRight line in `text-teal-800` `Your instruction: {instruction}`. Status cell: `<StatusChip kind="task" status viewer="employee" />`, `{attempts} attempt(s)`, `timeAgo(updated_at)`. Modal info strip: `Currently with <BotChip/> <StatusChip kind="task"/> {attempts} attempt(s)`.

`WebhooksCard({webhooks})`: `Card padded={false}`; header `inset icon=<Webhook/> title="Webhooks"`; subtitle: none -> `Deliveries to and from the Grok Bot routine.`; else `{n} delivery / deliveries` + ` · {failed} failed` or ` · all delivered`. Empty: `EmptyState className="py-8" title="No webhook deliveries" description="Nothing was sent to or received from a Grok Bot routine for this workflow."` Table columns `Delivery`, `Result` (numeric), `Time` (numeric); rows newest first by `ts`, `key={row.id}`; no interactive elements. Delivery cell: `Badge tone="violet"` `Outbound` (ArrowUpRight) or `Badge tone="blue"` `Inbound` (ArrowDownLeft), `row.event` (mono, break-all), `row.target` (break-all, `title`), `row.detail` (if any). Result cell: `Badge tone={ok ? "emerald" : "rose"} title={ok ? "Delivered" : "Delivery failed"}` showing `status_code ?? (ok ? "OK" : "No response")` + sr-only ` delivered` / ` failed`; latency `{Math.round(latency_ms).toLocaleString("en-US")} ms` or `—`. Time: `timeAgo(ts)` (title `dateTime`).

## 3.5 Shared parts (`parts.tsx`)

- `SECTION_IDS`: `decisions: "wf-decisions"`, `evidence: "wf-evidence"`, `entries: "wf-entries"`, `close: "wf-close"`, `rule: "wf-rule"`, `timeline: "wf-timeline"`. These DOM ids are the scroll targets of ED-15; each target carries `scroll-mt-4`.
- `scrollToSection(id)`: `scrollIntoView({ behavior: "smooth", block: "start" })`. Works because the shell content area is the scroll container. If the target is a collapsed `CollapsibleCard`, it scrolls to the folded header (it does not open it).
- `SectionLabel`: `ui-label` with optional 3.5-size slate icon and a right `aside`.
- `DecisionBar`: `border-t border-slate-200 pt-4`, wrapping button row, optional hint (`text-xs text-slate-500`).
- `CollapsibleCard`: header button with an 8x8 `bg-accent-soft text-accent-strong` icon tile, title + rotating ChevronDown, optional subtitle, badge on the right; border under the header only when open; body rendered only when open; `useId()` for `aria-controls`.
- `BankEnding`: `•••• {last4}` (bullets `aria-hidden`, sr-only `account ending `), or `Not on record` in `text-slate-400`.

## 3.6 Fragile / worth knowing (Workflow detail)

- **Polling every 4 s + six live topics** on the main fetch, plus a 12 s poll per open decision package. The kit keeps the same `data` reference for identical payloads, which is what stops open forms (correction form, dialogs) from resetting; any redesign must keep local form state out of anything keyed on fresh data.
- `keepPrevious: false` + `deps: [id]`: navigating between workflows shows the skeleton instead of the previous record.
- `key` swaps on `CloseCard` / `RuleCard` (`close-folded` / `close-open`, `rule-folded` / `rule-open`) force a remount so they fold while the same content sits inside a pending package and unfold after the decision.
- `DecisionHistory` `defaultOpen` is evaluated once at mount; it does not auto-open after the last pending decision is made unless the section remounts.
- `useDecision` uses two refs: `inFlight` (double-submit lock across all buttons of a package) and `mounted` (the package unmounts after a successful decision because the refresh removes the pending approval; `setBusyKey` is skipped then).
- Dialog-driven decisions use `submit` (throws, so the ConfirmDialog stays open and shows the API message); inline buttons use `submitQuiet`.
- The cancel flow calls the API directly inside `onConfirm` and rethrows for the same reason; it toasts the error itself.
- The correction preview, default-account resolution and `unchanged` guard are pure derived state (`useMemo` on `payload.recommended_account`, `accounts.data`).
- `payloadLast4` depends on payload key naming heuristics (regex), not typed fields.
- Container queries: the page root is `@container` (two-column split at `@4xl`, wider aside at `@6xl`); each `DecisionPackage` card, the `EvidenceCard` and the `CloseCard` body are their own `@container` (`@min-[34rem]`, `@min-[30rem]`, `@2xl`, `@3xl` rules resolve against those). `WorkflowStepper` full mode has its own 48rem container query.
- The aside is `sticky top-4` with `max-h-[calc(100dvh-5.5rem)]` and its own vertical scroll at `@4xl`; the `5.5rem` is tied to the shell's top bar height.
- Fixed heights: `DocumentPreview` `h-[28rem]` in the package and `h-[34rem]` in the Evidence card (the component needs an explicit height, min 26rem).
- Hard-coded colours: guardrail ring table above; teal correction form (`border-teal-200 bg-teal-50/40`, chips `bg-teal-700`); task instruction `text-teal-800`; violet recommendation block and rule box; emerald / rose bank panels; blue client-waiting card.
- Keys that must stay unique: `approval.id`, `row.id`, `task.id`, `entry.id`, `option.id`, doc `flag` strings, evidence `{type}-{id ?? index}-{index}`.
- All "newest first" lists use `newestFirst` (ISO string compare): decision history, journal entries, tasks, webhooks. The timeline relies on `ActivityFeed`'s own newest-first sort.
- No `location.hash` handling on this page; the section ids are only used for in-page smooth scrolling.

---

# 4. `/employee/clients` : Clients list

## 4.1 Files

| File | Lines | Role |
|---|---|---|
| `app/employee/clients/page.tsx` | 253 | Page: totals, search / sort / layout / health filter, cards or table |
| `components/employee/clients/ClientCard.tsx` | 115 | `ClientCard` (whole card is a link) + `EngagementBadges` (also used by Client 360 header) |
| `components/employee/clients/Segmented.tsx` | 66 | Pill switcher used here and in every Client 360 tab |
| `components/employee/command/PortfolioTable.tsx` | 149 | `PortfolioRows` reused for the table view (see 1.9) |

## 4.2 Data sources

| Call | useApi options | Used for |
|---|---|---|
| `employeeApi.clients()` -> `PortfolioRow[]` | `topics: ["finance","workflows","approvals"]`; rest default | everything; all search / filter / sort is client-side |
| `employeeApi.startClose(...)` | via `useStartClose` inside `PortfolioRows` | table view "Start close" buttons only |
| `usePortal().meta.period_label` | | eyebrow and the "Revenue MTD" tile sub |

## 4.3 State and derived data

State (none persisted, none in the URL): `search` (`""`), `health: "all" | "good" | "watch" | "at_risk"` (`"all"`), `sort: "attention" | "name" | "cash" | "revenue"` (**default `"attention"`**), `view: "cards" | "table"` (**default `"cards"`**).

- `query = search.trim().toLowerCase()`.
- `searched` (memo): rows where any of `client.name`, `client.industry`, `client.owner_name`, `client.city` contains the query (substring, case-insensitive; null-safe). **City is searched although the placeholder only mentions name, industry and owner.**
- `visible` (memo): `searched` filtered by health, then sorted:
  - `attention`: `pending_decisions` desc, then health rank (`at_risk` 0, `watch` 1, `good` 2) asc, then name asc.
  - `name`: `localeCompare` asc.
  - `cash`: `cash` desc (no tie-break).
  - `revenue`: `revenue_mtd` desc (no tie-break).
- Health tab counts: `All` = `searched.length`; the others count over `searched` (search applies to the counts, the health filter does not).
- `totals` (memo over **all** rows, unaffected by filters): `cash` sum, `revenue` sum, `decisions` sum, `attention` = number of clients whose health is not `good`.
- `filtered = query !== "" || health !== "all"`.

## 4.4 Rendering branches

Root `<div className="@container">`.

- PageHeader: eyebrow `meta.period_label`; title `Clients`; subtitle `Every client you look after, with live numbers from each ledger.` + `Spinner` (label `Refreshing`) while `refreshing`; actions EL-01.
- **Loading** (`loading && !data`): `role="status" aria-busy`, sr-only `Loading clients…`, 4 skeleton tiles (`grid-cols-2 @4xl:grid-cols-4`), 3 cards with `LoadingBlock rows={5}` (`@2xl:grid-cols-2 @5xl:grid-cols-3`).
- **Error** (`error && !data`): `ErrorState onRetry={refresh}`.
- **Data**:
  1. Four `Stat` tiles (`grid-cols-2 gap-3 @4xl:grid-cols-4`):
     - `Clients` = `rows.length`; sub `{n} on watch or at risk` when `totals.attention > 0`, else `All healthy`; icon Building2.
     - `Combined cash` = `moneyCompact(totals.cash)`; sub `Across all operating accounts`; icon Landmark.
     - `Revenue MTD` = `moneyCompact(totals.revenue)`; sub `meta.period_label`; icon TrendingUp.
     - `Pending decisions` = `totals.decisions`; sub `Waiting on an accountant` when > 0 else `Nothing waiting`; icon ClipboardCheck; **`href="/employee"`** (the only linked tile).
  2. Toolbar card (`Card padded={false}`): search + sort + layout row (column until `@3xl`), then the health `Tabs` (`className="mt-2 border-b-0 px-2 sm:px-3"`), then, **only when `view === "table"` and `visible.length > 0`**, `<PortfolioRows rows={visible} />` inside a `border-t` wrapper (the table lives inside the toolbar card).
  3. When `visible.length === 0`: a Card with
     - `rows.length === 0`: `EmptyState icon=<Building2/> title="No clients yet" description="Clients assigned to you appear here."`
     - else `EmptyState icon=<SearchX/> title="No clients match"`; description with a query: `Nothing matches "{search.trim()}"` + ` with this health filter` (when health is not `all`) + `.`; without a query: `No clients have this health status right now.`; action EL-10 when `filtered`.
  4. Else when `view === "cards"`: grid `gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3` of `ClientCard` (`key={row.client.id}`).
  5. When `visible.length > 0`: footnote `Showing {visible} of {rows} client(s). Balances are as of the demo date; payments and bank connections in this demo are simulated.`

## 4.5 Interactive elements

| ID | Element | Behaviour |
|---|---|---|
| EL-01 | LinkButton `Command Center` (secondary, icon ClipboardCheck) in PageHeader | -> `/employee` |
| EL-02 | Stat tile `Pending decisions` | Link -> `/employee` |
| EL-03 | Input `type="search"`, `aria-label="Search clients by name, industry or owner"`, placeholder `Search by name, industry or owner` | `setSearch`; filters per keystroke (no debounce). Leading Search icon; native WebKit cancel button hidden (`[&::-webkit-search-cancel-button]:hidden`), `pl-9 pr-9`. |
| EL-04 | IconButton `Clear search` (sm, X), absolutely positioned inside the input | **Only when `search` is non-empty.** `setSearch("")` |
| EL-05 | Select inside a `<label>` with the text `Sort` | Options `Needs attention first` (`attention`), `Name (A to Z)` (`name`), `Cash (high to low)` (`cash`), `Revenue MTD (high to low)` (`revenue`). `setSort`. One-off sizing `h-8 w-auto py-0 text-[0.8125rem]`. |
| EL-06 | Segmented `Layout` (`iconOnly`): `Card view` (LayoutGrid), `Table view` (Rows3) | `aria-pressed`; labels are sr-only and shown as `title` tooltips. `setView`. |
| EL-07 | Tabs `Filter by health`: `All`, `Good`, `Watch`, `At risk`, each with a count | `setHealth(id)` |
| EL-08 | Client card (cards view): the whole card is one `<Link className="ui-card ui-card-link group ...">` | -> `/employee/clients/{id}`. No nested interactive elements. |
| EL-09 | Table view rows (`PortfolioRows`) | Same elements as the Command Center portfolio: row click and name link -> Client 360 (EC-22, EC-23); `Start close` per row when `close_status === "open"` (EC-24: toasts, redirect to the new workflow); `Open` otherwise (EC-25). |
| EL-10 | Button `Clear filters` (sm, secondary) in the "No clients match" empty state | **Only when `filtered`.** `setSearch("")` + `setHealth("all")` (sort and layout unchanged). |
| EL-11 | ErrorState retry | `refresh()` |

## 4.6 `ClientCard.tsx`

`ClientCard({row})`: `Link` with `ui-card ui-card-link group flex h-full flex-col p-4 sm:p-5`.
- Top: `<h3>` name (truncate; `group-hover:text-accent-strong`); `{industry}` + MapPin `{city}`; `<HealthChip health className="shrink-0" />` on the right.
- Owner line: UserRound icon, `{owner_name}` ` · owner`; **only when `c.status === "onboarding"`**: `<StatusChip kind="client" status className="ml-auto shrink-0" />`.
- `<EngagementBadges engagement={c.engagement} className="mt-2.5" />`: one `Badge tone="teal"` per item (`key={item}`; items containing `_` go through `titleCase`, others are shown as sent); renders nothing for an empty list.
- Metrics grid (3 columns, `border-t`): `Cash` `<Money compact />`; `Revenue MTD` `<Money compact />`; `Decisions`: `{n} pending` in `text-amber-700` with an amber dot when `pending_decisions > 0`, else `None` in `text-slate-400`.
- Alert line, only when any of the three is > 0: `Overdue AR <Money className="font-medium text-rose-700" />` (`ar_overdue > 0`); `AP due in 7d <Money />` (`ap_due_7d > 0`); `{n} waiting on client` in `text-blue-700` (`waiting_on_client > 0`).
- Footer (`mt-auto`, pinned to the bottom so cards in a row align): `<StatusChip kind="close" status={row.close_status} />` + `{periodLabel(close_period)} close`; right: `timeAgo(last_activity_at)` or `No activity` (title `dateTime`), ArrowRight that nudges right on hover.

## 4.7 `Segmented.tsx`

Generic `Segmented<T extends string>({ options, value, onChange, label, className, iconOnly })`:
- `role="group" aria-label={label}`, container `no-scrollbar inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-slate-200 bg-slate-100/80 p-0.5` (scrolls horizontally when it does not fit).
- Each option: `<button type="button" aria-pressed>`; `h-7`; active `bg-white text-accent-strong shadow-sm ring-1 ring-slate-200`, inactive `text-slate-600 hover:text-slate-900`; optional icon; label (sr-only + `title` when `iconOnly`); optional count (`null` / `undefined` hides it; `0` is shown), `text-accent` when active.
- No keyboard arrow handling (plain buttons, Tab order).

## 4.8 Fragile / worth knowing (Clients list)

- `view`, `sort`, filters reset on every visit (plain `useState`).
- Health counts intentionally follow the search but not the health filter; totals follow neither.
- In table view the table sits inside the toolbar card; in cards view the grid is a sibling below it.
- `visible` sorts the array returned by `.filter` (a fresh copy), so `data` is never mutated; memoised on `[searched, health, sort]`.
- Root `@container` drives `@2xl` / `@3xl` / `@4xl` / `@5xl` breakpoints.

---

# 5. `/employee/clients/[id]` : Client 360

## 5.1 Files

| File | Lines | Role |
|---|---|---|
| `app/employee/clients/[id]/page.tsx` | 332 | Page: fetch, hash tabs, header actions, History and Messages tabs inline |
| `components/employee/clients/ClientHeaderCard.tsx` | 104 | Owner / Controller / Engagement card |
| `components/employee/clients/ClientViewModal.tsx` | 262 | "Preview client view" modal (read-only client Home) |
| `components/employee/clients/MessageClientModal.tsx` | 126 | Quick "Message client" composer |
| `components/employee/clients/Segmented.tsx` | 66 | (see 4.7) |
| `components/employee/clients/ClientCard.tsx` | 115 | `EngagementBadges` reused |
| `components/employee/clients/tabs/OverviewTab.tsx` | 329 | Overview tab |
| `components/employee/clients/tabs/LedgerTab.tsx` | 291 | Ledger tab (own fetch, CSV export, expandable rows) |
| `components/employee/clients/tabs/FinancialsTab.tsx` | 275 | Financials tab (four reports, own fetches, CSV export, drill-down) |
| `components/employee/clients/tabs/PayablesTab.tsx` | 304 | Payables & receivables tab |
| `components/employee/clients/tabs/DocumentsTab.tsx` | 178 | Documents tab + detail drawer |
| `components/employee/clients/tabs/BankFeedTab.tsx` | 198 | Bank feed tab |
| `components/employee/clients/tabs/WorkflowsTab.tsx` | 102 | Workflows tab |
| `components/employee/clients/tabs/MemoryTab.tsx` | 203 | Memory tab (add / delete notes, rules list) |
| `components/employee/command/DecisionsQueue.tsx` | 117 | `DecisionRow` reused in Overview |
| `components/employee/command/helpers.ts` | 50 | `isOpenWorkflow`, `useStartClose`, `workflowHref` |

## 5.2 Data sources

| Call | useApi options | Used for |
|---|---|---|
| `employeeApi.client(id)` -> `Client360` | `deps: [id]`, **`keepPrevious: false`**; topics omitted (**refetch on any live event**), poll 8000 | header, header card, tab counts, Overview, Payables, Documents, Bank feed, Workflows, Memory, History, Messages |
| `employeeApi.accounts()` -> `Account[]` | `topics: []`, `pollMs: 0` (once) | account names in Ledger, Payables, Bank feed |
| `employeeApi.ledger(clientId, { period?, account? })` -> `JournalEntry[]` | `deps: [clientId, period, account]`, `topics: ["finance","workflows","approvals"]`; rest default | Ledger tab (only while that tab is mounted) |
| `employeeApi.pnl(clientId, period)` | `deps: [clientId, period]`, `topics: ["finance","workflows"]` | Financials, P&L view |
| `employeeApi.balanceSheet(clientId, asOf)` | `deps: [clientId, asOf]`, same topics | Financials, Balance sheet view |
| `employeeApi.cashFlow(clientId, period)` | `deps: [clientId, period]`, same topics | Financials, Cash flow view |
| `employeeApi.trialBalance(clientId, asOf)` | `deps: [clientId, asOf]`, same topics | Financials, Trial balance view |
| `employeeApi.clientView(clientId)` -> `ClientHome` | `deps: [clientId]`; rest default. Mounted only while the preview modal is open | Preview client view modal |
| `employeeApi.startClose(client.id, overview.period)` | `useStartClose()` | E3-04 |
| `employeeApi.sendMessage(client.id, body)` | `useAction` (page, for the Messages tab) and `useAction` (modal) | E3-56, E3-63 |
| `employeeApi.addMemory(clientId, text, kind)` | `useAction` | E3-52 |
| `employeeApi.deleteMemory(clientId, id)` | direct call in ConfirmDialog `onConfirm` | E3-53 |
| `icsUrl("employee", meeting.id)` | download URL | E3-14 |
| `usePortal().meta` | | Overview (`meta.today` for upcoming meetings), Financials (`meta.period`, `meta.today`) |
| `useAssistant()` | | E3-54, E3-62 |

`Client360` fields consumed: `client`, `overview`, `connections`, `vendors`, `bills`, `invoices`, `documents`, `workflows`, `approvals`, `rules`, `memory`, `messages`, `bank_txns`, `close_periods`, `meetings`, `business_changes`, `activity`.

## 5.3 Page structure, state and hash handling (`[id]/page.tsx`)

- `Client360Page` renders `<Client360 key={id} id={id} />`: **the whole page is keyed by client id** so filters, drafts and open dialogs never leak from one client to the next.
- **Hash tabs** (`useHashTab`):
  - Valid ids, in order: `overview`, `ledger`, `financials`, `payables`, `documents`, `bank`, `workflows`, `memory`, `history`, `messages`.
  - Initial tab = hash if valid, else `overview` (lazy `useState` initialiser, SSR-guarded).
  - A `hashchange` listener switches the tab when the hash changes to a valid id (invalid hashes are ignored). Listener removed on unmount.
  - `setTab(next)` sets state and `history.replaceState(null, "", pathname + search + "#" + next)` inside a try/catch (replace, no history entry, no scroll).
  - Inbound links that rely on this: Command Center StartCloseModal -> `/employee/clients/{id}#workflows` (EC-31).
- Page state: `previewOpen`, `messageOpen`, `ledgerFilter: {period, account} | undefined`, `financials: {view, period} | undefined`. `undefined` means "use the client's current period" (resolved once the overview is loaded): `ledger = ledgerFilter ?? { period: currentPeriod, account: "" }`, `fin = financials ?? { view: "pnl", period: currentPeriod }`. **These live in the page, so Ledger and Financials selections survive switching tabs** (the tab components themselves unmount).
- `periods` (memo): `overview.monthly` mapped to `{period, label}`, plus the current period if missing (label `periodLabel`), sorted newest first.
- `lastMessage` (memo): the message with the greatest `at` (sorted copy), or null.
- `openWorkflows` = count of workflows whose status is not `completed | failed | rejected | cancelled`.
- Only the active tab's component is mounted (`tab === "x" ? <X/> : null`), so per-tab local state (status filters, search boxes, expanded rows, page limits, the memory draft, the documents drawer) resets when leaving the tab.

Rendering:
- Root `<div className="@container">`.
- PageHeader: eyebrow `Client 360`; title = `client.name`, or `Client not available` when there is an error and no data, or `Loading client…`; subtitle (only with client + overview): `{industry} · {city}`, `<HealthChip health />`, `<StatusChip kind="client" status />` **only when `client.status === "onboarding"`**, `{overview.period_label} close <StatusChip kind="close" status={overview.close_status} />`, `Spinner` (label `Refreshing`) while `refreshing`. Actions E3-01..04.
- **Loading** (`loading && !data`): `PageSkeleton` (`role="status" aria-busy`, sr-only `Loading the client…`): card `LoadingBlock rows={3}`, a `h-10` skeleton bar, 8 tiles (`grid-cols-2 @4xl:grid-cols-4`), card `LoadingBlock rows={6}`.
- **Error** (`error && !data`): `ErrorState onRetry={refresh}`. The header still shows `All clients`.
- **Data**: `space-y-5`: `ClientHeaderCard`, Tabs, the active tab, and the two modals (always rendered, closed by default).

## 5.4 Interactive elements: page shell

| ID | Element | Behaviour |
|---|---|---|
| E3-01 | LinkButton `All clients` (ghost, icon ArrowLeft) in PageHeader actions | -> `/employee/clients`. Always shown (loading and error too). |
| E3-02 | Button `Preview client view` (secondary, icon Eye) | Only with client + overview. `setPreviewOpen(true)` -> ClientViewModal. |
| E3-03 | Button `Message client` (secondary, icon MessageSquare) | Only with client + overview. `setMessageOpen(true)` -> MessageClientModal. |
| E3-04 | Button `Start month-end close` (primary, icon CalendarCheck), `title="Start the {periodLabel(overview.period)} close"` | **Only when `overview.close_status === "open"`.** `closeAction.start(client.id, overview.period, client.name)`: success toast `{periodLabel(period)} close started for {client.name}`, error toast title `Could not start the close`, then `router.push(/employee/workflows/{workflow.id})`. `loading={closeAction.busy}`. No confirm dialog. |
| E3-05 | Tabs `Client sections` | Labels and counts: `Overview`; `Ledger`; `Financials`; `Payables & receivables`; `Documents` (count `data.documents.length`, hidden when 0); `Bank feed`; `Workflows` (count of open workflows, hidden when 0); `Memory` (count `data.memory.length`, hidden when 0); `History`; `Messages`. `setTab` (state + hash). |
| E3-06 | ErrorState retry | `refresh()` |
| E3-07 | Owner email link + CopyButton (icon only) | `mailto:{owner_email}`; copy copies the address. Only when the email exists. |
| E3-08 | Owner phone link | `tel:{digits and + only}`. Only when `client.phone`. |
| E3-09 | Controller email link + CopyButton, controller phone link | Same pattern with `controller_email` / `controller_phone`. |

`ClientHeaderCard({client})`: `Card` with grid `gap-x-8 gap-y-5 @3xl:grid-cols-2 @6xl:grid-cols-[1fr_1fr_1.3fr]`:
- `Owner`: `<BotAvatar bot={owner_name} size="md" actorType="client" />` (initials avatar), name, email, phone.
- `Controller`: `<BotAvatar bot={controller_name} size="md" actorType="employee" />`, name, `controller_title` (if any), email, phone.
- `Engagement` (`@3xl:col-span-2 @6xl:col-span-1`): `EngagementBadges` or `No services on file`; then a 3-column `<dl>`: `Monthly fee` = `money(monthly_fee, { cents: false })`; `Client since` = `dateLong(onboarded_at)`; `Fiscal year end` = `MM-DD` formatted as e.g. `Dec 31`, `—` when missing, raw value when it does not match `M-D`.

## 5.5 Overview tab (`OverviewTab.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| E3-10 | LinkButton `Open decision` (primary) on each pending **employee** approval row | -> `/employee/workflows/{workflow_id}` or `/employee/knowledge` when the approval has no workflow (`approvalHref`). |
| E3-11 | LinkButton `View workflow` (secondary) on each pending **client** approval row | Same href; the row also shows `Badge tone="blue" dot` `Waiting on client`. |
| E3-12 | Button `Financials` (sm, ghost, iconRight ArrowRight) in the "Last six months" card header | `onOpenTab("financials")` -> switches tab (and hash). |
| E3-13 | Link `Open close workflow` (ArrowRight) per close period row | **Only when `cp.workflow_id`.** -> `/employee/workflows/{id}` |
| E3-14 | LinkButton `Add to calendar` (sm, secondary, icon Download) per upcoming meeting | `href={icsUrl("employee", m.id)}` with the `download` attribute: downloads the `.ics` invite (absolute API URL with the session token in the query string, so it is a plain `<a>`). |
| E3-15 | BarChart hover / tap / arrow keys | Domain chart tooltip (all three series) and legend. |

Rendering:
- **Stats** (`grid-cols-2 gap-3 @4xl:grid-cols-4`, 8 tiles, none are links):

| Label | Value | Sub | Icon | Delta |
|---|---|---|---|---|
| `Cash` | `moneyCompact(o.cash)` | `As of {dateLong(o.as_of)}` | Wallet | `{+}{moneyCompact(cash_change_30d)} 30d`, direction by sign |
| `Revenue MTD` | `moneyCompact(o.revenue_mtd)` | `{moneyCompact(revenue_prior)} prior month` | TrendingUp | `pctDelta(revenue_mtd, revenue_prior)` (null when no prior / no change text) |
| `Net income MTD` | `moneyCompact(o.net_income_mtd)` | `{moneyCompact(net_income_prior)} prior month` | PiggyBank | `pctDelta(net_income_mtd, net_income_prior)` |
| `Gross margin` | `pct(o.gross_margin)` | `{pct(gross_margin_prior)} prior month` | FileBarChart | points: `0.0 pts` flat when `abs < 0.05`, else `{+}{x.x} pts` up / down |
| `Receivables open` | `moneyCompact(o.ar_open)` | `{moneyCompact(ar_overdue)} overdue` in `text-rose-700` when > 0, else `Nothing overdue` | HandCoins | |
| `Payables open` | `moneyCompact(o.ap_open)` | `{moneyCompact(ap_due_7d)} due in 7 days` when > 0, else `Nothing due in 7 days` | Receipt | |
| `Runway` | `{runway_months.toFixed(1)} mo`, or `Cash positive` when null / undefined | `At the current burn rate`, or `Not burning cash` | CalendarClock | |
| `{o.period_label} close` | `<StatusChip kind="close" status={o.close_status} className="align-middle text-sm" />` | `Last closed: {periodLabel(last_closed_period)}` or `No period closed yet` | BookOpenCheck | |

- **Open approvals card** (only when there is any pending approval): `CardHeader inset icon=<ClipboardCheck/> title="Open approvals for this client" subtitle="Decision packages the bots have raised and that are still waiting on a person."`; action badges `{n} on you` (amber, dot; when > 0) and `{n} on the client` (blue, dot; when > 0). List: employee approvals first (`<DecisionRow approval showClient={false} />`), then client approvals (`<DecisionRow approval showClient={false} waitingOnClient />`). Row content as in 1.7 minus the client link.
- **Chart + summary** (`grid items-start gap-5 @5xl:grid-cols-3`):
  - Card (`@5xl:col-span-2`): `CardHeader title="Last six months" subtitle="Revenue, total costs (COGS + operating expenses) and net income from posted entries."` + E3-12; `<BarChart height={260} data=... />` with one group per `o.monthly` entry (`label: m.label`) and three series. **Hard-coded series colours: `revenue` "Revenue" `#0f766e` (teal-700), `costs` "Costs" `#94a3b8` (slate-400) = `m.cogs + m.expenses`, `net` "Net income" `#2563eb` (blue-600).** No `ariaLabel` or `format` passed (defaults: `moneyCompact`).
  - Card: `CardHeader icon=<Lightbulb/> title="In plain English" subtitle="The same summary the owner reads on their Home page."`; bullets from `o.plain_english` (index keys, dot `bg-accent`); empty: `No summary yet. It is written once the ledger has activity for this period.`
- **Four list cards** (`grid items-start gap-5 @4xl:grid-cols-2`), each `Card padded={false}` + `CardHeader inset`, rows via `ListRow` (7x7 slate icon tile):
  - `Connections` (Plug), subtitle `Simulated feeds for this demo. The client manages them in their portal.` Row: `{provider}` + `{label}`, `<StatusChip kind="connection" status />`, `{titleCase(kind)} · last synced {timeAgo(last_sync)}` (title `dateTime`) or `never synced`. Icon by kind: bank Landmark, card CreditCard, payroll Users, pos Store, billing Receipt, unknown Plug. Empty: `No connections` / `The client has not connected any accounts yet.` Read-only (no connect / sync buttons for employees).
  - `Close periods` (BookOpenCheck), subtitle `Every month-end close on file and who signed it off.` Sorted newest period first. Row: `cp.label`, `<StatusChip kind="close" status />`, `Signed off by {name}` + ` on {dateLong(signed_off_at)}` or `Not signed off yet`, E3-13. Empty: `No close on file` / `{o.period_label} is still open. Start the month-end close from the header.`
  - `Upcoming meetings` (CalendarClock), subtitle `Calls the client has booked with the firm.` Filter: `status === "booked"` and `end >= meta.today` (via `toDate`, missing dates count as 0); sorted by start ascending. Row: title, `{dateFull(start)} · {timeOnly(start)} to {timeOnly(end)} · with {with_name}`, topic (if any), E3-14. Empty: `No upcoming meetings` / `The client books calls from their Connect page.`
  - `Business changes` (Repeat), subtitle `What the owner has told us is changing in the business.` Sorted newest `created_at` first. Row: `titleCase(change.type)`, `<StatusChip kind="change" status />`, details, `Effective {dateLong(effective_date)} · ` (when set) + `Reported by {created_by} on {dateLong(created_at)}`. Empty: `No changes reported` / `New hires, locations, loans or pricing changes reported by the client appear here.`

## 5.6 Ledger tab (`LedgerTab.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| E3-16 | Select `Period` (kit `Field` label) | Options `All periods` (`""`) + `periods` (newest first, text `periodLabel(period)`). `onFilter({ period: value, account })` (page state -> refetch). |
| E3-17 | Select `Account` | Options `All accounts` (`""`), then, when the selected code is not in the loaded chart (drill-down before accounts load), a placeholder option showing the raw code, then every account `{code} {name}` (API order, not grouped). `onFilter({ period, account: value })`. Disabled while `accountsLoading && !accounts`. |
| E3-18 | Segmented `Filter entries by status` under a plain `Status` label: `All`, `Posted`, `Proposed`, `Rejected` with counts (counts hidden until data has loaded) | `setStatus` (local). `Rejected` matches `rejected` **and** `superseded`. Client-side only (no refetch). |
| E3-19 | Button `Export CSV` (sm, secondary, icon Download) | `disabled` when `visible.length === 0`. Downloads `ledger-{clientId}-{period or "all-periods"}{-account}.csv`, **one row per journal line** of the visible (status-filtered) entries. Header: `Entry, Date, Period, Status, Memo, Source, Created by, Approved by, Account, Account name, Debit, Credit, Line memo`. `Created by` goes through `actorLabel`; `Approved by` is raw. |
| E3-20 | Entry row click (`Tr onClick`, `aria-expanded`, `selected` while open; ChevronRight / ChevronDown in the first cell) | Toggles an inline detail row (`<td colSpan={10}>` on `bg-slate-50/70`) containing `<JournalEntryTable entry highlightAccount={account or null} className="bg-white" />`. Several rows can be open at once (`expanded` map by entry id). |
| E3-21 | Link `Workflow` (ArrowUpRight) in the last cell | **Only when `entry.workflow_id`.** -> `/employee/workflows/{id}`. Does not toggle the row (kit `Tr` ignores clicks on links). |
| E3-22 | Button `Show {min(75, remaining)} more` (sm, secondary) with `Showing {shown} of {total} entries` | **Only when more than the current limit.** `setLimit(n + 75)`. |
| E3-23 | Button `Clear filters` (sm, secondary, icon FilterX) in the empty state | **Only when `period !== "" || account !== "" || status !== "all"`.** `setStatus("all")` + `onFilter({ period: "", account: "" })`. |
| E3-24 | ErrorState retry | `refresh()` |

Rendering:
- `Card padded={false}`; filter bar grid: 1 column, `@2xl:grid-cols-2`, `@5xl:grid-cols-[12rem_minmax(0,1fr)_auto_auto] @5xl:items-end`. A `Spinner` (label `Refreshing`) sits left of Export while `refreshing`.
- Loading: `LoadingBlock rows={8}`. Error: ErrorState.
- Empty (`visible.length === 0`): `EmptyState icon=<BookOpen/>`; no entries at all for the fetch: title `No journal entries for this filter`, description `Nothing is booked` + ` to {account} {accountName}` (when an account is selected) + ` in {periodLabel(period)}` (when a period is selected) + `.`; entries exist but none with the status: `No entries with this status` / `Try another status, or clear the filters.`
- Otherwise a summary strip (`bg-slate-50/60`): `{n} entry / entries`; `Posted debits {money(sum of total over visible posted entries)}`; then `Lines on {account} {accountName} are highlighted when you expand an entry.` when an account is selected, else `Select a row to see the debits and credits.`
- Table columns: sr-only `Expand`, `Date` (`dateShort`), `Entry` (id, mono), `Memo` (`line-clamp-2`, `min-w-[14rem] max-w-[24rem]`), `Source` (`titleCase(source_type)`), `Created by` (`actorLabel`), `Approved by` (`actorLabel` or `—`), `Total` (numeric, `Money`), `Status` (`<StatusChip kind="entry" status />`), sr-only `Workflow`.
- **`<EntriesTable key={`${period}|${account}|${status}`} ... />`: the key resets the expanded rows and the 75-row page limit whenever any filter changes.** Rows are `Fragment key={entry.id}` wrapping the `Tr` and the optional detail `<tr>`.
- Entries are shown in API order (no client-side sort).

## 5.7 Financials tab (`FinancialsTab.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| E3-25 | Segmented `Financial statement`: `P&L`, `Balance sheet`, `Cash flow`, `Trial balance` | `onChange({ view: next, period: active })` (page state). Each view mounts its own report component and fetch. |
| E3-26 | Select in a `<label>` whose text is `Period` (P&L, Cash flow) or `As of the end of` (Balance sheet, Trial balance) | Options = `periods` newest first (text `periodLabel`); if the active period is not in the list it is prepended. `onChange({ view, period: value })`. Sizing `h-8 w-auto py-0 text-[0.8125rem]`. |
| E3-27 | Button `Export CSV` (sm, secondary, icon Download) in each report's summary strip | `downloadCsv(filename, rows)`; never disabled once data is shown. Files and columns below. |
| E3-28 | P&L account line click (`PnLTable onLineClick`) | `onDrill(line.code, active)` -> page sets `ledgerFilter = { period: active, account: code }` and switches to the **Ledger** tab (hash `#ledger`). |
| E3-29 | Balance sheet account line click (`BalanceSheetTable onLineClick`) | `onDrill(line.code, "")` -> Ledger tab with **all periods** and that account. The computed line `3900 Current year earnings` is never clickable (domain component rule). |
| E3-30 | ErrorState retry (per report) | `query.refresh()` |

Rendering and logic:
- `active = period || periods[0]?.period || meta.period`.
- **As-of date** for the two point-in-time reports: `periodEnd(active)` (last day of that month), except when `active === meta.period` and `meta.today < end`, in which case it is `meta.today` (a balance for the month in progress is "as of today").
- `Card padded={false}`; toolbar is column until `@3xl`.
- Shared `Report` frame per view: loading (`data === undefined`): `LoadingBlock rows={9}`; error: ErrorState; then a summary strip (`bg-slate-50/60`, figures grid `grid-cols-2 @3xl:grid-cols-4`) with a `Spinner` while `refreshing` and E3-27, then the table in `px-1 py-2 sm:px-2`.
- Summary figures:
  - P&L: `Revenue` (`Money total_revenue`), `Gross profit`, `Gross margin` (`pct`), `Net income` (`Money colored`). Table: `<PnLTable pnl onLineClick />`.
  - Balance sheet: `Total assets`, `Total liabilities`, `Total equity`, `As of` (`dateLong(bs.as_of)`). Table: `<BalanceSheetTable bs onLineClick />`.
  - Cash flow: `Opening cash`, `Net change` (`colored`), `Closing cash`, `Period` (`cf.label`). Table: `<CashFlowTable cf />`.
  - Trial balance: `Total debits`, `Total credits`, `Accounts` (`tb.rows.length`), `As of`. Table: `<TrialBalanceTable tb />`.
- CSV exports:
  - `pnl-{clientId}-{period}.csv`: header `Section, Code, Account, {pnl.label}, {periodLabel(prior_period) or "Prior"}`; revenue lines + `Total revenue`; COGS lines + `Total COGS`; `Gross profit`; expense lines + `Total expenses`; `Net income` (prior column from `pnl.prior`, blank when absent).
  - `balance-sheet-{clientId}-{asOf}.csv`: header `Section, Code, Account, As of {bs.as_of}, Prior`; assets + `Total assets`; liabilities + `Total liabilities`; equity + `Total equity`.
  - `cash-flow-{clientId}-{period}.csv`: header `Section, Code, Line, {cf.label}`; `Opening cash`; `Money in` lines as `Math.abs(amount)`; `Money out` lines as `-Math.abs(amount)`; `Net change`; `Closing cash`.
  - `trial-balance-{clientId}-{asOf}.csv`: header `Code, Account, Type, Debit, Credit`; rows; `Total`.
- Footer note: P&L / Balance sheet: `Select an account line to open its journal entries in the Ledger tab. Reports are computed from posted entries only.`; Cash flow / Trial balance: `Reports are computed from posted entries only; proposed entries appear after approval.`

## 5.8 Payables & receivables tab (`PayablesTab.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| E3-31 | Segmented `Filter bills`: `Open`, `Paid`, `All` with counts (default `Open`) | `setBillFilter`. `Open` = statuses `processing`, `in_review`, `awaiting_authorization`, `approved`, `blocked`; `Paid` = `paid`; `All` = everything (including `rejected`). |
| E3-32 | Link `Workflow` (ArrowUpRight) per bill row | **Only when `bill.workflow_id`.** -> `/employee/workflows/{id}`. Bill rows have no row click. |
| E3-33 | Segmented `Filter invoices`: `Unpaid`, `Paid`, `All` with counts (default `Unpaid`) | `setInvoiceFilter`. `Unpaid` = status not `paid`. |

Rendering:
- **Stats** (`grid-cols-2 gap-3 @4xl:grid-cols-4`, no links): `Payables open` = `moneyCompact(o.ap_open)`, sub `{n} bill(s) in progress` (Receipt); `Due in 7 days` = `moneyCompact(o.ap_due_7d)`, sub `Needs client authorization before any payment` (FileWarning); `Receivables open` = `moneyCompact(o.ar_open)`, sub `{n} unpaid invoice(s)` (HandCoins); `Overdue receivables` = `moneyCompact(o.ar_overdue)` (value `text-rose-700` and tile `border-rose-200 bg-rose-50/40` when > 0), sub `Cash Operations drafts the reminders` or `Nothing overdue` (ShieldAlert).
- **Bills (payables)** card: subtitle `Vendor bills from upload to payment. Payments in this demo are simulated.` Sort: by `due_date` ascending, **descending when the filter is `Paid`**. Columns `Vendor` (+ description, `line-clamp-1`), `Invoice` (mono), `Due` (`dateShort` + hint), `Amount` (numeric), `Category`, `Status` (`<StatusChip kind="bill" status viewer="employee" />`), sr-only `Workflow`.
  - Due hint (none for `paid` / `rejected`): `{n}d overdue` rose when negative; `due today` amber when 0; `in {n}d` amber when 1 to 7; `in {n}d` slate-400 beyond.
  - Category: `{category_code}` (mono) + `category_name ?? account name from the chart ?? ""`; or `Not coded yet`.
  - Empty: `No bills yet` / `Bills appear when the client uploads an invoice.` (no bills at all) or `No bills in this view` / `Switch the filter to see the other bills.`
- **Invoices (receivables)** card: subtitle `What customers owe the client, most overdue first.` Sort: `days_overdue` desc, then `due_date` asc. Columns `Customer`, `Number` (mono), `Due`, `Days overdue` (numeric; rose and medium when > 0, else `—`), `Balance` (numeric; plus `of {amount}` underneath when `balance !== amount`), `Status` (`<StatusChip kind="invoice" status />` + `Reminded {dateShort(last_reminder_at)}` when set). No row actions. Empty: `No invoices yet` / `Customer invoices sync from the billing system.` or `No invoices in this view` / `Switch the filter to see the other invoices.`
- **Vendors** card: subtitle `The vendor file the bots check every bill against. A bank-detail mismatch blocks payment (class D).`; header badge `{n} unverified bank account(s)` (amber, ShieldAlert) when any vendor has `bank_verified === false`. Columns `Vendor` (+ `category_hint ?? notes`, `line-clamp-1`), `Default account` (`{code}` + name from the chart, or `None`), `Terms` (or `—`), `Bank` (`••{last4}` mono, or `Not on file`), `Bank verified` (`Verified` emerald BadgeCheck / `Unverified` amber ShieldAlert), `W-9` (`On file` emerald / `Missing` slate). API order, no row actions. Empty: `No vendors on file` / `Vendors are added when their first bill is processed.`

## 5.9 Documents tab (`DocumentsTab.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| E3-34 | Segmented `Filter documents`: `All`, `In progress`, `Processed` with counts | `setFilter`. `In progress` = statuses `received`, `extracting`, `extracted`, `needs_review`, `blocked`, `duplicate`; `Processed` = `processed`. (Any other status, e.g. a rejected one, only appears under `All`.) |
| E3-35 | Document row click (`Tr onClick`, `aria-label="Open {filename}"`, `selected` while its drawer is open) | `setSelectedId(doc.id)` -> opens the Drawer. |
| E3-36 | Drawer (`width="xl"`), title = filename (fallback `Document`), subtitle `{titleCase(kind)} · uploaded {dateTime(uploaded_at)} by {uploaded_by}` | Close (×, Esc, backdrop) -> `setSelectedId(null)`. |
| E3-37 | Drawer footer LinkButton `Open workflow` (primary, iconRight ArrowRight) | **Only when `selected.workflow_id`.** -> `/employee/workflows/{id}`. Otherwise the footer shows the text `This document is not attached to a workflow.` |
| E3-38 | DocumentPreview `Open in new tab` + ExtractionFields `source` toggles inside the drawer | Domain components (`fileUrl("employee", doc.id)`). |

Rendering:
- Header strip: `<h3>` `Source documents`, `Everything the client uploaded, with the evidence the bots extracted from it.`
- Sort: newest `uploaded_at` first (memo).
- Columns `File` (icon tile, filename truncate `max-w-[18rem]` with `title`, `fileSize(size)` + ` · {n} flag(s)` in amber when flagged), `Uploaded` (`dateTime` + `uploaded_by`), `Kind` (`titleCase`), `Status` (`<StatusChip kind="doc" status />`), `Vendor` (`extracted.vendor_name` or `—`), `Total` (numeric; `Money extracted.total` or `—` when nothing extracted).
- Empty: `No documents yet` / `Invoices and receipts the client uploads in their portal land here.` or `No documents in this view` / `Switch the filter to see the other documents.`
- Drawer body `<DocDetail key={selected.id} doc={selected} />`: `<DocumentPreview portal="employee" doc className="h-[30rem]" />`; `KeyValue columns={3}`: `Status` (chip), `Kind`, `Size`, `Uploaded by`, `Uploaded`, `Document ID` (mono); `Flags raised by the bots` with one `Badge tone="amber" icon=<ShieldAlert/>` per flag (`titleCase`, `key={flag}`; all amber here, unlike the workflow Evidence card's tone map); `Extraction by Document Intelligence` + `<ExtractionFields extraction />` or `Callout tone="info" title="Nothing extracted yet"`: `Document Intelligence is still reading this file. The fields appear here as soon as it submits them.` (status `received` / `extracting`) or `No structured fields were extracted from this document.`
- **The drawer resolves `selected` from the live `documents` prop by id** on every render, so it follows status changes while open; if the document disappears from the list the drawer closes itself (`selected` becomes null) while `selectedId` stays set.

## 5.10 Bank feed tab (`BankFeedTab.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| E3-39 | Input `type="search"` `aria-label="Search bank transactions"` placeholder `Search description` | `setSearch` + **reset the page limit to 75**. Matches `description` or `explanation` (substring, case-insensitive). `h-8`, native cancel button hidden. |
| E3-40 | IconButton `Clear search` (sm, X) inside the input | **Only when `search` is non-empty.** `setSearch("")` (does not reset the limit). |
| E3-41 | Segmented `Filter transactions`: `All`, `Needs attention`, `Auto-categorized`, `Matched` with counts | `setFilter` + reset limit to 75. `Needs attention` = status `unmatched` or `needs_explanation`; `Auto-categorized` = `categorized`; `Matched` = `matched`. Counts are computed over the **searched** list. |
| E3-42 | Button `Clear filters` (sm, secondary) in the empty state | **Only when there are transactions and (`filter !== "all"` or a query).** `setSearch("")` + filter `all` + limit reset. |
| E3-43 | Button `Show {min(75, remaining)} more` (sm, secondary) with `Showing {shown} of {total} transactions` | **Only when more than the limit.** `setLimit(n + 75)`. |

Rendering:
- Header strip: `<h3>` `Bank feed`; sub: the distinct non-empty `txn.account` values joined with `, ` + ` · ` (when any) + `simulated feed, matched to the ledger by the Accounting bot.` Column until `@3xl`.
- Sort: `date` desc, then `id` desc (memo).
- Empty: no transactions at all: `No bank transactions yet` / `Transactions arrive when the client's bank or card feed syncs.`; otherwise `No transactions match` with `Every transaction is matched or categorized.` (filter `Needs attention` and no query) or `Try another filter or search term.`
- Summary strip (over **all visible** rows, not just the shown page): `{n} transaction(s)`; `Money in {money}` (`text-emerald-700`); `Money out {money}` (`text-rose-700`, negative number); `Net {money(in + out)}`.
- Columns `Date` (`dateShort`), `Description` (+ `matched to {matched_entry_id}` mono when matched), `Amount` (numeric, `<Money colored className="font-medium" />`), `Status` (`<StatusChip kind="txn" status />`), `Suggested account` (`{code}` mono + name from the chart, or `—`), `Explanation` (or `—`). No row actions; rows `key={txn.id}`.

## 5.11 Workflows tab (`WorkflowsTab.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| E3-44 | Segmented `Filter workflows`: `In progress`, `Finished`, `All` with counts | `setPicked`. **Default is derived, not stored: `In progress` when there is any open workflow, otherwise `All`** (until the user picks; after picking it stays put even if the open list empties). |
| E3-45 | Workflow title link per row | -> `/employee/workflows/{id}` |
| E3-46 | LinkButton `Open` (sm, secondary, iconRight ArrowRight) per row | -> `/employee/workflows/{id}` |

Rendering:
- Header strip: `<h3>` `Workflows`, `Every bill-to-pay and month-end close for this client, step by step.`
- Sort: newest `updated_at` first (memo). Open = status not in `completed | failed | rejected | cancelled`.
- Row (`key={wf.id}`): title link; `{id}` (mono) ` · {type_label}` ` · <Money amount />` (only when not null / undefined) ` · started by {created_by}` (plain text, not an ActorChip); chips: `<StatusChip kind="workflow" status viewer="employee" />`, `<StatusChip kind="risk" status={wf.risk} />` **only when `risk !== "low"`**, `<DriverBadge driver label />`; `wf.error` in `text-rose-700` when set; `<WorkflowStepper steps compact className="min-w-0 flex-1" />` (no `viewer` prop); `Updated {timeAgo(updated_at)}` (title `dateTime`); E3-46.
- Empty: `No workflows yet` / `A workflow starts when the client uploads a bill or when you start a month-end close.` or `No workflows in this view` / `Switch the filter to see the other workflows.`

## 5.12 Memory tab (`MemoryTab.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| E3-47 | IconButton `Delete this note` (sm, Trash2, `hover:text-rose-600`) per note | `setTarget(item)` -> ConfirmDialog E3-53. `disabled={busy}` (while a note is being added). |
| E3-48 | LinkButton `Knowledge & Learning` (sm, ghost, iconRight ArrowRight) in the rules card header | -> `/employee/knowledge` |
| E3-49 | LinkButton `Open Knowledge & Learning` (sm, secondary) in the rules empty state | -> `/employee/knowledge` |
| E3-50 | Select `Kind` | Options `Preference`, `Policy`, `Context` (default `preference`). Hint changes with the choice: `How this client likes things done (tone, timing, channels).` / `A client-specific accounting or approval rule of thumb.` / `Background the bots should keep in mind.` Disabled while busy. |
| E3-51 | Textarea `Note` (required, rows 4, `maxLength` 550, placeholder `Write it the way you would brief a new team member.`) | `setNote`; `onBlur` sets `touched` to whether the raw value is non-empty. Hint is a live counter `{trimmed length}/500 characters`. Error (only when `touched`): `Write a short note the bots can act on.` (trimmed length < 3) or `Keep it under 500 characters.` (> 500). Disabled while busy. |
| E3-52 | Button `Add to memory` (`type="submit"`, block, icon Plus) inside `<form noValidate>` | Submit (click or Enter-driven form submit): `preventDefault`, `setTouched(true)`, stop when invalid; `run(() => employeeApi.addMemory(clientId, text, kind), { success: "Saved to client memory", error: "Could not save the note" })`; on success clears the note, resets `touched`, `await onChanged()` (page refresh). `loading={busy}`; `disabled` when the trimmed note is empty. Kind keeps its last value. |
| E3-53 | ConfirmDialog `Delete this memory note?` (tone danger, no note field) | Description `The bots will stop using it straight away: "{note, truncated to 140 chars + …}"`. Confirm `Delete note`. `onConfirm`: `employeeApi.deleteMemory(clientId, id)`; failure -> toast `Could not delete the note` (description = error message or `Please try again.`, tone error) and **rethrow** (dialog stays open and shows the message); success -> toast `Note deleted from client memory` (success) and `await onChanged()`. |


Rendering:
- Layout `grid items-start gap-5 @5xl:grid-cols-5`: left `@5xl:col-span-3` (notes card, rules card); right form card `@5xl:sticky @5xl:top-0 @5xl:col-span-2`.
- Notes card: `CardHeader inset icon=<Brain/> title="What the bots know about this client" subtitle="Every bot reads these notes (through get_client_context) before it works on {clientName}."`, action `Badge tone="violet"` `{n} note(s)`. Sorted newest `created_at` first. Row (`key={item.id}`): `Badge` with `titleCase(kind)` (tone: preference blue, policy amber, context slate), `<ActorChip actor={created_by} />`, `dateLong(created_at)`, note text (`whitespace-pre-line`), E3-47. Empty: `No memory notes yet` / `Add a preference, a policy or some context and the bots will use it from the next task on.`
- Rules card: `CardHeader inset icon=<Scale/> title="Rules that apply to this client" subtitle="Learned from human decisions, tested, then approved before the bots may use them."` + E3-48. Row (`key={rule.id}`): `{rule.id}` (mono) + title, `<StatusChip kind="rule" status />`, `<RuleSummary rule className="mt-1.5" />`. Read-only here (no test / approve / rollback). Empty: `No rules yet` / `When you correct a bot, the Learning bot proposes a scoped rule here for your approval.` + E3-49.
- Form card: `CardHeader icon=<Plus/> title="Teach the bots something" subtitle="Notes take effect on the next task. They never override firm policy or a guardrail."`

## 5.13 History tab (inline in the page)

| ID | Element | Behaviour |
|---|---|---|
| E3-54 | Button `Ask Grok to summarize` (sm, ghost, icon Sparkles) in the card header | `assistant.open("Summarize what happened for {client.name} this week.")` (prefill, not sent). |
| E3-55 | Workflow links inside the feed | `ActivityFeed linkWorkflows="employee"` -> `/employee/workflows/{id}`. |

`Card padded={false}`, `CardHeader inset icon=<History/> title="History" subtitle="The audit trail for this client: every bot handoff, tool call, guardrail verdict and human decision."`; `<ActivityFeed events={data.activity} linkWorkflows="employee" emptyText="No activity recorded for this client yet." />` (full mode, no limit, no `showClient`).

## 5.14 Messages tab (inline in the page)

| ID | Element | Behaviour |
|---|---|---|
| E3-56 | `MessageThread` composer (domain component): textarea with placeholder `Write a message to {owner_name}` and its send button; **Enter sends, Shift+Enter adds a line** | `onSend(body)`: `sendAction.run(() => employeeApi.sendMessage(client.id, body), { success: "Message sent to {owner_name}", error: "Message not sent" })`; when nothing comes back it **throws `new Error("not sent")` so the draft stays in the composer**; otherwise `await refresh()` and the composer clears. `sending={sendAction.busy}`. |

`Card padded={false}`, `CardHeader inset icon=<MessagesSquare/> title="Conversation with {owner_name}" subtitle="Shared thread: the client sees it on their Connect page, and the Client Relations bot posts updates here."`; `<MessageThread className="h-[34rem]" viewer="employee" messages={data.messages} ... />` (own messages on the right in teal, bot messages violet with a Grok tag, `status` / `summary` kinds as quiet system cards, sorted oldest first, view follows the newest message).

## 5.15 Preview client view modal (`ClientViewModal.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| E3-57 | Modal `Preview client view` (`size="xl"`, description `{clientName} · client portal Home`, no footer) | Close via ×, Esc, backdrop -> `setPreviewOpen(false)`. Always dismissible. |
| E3-58 | ErrorState retry inside the modal | `refresh()` of `clientView`. |

**The preview is deliberately read-only: there are no buttons or links inside `HomePreview`.** The activity feed has no `linkWorkflows`, the stat tiles have no `href`.

Rendering (`PreviewBody` mounts with the modal, so the fetch starts on open and polls / listens while open):
- `Callout tone="info" icon=<Eye/> title="This is what {ownerName} sees"`: `A read-only preview of their Home page, built from the same client-safe data their portal loads. Internal notes, bot handoffs and other clients never appear here.`
- Loading: box (`rounded-xl border bg-canvas p-4`, `role="status" aria-busy`, sr-only `Loading the client view…`) with a title skeleton, 4 tiles (`grid-cols-2 sm:grid-cols-4`, viewport breakpoint), card `LoadingBlock rows={5}`.
- `HomePreview`: wrapper **`portal-client @container overflow-hidden rounded-xl border border-slate-200 bg-canvas`**. The `portal-client` class re-scopes the accent CSS variables to the client portal's blue inside the employee (teal) portal; this must survive.
  - Faux window bar: three `h-2 w-2 rounded-full bg-slate-200` dots, `{client.name} · Client portal · Home`, `Badge tone="slate"` `Read-only`.
  - Greeting: `ui-label text-accent-strong` `{o.period_label}`; `<h3>` `Welcome back, {firstName(owner_name)}` (first word; with an honorific `Dr|Mr|Mrs|Ms|Prof` it becomes `{honorific} {last word}`); line `{n} thing(s) need(s) your OK. Everything else is handled.` or `Nothing needs you right now. Your books are being looked after.`
  - Alerts: one `Callout` per `home.alerts` (`key={alert.id}`), tone map `info -> info`, `warning -> warning`, `critical -> danger`, `success -> success` (fallback `info`), title + detail.
  - Stats (`grid-cols-2 gap-3 @3xl:grid-cols-4`): `Cash on hand` (`moneyCompact(o.cash)`, Wallet, sub `vs. 30 days ago`, delta `{+}{moneyCompact(cash_change_30d)}` by sign); `Sales this month` (sub `vs. last month`, delta `changePct(revenue_mtd, revenue_prior)` or none); `Profit this month` (same with net income); `Bills due in 7 days` (`moneyCompact(o.ap_due_7d)`, sub `{moneyCompact(ar_overdue)} owed to you is overdue` or `No overdue customer invoices`).
  - Two cards (`@3xl:grid-cols-2`): `Your to-do` (ListChecks; subtitle `Only the things that need the owner.`; badge `{n} open` blue or `All done` emerald); rows (`key={item.approval.id}`): title, summary (`line-clamp-2`), `How we booked it: {booked_as}` (when set), `Money amount` (when not null), `Badge tone="blue" dot` `Needs their OK`, `Due {dateShort(due_date)}` (when set), bill vendor name (when a bill is attached); empty: CheckCircle2 + `Nothing to approve or explain right now.`; overflow line `+ {todo_count - todos.length} more on their To-do page` when the count exceeds the list. And `Work completed for you` (Sparkles; subtitle `What the team and its AI assistants did, in plain English.`) with `<ActivityFeed events={home.work_completed} compact limit={8} emptyText="Nothing to report yet this period." />` in a `max-h-[22rem] overflow-y-auto` box.
  - `In progress` card (only when `active_workflows.length > 0`; subtitle `Bills and month-end work currently moving.`): per workflow (`key={wf.id}`) title, `<WorkflowStepper steps compact viewer="client" className="mt-1" />`, `<StatusChip kind="workflow" status viewer="client" />`.
  - Stats row 2: `Documents processed` (`stats.documents_processed_30d`, sub `Last 30 days`, FileCheck2); `Transactions sorted` (`transactions_categorized_30d`, ListChecks); `Hours saved` (`{hours_saved_30d, max 1 decimal}h`, Timer); `Handled automatically` (`pct(auto_rate, 0)`, sub `No one had to step in`, Sparkles).
  - Two info tiles (`ui-card`, `@3xl:grid-cols-2`): `Next meeting`: `{title} · {dateFull(start)}, {timeOnly(start)} with {with_name}` or `Nothing booked` (CalendarDays in an `bg-accent-soft text-accent-strong` tile); `Messages`: `{n} unread from {controller_name} and the team` or `No unread messages` (MessageSquare).

## 5.16 Message client modal (`MessageClientModal.tsx`)

| ID | Element | Behaviour |
|---|---|---|
| E3-59 | Modal `Message {owner_name}` (`size="md"`, description `{client.name} · appears in their Connect page straight away`) | Close via Cancel / × / Esc / backdrop; blocked while sending (`dismissible={!busy}`). |
| E3-60 | Textarea `Message` (required, rows 5, `data-autofocus=""`, placeholder `Write to {owner_name}`; hint `Plain English works best. Ctrl or Cmd + Enter sends.`) | `setBody`. **Keyboard shortcut: Enter with Ctrl or Cmd sends** (`preventDefault` + `send()`); plain Enter adds a line. Field error when the trimmed text exceeds 2000 characters: `Keep it under 2,000 characters.` Disabled while busy. |
| E3-61 | Button `Open full thread` (ghost, icon MessagesSquare, left-aligned in the footer via `sm:mr-auto`) | `onClose()` then `onOpenThread()` -> switches to the Messages tab (hash `#messages`). Disabled while busy. The draft is kept. |
| E3-62 | Button `Ask Grok to draft it` (sm, outline with violet overrides `border-violet-200 text-violet-700 hover:border-violet-300 hover:bg-violet-50`, icon Sparkles) | `onClose()` then `assistant.open("Draft a short, friendly update for {owner_name} at {client.name} about ")` (prefill ends with a trailing space for the user to complete). Disabled while busy. |
| E3-63 | Button `Send message` (primary, icon Send) | `send()`: guards non-empty and not too long; `run(() => employeeApi.sendMessage(client.id, text), { success: "Message sent to {owner_name}", error: "Message not sent" })`; on success clears the draft, `await onSent()` (page refresh), `onClose()`. `loading={busy}`; `disabled` when empty or too long. |
| E3-64 | Button `Cancel` (secondary) | `onClose`; disabled while busy. |

Rendering: when there is a last message, a context box `Latest in the thread · {actorLabel(lastMessage.from_name)}` + body (`line-clamp-3`, `whitespace-pre-line`). **The draft state lives in `MessageClientModal` (outside the kit Modal's unmounting body), so closing the dialog by accident does not lose it**; it is cleared only after a successful send (and when the page remounts for another client).

## 5.17 Fragile / worth knowing (Client 360)

- **Hash**: the active tab is mirrored in `location.hash` (read on mount, `hashchange` listener, `replaceState` on change). External deep links such as `#workflows` and `#ledger` depend on the ten tab ids staying exactly as they are.
- **`key={id}` on the page body** resets all state when navigating between clients; `keepPrevious: false` shows the skeleton instead of the previous client.
- The main fetch has **no `topics`** (refetches on every live event) plus the 8 s poll; identical payloads keep the same reference, which protects open drafts and the drawer.
- Ledger and Financials selections are lifted to the page (`ledgerFilter`, `financials`) precisely so the **drill-down** (E3-28 / E3-29) can set the Ledger filter before switching tabs, and so the selection survives tab switches. All other tab state is local and resets on tab switch.
- `EntriesTable` is keyed by `period|account|status` to reset expansion and paging; Bank feed resets its page limit by hand on search / filter change. Page size is 75 in both.
- Ledger account select shows a temporary raw-code option until the chart of accounts loads (drill-down race).
- Financials "as of" logic depends on `meta.period` / `meta.today` (demo clock), not on the browser clock. Overview's upcoming meetings filter also uses `meta.today`.
- CSV exports are built client-side (`downloadCsv`: Blob + temporary `<a download>`, quotes cells containing `"`, `,` or newline, appends `.csv`). Five exports: ledger, P&L, balance sheet, cash flow, trial balance. Filenames and column orders are listed above.
- File download link: meeting `.ics` via `icsUrl("employee", id)` with the `download` attribute.
- Chart series colours are hard-coded hex values (`#0f766e`, `#94a3b8`, `#2563eb`); the chart is a hand-written SVG sized by a ResizeObserver, so its card must keep a real width.
- The client preview relies on nesting `.portal-client` inside the employee shell and on its own `@container`.
- Sticky elements: Memory form card `@5xl:sticky @5xl:top-0`. Fixed heights: `MessageThread` `h-[34rem]`, drawer `DocumentPreview` `h-[30rem]`, preview feed `max-h-[22rem]`.
- Sorting done in components: documents (uploaded desc), bank txns (date desc, id desc), workflows (updated desc), memory notes (created desc), close periods (period desc), business changes (created desc), upcoming meetings (start asc), bills (due asc, or desc for Paid), invoices (days overdue desc, due asc). Ledger entries, vendors, rules and connections keep API order.
- Keys: `doc.id`, `txn.id`, `wf.id`, `bill.id`, `inv.id`, `vendor.id`, `rule.id`, `item.id` (memory), `conn.id`, `cp.id`, `m.id`, `change.id`, `alert.id`, `item.approval.id`, `entry.id`; flags are keyed by the flag string; engagement badges by the label string; plain-English bullets by index.
- Root `@container` drives all `@2xl` .. `@6xl` rules in the header card and tabs. Table-heavy tabs depend on the kit `Table` wrapper's horizontal scroll (several cells set `whitespace-nowrap` and `min-w-[..]`).
- Kit `Tr onClick` rows (ledger entries, documents) must keep ignoring clicks on inner links (the `Workflow` link in a ledger row must navigate without toggling the row).

---

# 6. Cross-route notes for the redesign

- **Two different "Start month-end close" modals** exist (command: works from portfolio rows, period fixed per client; workflows: fetches clients and close periods, period selectable, can jump to a running close). Plus two direct starters without a modal (portfolio row `Start close`, Client 360 header button). All four call `employeeApi.startClose` and redirect to the new workflow.
- **Shared pieces across routes**: `DecisionRow` (Command Center, Client 360 Overview), `PortfolioRows` (Command Center, Clients table view), `Segmented` (Clients list + six Client 360 tabs), `EngagementBadges` (client card, Client 360 header), `useStartClose` (three places), `newestFirst` and `SECTION_IDS` (workflow detail only).
- **Hand-rolled toggles** (not kit components) that need equivalent states after the redesign: workflow type filter (EW-03), timeline filter chips (ED-56), correction quick-pick chips (ED-22), `Segmented`, the two disclosure headers (`CollapsibleCard`, `DecisionHistory`). All use `aria-pressed` or `aria-expanded`.
- **Guardrail class drives colour** in decision packages (A emerald, B amber, C blue, D rose) and class D changes copy (`Blocked until you decide`).
- **Viewer wording**: every `StatusChip` for workflows, bills and tasks in this area passes `viewer="employee"`, except inside the client preview (`viewer="client"`). `WorkflowStepper` gets `viewer="employee"` in the workflow table and detail page but no viewer in Command Center "In flight" and the Client 360 Workflows tab.
- **Navigation targets leaving this area**: `/employee/workforce`, `/employee/knowledge`, `/employee/messages`, and API URLs for document files and `.ics` downloads.
- **Hash usage summary**: `/employee/workflows#<needs|bots|client|done|all>` (read on mount only, written with `replaceState`); `/employee/clients/[id]#<tab id>` (read on mount, `hashchange` listener, written with `replaceState`); the workflow detail page uses DOM ids (`wf-*`) for smooth scrolling only and never touches the hash.
- **Keyboard**: Ctrl/Cmd+Enter sends in the Message client modal; Enter / Shift+Enter in the Messages thread; Enter submits the memory form only through the submit button (the field is a textarea); Esc closes modals, drawer and dialogs unless a mutation is running; kit `Tr onClick` rows respond to keyboard activation; `data-autofocus` marks the first focus target in the workflows StartCloseModal (client select), ReminderModal (message), RedirectTaskModal (instruction) and MessageClientModal (message).
- **No drag and drop and no file inputs** exist anywhere in this area (uploads are client-portal only).
