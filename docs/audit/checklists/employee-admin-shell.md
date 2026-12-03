# Functional inventory: employee portal (second half), shell, providers, UI kit, domain kit, landing

> Inventory written before the redesign, for the Dec 1, 2026 UI audit. It describes the interface as it was then, not
> as it is now. For example, EA-16 and EA-17 below are now the "Grok Bot timeout" row (5 to 3,600 seconds, toast
> "Grok Bot timeout set to {n} seconds"), and EA-18 treats an empty Public base URL as the normal local setup.

Scope: `/employee/workforce`, `/employee/knowledge`, `/employee/messages`, `/employee/admin`, `/` (landing), root layout, error boundaries, not-found, both shells, GlobalSearch, GrokAssistant, `providers/portal.tsx`, behaviour of `components/ui/**` and `components/domain/**`.

All paths are relative to `frontend/src/`. Every file is a Client Component (`"use client"`) unless noted. Element ids: EF (workforce), EK (knowledge), EM (messages), EA (admin), LP (landing), SH (shell), NF (not-found / error pages).

**Baseline:** this inventory describes the code as committed at `fa75257` (2026-12-01 12:07, "Arbor Ledger: AI-native accounting firm on Grok Bot workflows"). While it was being written, another process started restyling the working tree (`app/globals.css`, `app/layout.tsx`, `components/ui/{card,data,form,markdown,overlay,page-header,stat,tabs}.tsx`, new `lib/theme.tsx`). Every file was read before those edits landed and the kit notes were re-checked against `git show HEAD:<path>`; use `git diff fa75257` to see what the restyle changed. Class names and colours quoted here are the pre-redesign ones.

Conventions used below:
- "useAction toast" means `useAction().run(fn, { success, error })`: success toast `{ title: success, tone: "success" }`; failure toast `{ title: error ?? "That didn't work", description: err.message, tone: "error" }`. `run` never throws and resolves `undefined` on failure.
- `useApi` defaults when not stated: `pollMs` 8000, `enabled` true, `keepPrevious` true, `topics` omitted = refetch on ANY live event, `[]` = never. It also refetches on window focus / tab becoming visible (250 ms debounce), pauses polling while the tab is hidden, drops stale responses, and keeps the same `data` reference for identical JSON payloads.

---

# 0. Data layer facts every page relies on (`lib/hooks.ts` 323 lines, `lib/api.ts` 368 lines)

- `useApi(fetcher, { topics, deps, pollMs, enabled, keepPrevious })` returns `{ data, error, loading, refreshing, refresh, setData }`.
  - `loading` true only when nothing to show (first load, retry after error, or deps changed with `keepPrevious:false`). First render already reports `loading` (derived flag).
  - `error` only set when there is no valid data; a failed background refresh keeps last good data silently.
  - `refreshing` true during manual `refresh()` or deps change while data stays on screen.
  - `deps` compared by `JSON.stringify` (undefined encoded as `"__undefined__"`).
  - Live events debounce 250 ms into one background fetch; polling skipped while a request is in flight or tab hidden.
  - `setData(next)` bumps request id so older in-flight responses cannot overwrite.
- `useAction()` returns `{ busy, busyKey, isBusy(key), run }`. Multiple concurrent runs counted; `key` lets one hook drive many row buttons.
- `useDebounced(value, ms = 300)`.
- Session: `localStorage` keys `arbor.session.client` / `arbor.session.employee`. `call()` auto signs in (`demoLogin`) when no session and re-signs in once on 401. Network failure throws `ApiError(0, "Cannot reach the Arbor Ledger API at {API_BASE}. Is the backend running?")`.
- `API_BASE = NEXT_PUBLIC_API_URL ?? "http://localhost:8000"` (trailing slash stripped).
- URL builders carrying the token in the query string: `fileUrl(portal, docId)`, `icsUrl(portal, meetingId)`, `workbookUrl()` (employee token).
- SSE: `subscribe(portal, onEvent)` opens `EventSource {API_BASE}/api/events/stream?token=…`; JSON parse failures ignored (keep-alives).
- `downloadCsv(filename, rows)` (lib/format.ts): builds a Blob `text/csv;charset=utf-8`, appends a temporary `<a download>` to body, clicks, removes, revokes the object URL. Cells containing `"`, `,` or newline are quoted, `"` doubled. Appends `.csv` if missing.

---

# 1. `/employee/workforce` (prefix EF)

## Files
| File | Lines | Role |
|---|---|---|
| `app/employee/workforce/page.tsx` | 229 | page (default export `WorkforcePage`) |
| `components/employee/workforce/util.ts` | 64 | `formatSeconds`, `sortBots`, `useHashTarget`, `writeHash` (also used by knowledge page) |
| `components/employee/workforce/driver-strip.tsx` | 109 | `DriverStrip` |
| `components/employee/workforce/emergency-control.tsx` | 73 | `PauseAllButton`, `PausedBanner` |
| `components/employee/workforce/guardrail-text.tsx` | 25 | `GuardrailText` |
| `components/employee/workforce/filter-chips.tsx` | 54 | `FilterChips` (generic toggle chip row) |
| `components/employee/workforce/bot-card.tsx` | 183 | `BotCard`, `BotCardSkeleton`, `BotStatus` |
| `components/employee/workforce/bot-inspector.tsx` | 261 | `BotInspector` drawer + panels |
| `components/employee/workforce/task-queue.tsx` | 129 | `TaskQueue` |
| `components/employee/workforce/task-table.tsx` | 125 | `TaskTable`, `WorkflowLink`, `canRedirect` |
| `components/employee/workforce/redirect-modal.tsx` | 224 | `RedirectModal` |
| `components/employee/workforce/handoff-panel.tsx` | 97 | `HandoffPanel` |
| `components/employee/workforce/webhook-table.tsx` | 193 | `WebhookTable` |
| `components/employee/workforce/tool-registry.tsx` | 199 | `ToolRegistry` |

## Data sources (page.tsx)
| Variable | API call | useApi options |
|---|---|---|
| `workforce` | `employeeApi.workforce()` (GET /bots -> `WorkforceView {bots, ai, system_paused}`) | `topics: ["bots","workflows","activity","admin"]`, `pollMs: 4000` |
| `handoffs` | `employeeApi.handoffs(60)` | `topics: ["activity","workflows"]` |
| `tasks` | `employeeApi.tasks()` (no status arg) | `topics: ["workflows","bots","activity"]` |
| `webhooks` | `employeeApi.webhooks()` | `topics: ["workflows","activity"]` |
| `tools` | `employeeApi.tools()` | `topics: ["admin"]`, `pollMs: 0` |
| inspector detail (bot-inspector.tsx `InspectorBody`) | `employeeApi.bot(bot.id)` | `deps: [bot.id, refreshKey]`, `topics: ["bots","workflows","activity"]`, `pollMs: 5000` |

All five page-level fetches run regardless of the selected tab (tab counts depend on them).

Page state: `tab` ("handoffs" default | "tasks" | "webhooks" | "tools"), `inspectId: BotId|null`, `redirecting: Task|null`, `detailVersion: number` (bumped to force inspector refetch), `toggle = useAction()` (keyed per bot id).

`refreshBots()` = `refreshMeta()` (portal meta, so the top-bar "Bots paused" chip updates) + `setDetailVersion(n+1)` + `await Promise.all([workforce.refresh(), tasks.refresh()])`.

## Hash handling (fragile)
- `useHashTarget(apply)`: on mount (inside `requestAnimationFrame`, "the router has written the new URL by then") and on every `hashchange`, reads `location.hash` without `#`, `decodeURIComponent` (falls back to raw on error), calls `apply` only when non-empty. Uses a ref for the latest callback.
- Workforce apply: if `isBotId(hash)` -> `setInspectId(hash)` (opens inspector); else if hash in `["handoffs","tasks","webhooks","tools"]` -> `setTab(hash)`.
- `writeHash(value|null)`: `history.replaceState(null, "", pathname + search + (value ? "#" + encodeURIComponent(value) : ""))` (no navigation, no scroll, does NOT fire `hashchange`). Wrapped in try/catch.
- Selecting a tab writes `#tasks` / `#webhooks` / `#tools`; "handoffs" clears the hash. Opening the inspector writes `#<botId>`; closing it writes the current tab hash again (or clears for handoffs).
- Deep links that must keep working: `/employee/workforce#accounting` (any of the seven bot ids: `chief_of_staff, client_relations, document_intelligence, accounting, cash_operations, controller, learning`), `#tasks`, `#webhooks`, `#tools`.

## Layout and conditional rendering (page.tsx)
- Root `div.@container.space-y-6` (the page is a container-query container; grids use `@3xl:`, `@xl:`, `@4xl:`, `@6xl:`).
- `PageHeader` title "AI Workforce", subtitle "Seven Grok bots. Application-owned task records coordinate them.". `actions` only when `view` loaded: `<AiModeBadge ai={view.ai} />` plus `PauseAllButton` only when `!view.system_paused`.
- `PausedBanner` rendered when `view.system_paused`.
- If `workforce.error && !view` -> `<ErrorState error onRetry={workforce.refresh} />` replaces DriverStrip + stats + bot grid (the coordination tabs below still render).
- `DriverStrip` only when `view`.
- Stats grid (`grid-cols-2 @3xl:grid-cols-4`) only when `view`:
  - "Working now": value `{working}` + ` of {bots.length}` (span `text-base font-medium text-slate-400`); sub = "Emergency pause is on" if `system_paused`, else "All bots are idle" if working === 0, else "Bots with a task in hand"; icon Zap. `working` = bots with `status === "working"`.
  - "Queued tasks": sum of `queue_depth`; sub "Across all bot queues"; icon Layers.
  - "Completed today": sum `completed_today`; sub `"{sum completed_total, en-US grouped} all time"`; icon CircleCheck.
  - "Waiting on people": count of tasks with status `awaiting_employee` or `awaiting_client`; "—" while tasks not loaded; sub "Tasks parked at a human gate"; icon Hourglass.
- Section `aria-label="Bots"`, heading "The seven bots" (`ui-label`). Grid `@xl:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-4`. While `view` undefined: 7 `BotCardSkeleton`. Bots sorted by `number` (numeric locale compare).
- Section `aria-label="Coordination"`: `Tabs` (label "Coordination views") with ids/labels: `handoffs` "Handoff feed" (no count), `tasks` "Task queue" (count = tasks length or null), `webhooks` "Webhooks" (count), `tools` "Tool registry" (count). Exactly one panel rendered.
- `BotInspector` and `RedirectModal` always mounted at the end (closed when `bot`/`task` is null).

## Interactive elements

### Page header / emergency
- **EF-01** Button "Pause all bots" (variant danger, icon OctagonPause). Visible only when workforce loaded and `!system_paused`. Opens ConfirmDialog (EF-02).
- **EF-02** ConfirmDialog tone danger, title "Pause all bots?", description "No bot will start new work until you resume. Work in flight stops at the next tool call.", confirm label "Pause all bots", no note field. `onConfirm`: `employeeApi.pauseAll()`. On failure: toast `{ title: "Bots were not paused", description: err.message (fallback "The bots could not be paused."), tone: "error" }` and rethrows so the dialog stays open showing the error. On success: toast `{ title: "All bots paused", description: "Nothing new starts until you resume.", tone: "warning" }`, then `await onChanged()` (= `refreshBots`), then the dialog closes itself. Cancel button "Cancel" (ConfirmDialog default).
- **EF-03** `PausedBanner`: `Callout tone="danger"` icon OctagonPause, title "All bots are paused", body "No bot starts new work, queued tasks stay queued and workflows wait where they are. Human decisions are still recorded and are picked up when you resume." Action Button "Resume all" (danger, sm, icon Play, `loading={busy}`): `employeeApi.resumeAll()`; success toast "All bots resumed", error toast title "Bots were not resumed"; onSuccess `refreshBots()`.
- **EF-04** `AiModeBadge` in header (see domain kit: static badge; tooltip only).

### DriverStrip ("How work flows" card)
- **EF-05** LinkButton "Change driver" (ghost, sm, iconRight ArrowRight) -> `/employee/admin`.
- Static content: CardHeader title "How work flows", subtitle "Task records live in the application. A driver only decides who reads the next record and calls the tools; validation, guardrails and execution are always backend code." An `<ol>` of three `<li>` (`@3xl:grid-cols-3`), in fixed order:
  1. driver `native`, name "Grok Bot routines", icon Webhook, text "A webhook wakes the routine in Grok Bot. The bot reads its brief, calls the tool endpoints and stops at each human gate." Readiness: `ai.native_bot` ? "Routine webhooks set" (ready) : "No routine webhook set".
  2. driver `api`, name "Grok API function calling", icon Sparkles, text "The control plane runs each bot in-app: its template is the system prompt and the tool registry is the function list." Readiness: `ai.grok_api` ? "API key set" : "No API key set". Also shows `ai.model` in mono when set (regardless of active).
  3. driver `sim`, name "Deterministic offline", icon Cpu, text "No model is called. Scripted bots make the same tool calls through the same guardrails, so the demo runs anywhere." Readiness always "Always available" (ready).
- Each item shows mono line `driver: {driver}`. Active item (`ai.driver === info.driver`): `aria-current="true"`, violet border/bg/ring (`border-violet-300 bg-violet-50/60 ring-1 ring-violet-200`), icon tile `bg-violet-600 text-white`, `Badge tone="violet" dot` "Active", and `· {ai.label}` in violet when `ai.label`. Inactive: `border-slate-200 bg-slate-50/50`. Readiness dot emerald-500 when ready else slate-300; text emerald-700 / slate-500.

### Bot cards (one per bot, 7)
Card: `padded={false}`, 3px top border coloured inline `style={{ borderTopColor: bot.color }}` (API colour). Content: `BotAvatar size="lg"`, mono `bot.number`, name (truncate, title attr), role (truncate, title attr), `BotStatus` (Working = violet-500 pulsing dot `animate-pulse-dot` / text violet-700; Idle = slate-300 / slate-500; Paused = amber-500 / amber-700; unknown falls back to Idle). Tagline in italics if present. Metrics `<dl>` 2x2: "Queue" (`queue_depth`, title "Tasks queued for this bot"), "Done today / total" (`completed_today` + ` / {completed_total en-US}`), "Avg time" (`formatSeconds(avg_seconds)`: null "—", 0<x<1 "<1s", "42s", "1m 35s", "1h 7m"; title "Average seconds per completed task"), "Last activity" (`timeAgo` or "No activity yet", title = `dateTime`).
- **EF-06** Current-task link (only when `bot.current_task`): `<Link href="/employee/workflows/{encodeURIComponent(task.workflow_id)}">` showing label "In flight when paused" if `bot.status === "paused"` else "Working on", task title (truncate), `{client_name} · {workflow_id}`; ArrowUpRight icon nudges on hover. Violet styling (`border-violet-200 bg-violet-50/70`).
  - When no current task, a dashed box with one of: "Held by the emergency pause. Use Resume all to let it work." (systemPaused) / "Paused. It keeps its queue and picks nothing up until resumed." (bot.paused) / "{n} task(s) waiting in its queue." (queue_depth > 0, singular "task" when 1) / "Waiting for the next handoff."
- **EF-07** Button "Pause" / "Resume" (label from `bot.paused`; sm, secondary, icon Pause/Play; `aria-label="{Pause|Resume} {bot.name}"`). `loading` when this bot's toggle is in flight; `disabled` when another bot's toggle is in flight OR `systemPaused`; `title="The emergency pause is on. Use Resume all first."` when systemPaused. Action: `employeeApi.resumeBot(id)` if `bot.paused` else `employeeApi.pauseBot(id)`, `key: bot.id`; success toast "{name} resumed" / "{name} paused"; error toast title "{name} was not resumed" / "{name} was not paused"; onSuccess `refreshBots()`.
- **EF-08** Button "Inspect" (sm, outline, icon ScanSearch, `aria-label="Inspect {bot.name}"`, `ml-auto`): `setInspectId(bot.id)` + `writeHash(bot.id)`.

### Bot inspector (Drawer, width "xl")
Open when `inspectId` resolves to a bot in the list (`inspected`); if the id is not in the roster (e.g. list not loaded yet) the drawer stays closed until it is. Title: `BotAvatar md` + mono number + name ("Bot" fallback). Subtitle `bot.role`. `headerAction` = `BotStatus`. Body component keyed `key={bot.id}` so the tab state resets per bot.
- **EF-09** Drawer close: X button, Esc, backdrop click -> `closeInspector()` (`setInspectId(null)`, hash restored to tab).
- **EF-10** Footer Button "Pause {name}" / "Resume {name}" (secondary, icon Pause/Play, `mr-auto`; `loading={toggling}`, `disabled={systemPaused}`, same title as EF-07). Same action as EF-07.
- **EF-11** Footer Button "Close" (outline) -> `closeInspector()`.
- Body: `bot.description` paragraph, `bot.tagline` italic paragraph (each if present).
- **EF-12** Tabs (label "{bot.name} details"): `template` "Template" (default), `tools` "Tools" (count), `queue` "Queue" (count), `recent` "Recent" (count), `activity` "Activity" (count). Counts null until detail loaded.
- States: `loading && !data` -> `LoadingBlock rows={8}`; `error && !data` -> `ErrorState` with retry (**EF-13** "Try again" -> `refresh`); else `div[role=tabpanel][aria-label={tab}]`.
- Template panel: if `detail.template.trim()` empty -> EmptyState icon FileText, "No template on file", "The control plane has no template for {name}. Add its markdown file under bots/ and reload." Else text "This exact text is the Grok Bot instruction for this role." + **EF-14** `CopyButton value={detail.template} label="Copy template"` + scrollable region (`max-h-[62vh] overflow-y-auto overscroll-contain`, `tabIndex={0}`, `role="region"`, `aria-label="{name} template"`) rendering `<Markdown text={detail.template} />` (front-matter box supported).
- Tools panel: empty -> EmptyState Wrench "No tools in scope" / "{name} cannot call any controlled business function." Else intro "{name} can call only these controlled functions. Every call is validated and executed by backend code; the guardrail column says who has to agree first." + Table columns Tool (mono name + slate Badge group) / What it does / Guardrail (`GuardrailText`). Row key `tool.name`.
- Queue panel: empty -> EmptyState Inbox "Queue is empty" / "Nothing is queued or running for {name} right now." Else `TaskTable tasks={detail.queue} showBot={false} onRedirect` (EF-20/EF-21 apply).
- Recent panel: empty -> EmptyState ListTodo "No finished tasks yet" / "Tasks {name} completes will be listed here with their result." Else `TaskTable tasks={detail.recent} showBot={false} showResult onRedirect`.
- Activity panel: `<ActivityFeed events={data.events} showClient linkWorkflows="employee" emptyText="{name} has not logged any activity yet." />` (workflow links -> `/employee/workflows/{id}`).

### Coordination tabs
- **EF-15** Tabs "Handoff feed" / "Task queue" / "Webhooks" / "Tool registry" -> `setTab` + `writeHash`.

#### Handoff feed (`HandoffPanel`)
- Header: `Badge tone="violet" icon={<PulseDot />}` "Live".
- **EF-16** FilterChips (group `aria-label="Filter the feed by event type"`) only when more than one event kind is present; otherwise text "Updates as bots hand work to each other.". Options: "All" (count = events length) then one chip per kind present, sorted by count descending, labels: handoff "Handoffs", tool_call "Tool calls", guardrail "Guardrails", approval "Approvals", decision "Decisions", webhook "Webhooks", message "Messages", learning "Learning", system "System", upload "Uploads", payment "Payments", status "Status" (unknown kind shows raw). Each chip is a `<button aria-pressed>`. If the selected kind disappears from the feed the filter silently falls back to "all" (state not reset, derived).
- **EF-17** IconButton "Refresh feed" (sm, RefreshCw) -> `handoffs.refresh()`; disabled while `refreshing`; a small Spinner shows next to it while refreshing.
- States: `loading && !events` -> LoadingBlock rows 8; `error && !events` -> ErrorState (retry = refresh); else `<ActivityFeed events={rows} showClient linkWorkflows="employee" emptyText="No handoffs yet. Upload an invoice in the client portal or start a month-end close to see the bots pass work along." />`.

#### Task queue (`TaskQueue`)
- Sort: `updated_at` descending (memoised on `tasks`). Counts memoised per filter.
- **EF-18** FilterChips (`aria-label="Filter tasks by status"`): "All" (all), "Queued" (`queued`), "Running" (`running`), "Awaiting" (`awaiting_employee`,`awaiting_client`), "Completed" (`completed`,`validated`,`executed`), "Failed" (`failed`,`blocked`). Counts shown once tasks loaded. Changing filter resets pagination to 40.
- Right side: Spinner while refreshing; "{n} task(s)" (singular when 1).
- States: loading -> LoadingBlock rows 6; error -> ErrorState retry `tasks.refresh()`; empty -> EmptyState icon ListTodo, title per filter: All "No task records yet." / Queued "Nothing is waiting in a queue." / Running "No bot is working on a task right now." / Awaiting "No task is waiting on an accountant or a client." / Completed "No task has completed yet." / Failed "No failed or blocked tasks."; description "A task record is created each time a workflow hands work to a bot." (all) or "Try another status, or show every task." with **EF-19** Button "Show all tasks" (secondary, sm) -> `setFilter("all")` (note: does not reset `shown`).
- `TaskTable` (shared): columns Bot (`BotChip`, hidden when `showBot=false`), Task, Client, Status (`<StatusChip kind="task" status viewer="employee" />`), Attempts (numeric; `font-semibold text-amber-700` when > 1), Updated (`timeAgo`, title `dateTime`), Workflow, Actions (sr-only header, only with `onRedirect`). Task cell: title, mono `task.id` + ` · {titleCase(stage)}` if stage, `result_summary` only when `showResult`, and a violet box "Human instruction: {instruction}" when `task.instruction`. Client "—" when empty. Row key `task.id`.
- **EF-20** `WorkflowLink` (per row with `workflow_id`): `<Link href="/employee/workflows/{encodeURIComponent(id)}" title="Open workflow">` showing the id in mono; "—" otherwise.
- **EF-21** Button "Redirect" per row (sm, icon CornerUpRight, `aria-label="Redirect task {id}: {title}"`); variant `outline` when `canRedirect(task)` (status queued | running | blocked) else `ghost`. Never disabled: always opens RedirectModal (`setRedirecting(task)`), which explains why it cannot be redirected.
- **EF-22** Pagination Button "Show {min(40, remaining)} more of {remaining}" (ghost, sm) when more rows than shown -> `setShown(n + 40)`. Page size 40.

#### Redirect modal (`RedirectModal`)
Renders nothing when `task` null; form is keyed by `task.id` (state resets per task). `Modal open size="md" dismissible={!busy}` title "Redirect task", description "Send this step back with your instruction, or hand it to a different bot."
- Summary box: task title; `KeyValue columns={2}`: "Assigned to" (`BotChip`), "Status" (`StatusChip kind="task" viewer="employee"`), "Client", "Workflow" (WorkflowLink or —), "Task" (mono id), "Attempts so far". Then "Last result: {result_summary}" and "Previous instruction: {instruction}" when present.
- Gate (when `!canRedirect(task)`), shown as `Callout tone="warning"`:
  - status `awaiting_employee` / `awaiting_client`: title "This step is waiting on a human decision", body "It is parked at a human gate, so there is nothing for a bot to redo. Record the decision in the workflow and the bots continue from there."
  - status `failed`: "The workflow stopped on this task" / "A failed workflow is restarted with Retry on its workflow page, not by redirecting a single task."
  - anything else: "This task is finished" / "Only the step a workflow is currently on can be redirected. Open the workflow to see where it is now."
- **EF-23** Textarea, Field label "Instruction for the bot", hint "Added to the task brief for the next attempt.", rows 4, placeholder "e.g. Use the vendor's history before proposing an account, and cite the invoice line you relied on.", `data-autofocus=""` (Modal focuses it on open), disabled while busy. Keyboard: Cmd/Ctrl+Enter submits. Hidden when gated.
- **EF-24** Select, Field label "Reassign to", hint "The new bot only gets the tools its own role allows." First option value "" = "Keep with {currentName}"; then every other bot (excluding the current one) as "{number} · {name}" + " (paused)" when paused. Options come from the loaded roster sorted by number, or the static seven from `BOTS` when the roster is empty. Disabled while busy. Hidden when gated.
- Below the select: if the chosen target is paused -> `Callout tone="warning"` "{target.name} is paused. The task waits in its queue until you resume that bot."; else help text "Give an instruction, pick another bot, or both. The step runs again and the redirect is recorded in the audit trail. The same guardrails apply: a redirect cannot approve, pay or publish anything."
- **EF-25** Footer Button "Cancel" (secondary; label "Close" when gated; disabled while busy) -> `onClose` (`setRedirecting(null)`).
- **EF-26** Footer Button "Redirect task" (primary, icon CornerUpRight; `loading={busy}`; `disabled` when no instruction text and no target; title "Add an instruction or pick another bot first" when disabled). Not rendered when gated. Action: `employeeApi.redirectTask(task.id, { instruction: text || undefined, bot: target?.id })`. Success toast: "Task handed to {target.name}" when reassigned, else "Task sent back to {currentName} with your instruction". Error toast title "Task was not redirected". onSuccess: `onDone(updated)` (page: bump `detailVersion`, refresh tasks + workforce + handoffs) then `onClose()`. Form `onSubmit` also calls the same submit (preventDefault).
- **EF-27** Footer LinkButton "Open workflow" (primary) only when gated and `task.workflow_id` -> `/employee/workflows/{id}`, also calls `onClose` on click.
- Modal close X / Esc / backdrop (blocked while busy).

#### Webhooks (`WebhookTable`)
- Sort: `ts` descending (memoised).
- **EF-28** FilterChips (`aria-label="Filter webhook deliveries"`): "All", "Outbound", "Inbound", "Failed" (`!ok`), each with a count once loaded.
- Legend text: "Outbound = Arbor Ledger calls a routine · Inbound = a bot calls the control plane" (+ Spinner while refreshing).
- States: loading LoadingBlock rows 6; error ErrorState; empty with filter all -> EmptyState icon Webhook "No webhook deliveries yet" / "A delivery is logged when a client uploads an invoice or you start a month-end close, and each time a bot calls back." + **EF-29** LinkButton "Open integrations" (secondary, sm) -> `/employee/admin`. Empty with other filter -> title "No failed deliveries" (failed) or "No {filter} deliveries"; description "Every logged delivery was accepted." (failed) or "Nothing in the log matches this filter."; **EF-30** Button "Show all deliveries" -> `setFilter("all")`.
- Table columns: Time (`timeAgo`, title `dateTime`), Direction (Badge violet + ArrowUpRight "Outbound" / Badge teal + ArrowDownLeft "Inbound"), Event (mono), Target (mono, truncate, title; "—"), Status (`StatusCode`: text = `status_code` or "OK"/"No response" when null; emerald-700 + emerald dot when ok else rose-700 + rose dot; title "Delivered"/"Delivery failed"; sr-only " delivered"/" failed"), Latency (numeric, "{rounded en-US} ms" or "—"), Driver (`DriverBadge` for native/api/sim; slate Badge `titleCase` for other strings; "—"), Workflow (**EF-31** WorkflowLink or "—"), Detail ("—" when empty). Failed rows get `bg-rose-50/40`. Row key `d.id`.

#### Tool registry (`ToolRegistry`)
- States: loading -> Card + LoadingBlock rows 8; error -> ErrorState (retry `tools.refresh()`); no tools -> Card + EmptyState Wrench "The tool registry is empty" / "No controlled business functions are registered, so bots cannot act on anything."
- Intro: "Bots can only propose through these {n} functions. Backend code validates and executes each call; the numbered circles show which bots may call it."
- **EF-32** Input `type="search"` placeholder "Filter tools or bots", `aria-label="Filter tools"`, leading Search icon. Client-side filter (case-insensitive substring) over `name group description guardrail` + bot display names. Memoised on `[tools, needle]`.
- Grouping: by `tool.group` ("Other" when empty); group order fixed: "Context & intake", "Accounting & reports", "Cash & billing", "Communications", "Workflow & learning", then others alphabetically. Each group is a Card with header `{group}` and "{n} tool(s)".
- No matches: Card + EmptyState Search "No tool matches that filter" / `Nothing in the registry matches "{query}".` + **EF-33** Button "Clear filter" (secondary, sm) -> `setQuery("")`.
- Tool row (`<li>`, key `tool.name`): `<code>` name, `GuardrailText`, description; avatar stack (`role="group"`, `aria-label="Bots allowed to call {name}"`, `-space-x-1`, each `BotAvatar size="sm"` with `ring-2 ring-white`, bots ordered by `BOT_ORDER`) or "No bot in scope".
- **EF-34** Button "Parameters" (ghost, sm, icon Braces, chevron rotates 180 when open; `aria-expanded`, `aria-controls="tool-schema-{name}"`). Only when `tool.parameters` has keys. Toggles a panel listing parameter names from `parameters.properties` as mono chips with a rose "required" tag for names in `parameters.required` ("This function takes no arguments." when there are none) plus a `<pre>` (dark `bg-slate-900 text-slate-100`, `max-h-64 overflow-auto`) with `JSON.stringify(parameters, null, 2)`. Per-row local state (collapses if the row remounts, e.g. filter change).
- **EF-35** `CopyButton value={schema} label="Copy schema"` inside the open panel.
- `GuardrailText` behaviour: empty -> "—"; exactly `A|B|C|D` -> `<GuardrailBadge klass>`; otherwise a `Badge` with the raw text toned by the strictest class letter mentioned (D rose > C blue > B amber > A emerald; slate when none), `title="Guardrail: {text}"`.

## Fragile points (workforce)
- Hash sync both ways (see above); `writeHash` uses `replaceState(null, …)` deliberately.
- `toggle.isBusy(bot.id)` keyed loading; other cards are disabled while any toggle runs.
- `detailVersion` is part of the inspector `deps`, so a pause/resume or redirect forces a detail refetch.
- `InspectorBody key={bot.id}`, `RedirectForm key={task.id}`.
- Container queries on the page root (`@container`); `ToolRow` uses `@3xl:flex-row`.
- Bot top border colour comes from the API (`bot.color`) via inline style.
- `FilterChips` exact API: `{ options: {id,label,count?}[], value, onChange(id), label, className? }`, buttons `aria-pressed`.

---

# 2. `/employee/knowledge` (prefix EK)

## Files
| File | Lines | Role |
|---|---|---|
| `app/employee/knowledge/page.tsx` | 114 | page (`KnowledgePage`) |
| `components/employee/knowledge/learning-loop.tsx` | 102 | `LearningLoop` six-step strip |
| `components/employee/knowledge/metrics-panel.tsx` | 94 | `MetricsPanel`, `MetricsSkeleton` |
| `components/employee/knowledge/review-queue.tsx` | 337 | `ReviewQueue`, `FeedbackKindBadge` |
| `components/employee/knowledge/feedback-diff.tsx` | 97 | `FeedbackDiff` |
| `components/employee/knowledge/rule-actions.tsx` | 181 | `RuleActions` (buttons + 3 confirm dialogs) |
| `components/employee/knowledge/rule-drawer.tsx` | 224 | `RuleDrawer` |
| `components/employee/knowledge/rules-tab.tsx` | 163 | `RulesTab` |
| `components/employee/knowledge/policies-tab.tsx` | 206 | `PoliciesTab` |
| `components/employee/knowledge/skills-tab.tsx` | 84 | `SkillsTab` |
| (shared) `components/employee/workforce/util.ts`, `filter-chips.tsx` | | `useHashTarget`, `writeHash`, `formatSeconds`, `FilterChips` |

## Data source
Single fetch: `useApi(() => employeeApi.knowledge(), { topics: ["knowledge", "approvals"] })` (default poll 8000). Returns `Knowledge { rules, feedback, policies, skills, metrics }`. Uses `setData` for optimistic rule replacement.

`applyRule(rule)`: if data loaded, replace the rule with the same id in `data.rules` or prepend it when unknown, via `setData`; then `refresh()`. Passed as `onRuleChanged` / `onChanged`.

Page state: `tab` ("review" default | "rules" | "policies" | "skills"), `ruleId: string|null` (opens the drawer on any tab).

## Hash handling
- `useHashTarget`: hash in `["review","rules","policies","skills"]` -> select that tab; hash matching `/^RULE-/i` -> `setTab("rules")` + `setRuleId(hash.toUpperCase())` (drawer opens once data contains that id; unknown id = drawer stays closed).
- Selecting a tab: `writeHash(id === "review" ? null : id)`. Opening / closing the drawer does NOT write the hash.
- Deep links to keep: `/employee/knowledge#rules`, `#policies`, `#skills`, `#RULE-003`.

## Layout and states
- Root `div.@container.space-y-6`.
- `PageHeader` title "Knowledge & Learning", subtitle "Scoped, evaluated improvements - not autonomous model retraining."
- **EK-01** IconButton "Refresh" (variant outline, RefreshCw) -> `refresh()`; disabled while `refreshing || loading`; a Spinner (`h-4 w-4 text-slate-400`) appears beside it while refreshing.
- `LearningLoop knowledge={data}` renders ALWAYS (also during loading / error, with counters hidden while `knowledge` undefined).
- `loading && !data` -> `MetricsSkeleton` + Card with `LoadingBlock rows={8}`. `error && !data` -> `ErrorState` (**EK-02** retry -> refresh). Else metrics + tabs.
- `RuleDrawer` always mounted.

### LearningLoop (static, no interaction)
Card `padded={false}` with its own `@container`; `<ol>` grid 1 / `@lg:2` / `@3xl:3` / `@5xl:6` columns, `gap-px bg-slate-100` draws dividers. Six steps (number, title, line, live counter):
1. Capture - "A human edit or a client preference is recorded as feedback." - `{feedback with status captured}` "to review" (icon PenLine)
2. Propose - "The Learning bot proposes a scoped rule, never a model change." - `{rules proposed}` "proposed" (Lightbulb)
3. Evaluate - "Regression and held-out cases run against the proposal." - `{rules with test_results !== null}` "tested" (FlaskConical)
4. Approve - "An authorized employee signs off. Bots cannot approve themselves." - `{rules proposed}` "awaiting you" (UserCheck)
5. Publish - "Versioned knowledge the bots retrieve on their next task." - `{rules published}` "live" (Rocket)
6. Measure - "Accuracy, acceptance, review time, and a one-click rollback." - `{rules rolled_back}` "rolled back" (Gauge)
ChevronRight separators only at `@5xl`. Icon tiles `bg-accent-soft text-accent-strong`.

### MetricsPanel (static)
Grid `@5xl:grid-cols-5`; six `Stat` tiles (2 cols, `@2xl:3`):
- "Acceptance rate" `pct(acceptance_rate, 0)` sub "Bot proposals approved unchanged" (ThumbsUp)
- "Automation rate" `pct(auto_rate, 0)` sub "Work finished with no human touch" (Sparkles)
- "Corrections (30d)" `corrections_30d` sub "{missed_exceptions} missed exception(s)" (PenLine)
- "Rules published" `rules_published` sub "{rules_proposed} awaiting your approval" or "None awaiting approval" (BookOpen)
- "Avg review time" `formatSeconds(avg_review_seconds)` or "—" when 0 sub "From decision request to sign-off" (Timer)
- "Hours saved (30d)" `"{n, max 1 decimal}h"` sub "Estimated from work the bots completed" (Clock)
Card "Weekly trend" subtitle "Share of proposals accepted unchanged vs. work completed automatically" with `<BarChart height={212} ariaLabel="Acceptance rate and automation rate by week" format={(n) => pct(n, 0)} />`. Series (hard-coded colours): `acceptance` "Accepted unchanged" `#0f766e` (teal-700), `auto` "Automated" `#7c3aed` (violet-600). Data = `metrics.weekly[]` `{label, acceptance, auto}`. The chart is keyboard / hover interactive (see domain kit BarChart).

## Interactive elements
- **EK-03** Tabs (label "Knowledge base"): "Review queue" (count = proposed rules + captured feedback), "Rules" (count rules), "Policies" (count), "Skills" (count).

### Review queue tab (`ReviewQueue`)
Three sections, each with heading + count pill + hint:
1. "Proposed rules awaiting your approval" - hint "Class B: learning deployment needs an employee sign-off." Rules with `status === "proposed"`, newest `created_at` first. Empty: Card + EmptyState Lightbulb "No rule is waiting for approval" / "When the Learning bot turns a correction into a scoped rule it lands here with its test run."
2. "Captured corrections" - hint "Human edits and client explanations not yet turned into a rule." Feedback with `status === "captured"`, newest `at` first, grid `@4xl:grid-cols-2`. Empty: EmptyState PenLine "No corrections to review" / "Corrections you make on a decision package, and explanations clients give, are captured here."
3. "Recently handled" - hint "Feedback that already became a rule or was dismissed." Feedback with status other than captured, newest first, max 12. Empty: EmptyState Inbox "Nothing handled yet" / "Feedback moves here once it is proposed, published or dismissed."

**Proposed rule card** (`Card` with `border-l-[3px] border-l-amber-400`): mono rule id, `StatusChip kind="rule"`, `v{version}`, title, "Proposed by" `ActorChip actor={rule.proposed_by}`, `<time>` timeAgo (title dateTime); `RuleSummary rule`; description; "Learned from" box when the source feedback is known (`FeedbackKindBadge`, "{by} · {timeAgo}", summary, `FeedbackDiff` with `bg-white`); "Evaluation" + `TestResults run={rule.test_results}`; footer actions:
- **EK-04** Button "Approve and publish" (primary, sm, icon CircleCheck; only `status === "proposed"`). If `test_results === null` or `test_results.failed > 0` -> opens approve ConfirmDialog (EK-08). Otherwise directly `employeeApi.approveRule(rule.id)` with success toast "{id} approved and published", error title "Rule was not published", onSuccess `applyRule`. `loading` while approving; disabled while the test action is busy.
- **EK-05** Button "Run tests" (secondary, icon FlaskConical; all statuses). `employeeApi.testRule(rule.id)`; error toast title "Tests did not run". On success a custom toast: all pass -> `{ title: "All {total} test cases passed", description: "{id} · {title}", tone: "success" }`; failures -> `{ title: "{failed} of {total} test cases failed", description: "{id} · {title}", tone: "warning" }`; no results -> `{ title: "Tests ran", description: "{id} recorded no cases", tone: "info" }`. Then `onChanged(updated)`. `loading` while testing; disabled while approving.
- **EK-06** Button "Reject" (outline, icon X; only proposed; rose via CSS var override `[--accent-soft:#fff1f2] [--accent-strong:#be123c] [--accent:#e11d48]`). Disabled while busy. Opens reject ConfirmDialog (EK-09).
- **EK-07** Button "Roll back" (outline, icon Undo2; only `status === "published"`; same rose override). Opens rollback ConfirmDialog (EK-10). (Appears in the drawer, since queue cards are only proposed.)
- **EK-08** ConfirmDialog approve: title "Publish with failing tests?" (failing) or "Publish without a test run?" (untested); description = `ruleSentence(rule)`; confirm "Approve and publish"; optional note labelled "Sign-off note", placeholder "Why this is safe to publish"; body `Callout tone="warning"`: "{failed} of {total} test cases fail. Once published, bots apply this rule to matching work." or "This rule has not been evaluated yet. The cases run when you publish, but you will not have seen the result. Use Run tests first to review them." onConfirm: `employeeApi.approveRule(rule.id, note || undefined)`; success toast `{ title: "{id} approved and published", description: updated.title, tone: "success" }`; failure toast `{ title: "Rule was not published", description: err.message, tone: "error" }` and the dialog stays open.
- **EK-09** ConfirmDialog reject: tone danger, title "Reject {id}?", description "The proposal is closed and bots never apply it. Your reason is kept in the rule's history and goes back to the Learning bot.", confirm "Reject rule", note label "Reason" REQUIRED, placeholder "e.g. Too broad: this vendor also sells consumables." `employeeApi.rejectRule(rule.id, note)`; toasts "{id} rejected" / "Rule was not rejected".
- **EK-10** ConfirmDialog rollback: tone danger, title "Roll back {id}?", description "Bots stop applying this rule immediately. Entries it already produced are not changed; matching work goes back to employee review.", confirm "Roll back rule", note "Reason" REQUIRED, placeholder "e.g. Misclassified two invoices last week." `employeeApi.rollbackRule(rule.id, note)`; toasts "{id} rolled back" / "Rule was not rolled back".
- **EK-11** Link "Workflow {id}" with ArrowUpRight (only when `rule.workflow_id`) -> `/employee/workflows/{id}`.
- **EK-12** text button "Details and history" -> `onOpenRule(rule.id)` (opens RuleDrawer).

**Captured correction card**: `FeedbackKindBadge` (correction "Correction" amber, confirmation "Confirmation" emerald, rejection "Rejection" rose, client_preference "Client preference" blue, explanation "Client explanation" blue; unknown = raw kind slate), mono feedback id, client name, "{by} · {timeAgo}", summary, `FeedbackDiff`.
- **EK-13** Button "Propose a rule" (primary sm, icon Sparkles, violet via `[--accent-strong:#6d28d9] [--accent:#7c3aed]`). `employeeApi.proposeFromFeedback(feedback.id)`, key `propose:{id}`; success toast "The Learning bot proposed a rule"; error title "No rule was proposed"; onSuccess `applyRule(rule)`. `loading` for this card; other cards' buttons disabled while any action is busy.
- **EK-14** Button "Dismiss" (secondary sm, icon X). `employeeApi.dismissFeedback(feedback.id)`, key `dismiss:{id}`; success "Correction dismissed"; error title "Correction was not dismissed"; onSuccess `refresh()`.
- **EK-15** Link "Workflow {id}" (when `feedback.workflow_id`).

**Recently handled row**: `StatusChip kind="feedback"`, `FeedbackKindBadge`, summary, "{by} · {timeAgo}".
- **EK-16** button with the rule id (mono, title "Open the rule") only when `feedback.rule_id` exists in `knowledge.rules` -> opens RuleDrawer.

`FeedbackDiff({ before, after, className })`: merges `account_code` + `account_name` into one "account" key; one row per key (label `titleCase(key)`); unchanged values show value + "unchanged"; changed shows before struck through in rose (`sr-only` "Before: "), arrow, after in emerald semibold (`sr-only` "After: "); "not booked" when `after` is null; numbers formatted as money when the key matches `/amount|total|price|balance|usd/i`; booleans Yes/No; arrays joined with ", "; objects JSON. Renders nothing when both null or no keys.

### Rules tab (`RulesTab`)
- **EK-17** FilterChips (`aria-label="Filter rules by status"`): "All", "Published", "Proposed", "Rejected", "Rolled back" with counts computed within the selected scope. (No chip for `approved`.)
- **EK-18** Select labelled "Scope" (plain `<label>` wrapper): "All scopes" (`all`), "Firm-wide" (`firm`), then each client that has a client-scoped rule (sorted by name; value = client id). If the selected client no longer has rules the effective scope falls back to `all`.
- Sort: status rank `proposed 0, approved 1, published 2, rolled_back 3, rejected 4`, then id numeric compare.
- Empty: EmptyState BookOpen; filtered -> "No rule matches these filters" / "Try another status or scope." + **EK-19** Button "Clear filters" (resets both); unfiltered -> "No rules yet" / "Rules appear here once the Learning bot proposes one from a human correction."
- **EK-20** Table row click (`Tr onClick`, `selected={rule.id === selectedId}`, `aria-label="Open {id}: {title}"`; keyboard Enter / Space) -> opens RuleDrawer. Columns: Rule (mono id), Title, Scope (violet Badge "Firm-wide" or client name + "Client rule"), "When → then" (`ruleParts(rule).when` without leading "When", capitalised, violet ArrowRight, sr-only "then ", `{account_code} {account_name}`), Version `v{n}`, Status (`StatusChip kind="rule"`), Applied (numeric, en-US).

### Rule drawer (`RuleDrawer`, Drawer width "lg")
Title = rule title ("Rule" fallback); subtitle = mono id + `StatusChip kind="rule"` + `v{version}`.
- **EK-21** Close: X / Esc / backdrop / footer Button "Close" (ghost, `mr-auto`) -> `setRuleId(null)`.
- Footer: `RuleActions size="md"` (EK-04 .. EK-10 apply by status: proposed = Approve and publish + Run tests + Reject; published = Run tests + Roll back; anything else = Run tests only).
- Body: violet box with `RuleSummary`; description; Section "Condition" (`KeyValue columns=2`): "Applies to" ("Bank transactions" when `condition.source === "bank_txn"` else "Vendor bills"), "Vendor", "Description contains" (code chip), "Amount range" ("Any amount" / "Up to $X" / "$X or more" / "$X to $Y"). Section "Action": "Book to" (mono code + name), "Treatment" (expense "Expense", capitalize "Capitalize (asset)", cogs "Cost of goods sold", revenue "Revenue", other "Other"; fallback titleCase), "Automation" (`GuardrailBadge klass={auto_validate ? "A" : "B"}` + "Bots may apply it without review" / "Matches still go to employee review"), "Times applied". Section "Provenance": "Scope" ("Firm-wide (all clients)" / client name / "One client"), "Proposed by" (`ActorChip`), "Created" (dateTime), "Approved by" (`ActorChip actorType="employee"`), "Published", "Workflow" (**EK-22** Link mono id + ArrowUpRight -> `/employee/workflows/{id}`). Section "Learned from" (only with source feedback): kind badge, feedback id, by + timeAgo, summary, `FeedbackDiff`. Section "Evaluation": `TestResults`. Section "Version history": timeline sorted newest `at` first then version desc; first dot `bg-accent`, others slate-300; each: `v{version}`, `StatusChip kind="rule" status={entry.status}`, dateTime (title timeAgo), `ActorChip actor={entry.by}`, note. Empty: "No history recorded yet." Keys: `{version}-{status}-{at}-{index}`.

### Policies tab (`PoliciesTab`)
- Empty: Card + EmptyState Scale "No policies are defined" / "Guardrail policies decide what bots may automate and what needs a person."
- Intro: "Policies are enforced by backend code on every tool call, not by the bots. A change applies to the next proposal and is written to the audit trail."
- One Card per guardrail class in order A, B, C, D (skipped when empty), left rail colour: A `border-l-emerald-400`, B `border-l-amber-400`, C `border-l-blue-400`, D `border-l-rose-400`. Header: `GuardrailBadge klass`, class description from `GUARDRAILS[klass].description`, "{enabled} of {n} enabled". Policies sorted by `code` numeric.
- Policy row (`<li>`, `@4xl:flex-row`; greyed `bg-slate-50/70` + "Disabled" text when off): code chip, title, description.
- **EK-23** Threshold number Input (only when `policy.threshold !== null`): `type="number" inputMode="decimal" min=0`, `max=1` and `step=0.01` for unit `confidence`, `step=50` for `usd`, `step="any"` otherwise; "$" prefix for usd, "0-1" suffix for confidence; sr-only label "{code} threshold in US dollars" / " (confidence, 0 to 1)"; `aria-invalid` on error; disabled while saving. `id` from `useId()`. Draft state `null` = follow saved value.
  - Validation messages (`role="alert"`, shown only when changed): "Enter a number", "Must be between 0 and 1" (confidence), "Cannot be negative".
  - Helper line when valid: "Saved value: {label}" when changed, else "US dollars" / "Confidence, 0 to 1" / "Threshold".
- **EK-24** Button "Save" (`type="submit"`, sm, secondary; `loading` while saving; disabled unless changed and valid). Form submit (Enter in the input) does the same. `employeeApi.updatePolicy(policy.id, { threshold })`; success toast "{code} threshold saved"; error title "{code} was not changed"; onSuccess awaits `refresh()` then clears the draft.
- **EK-25** IconButton "Reset to {saved threshold label}" (sm, RotateCcw), visible only while a draft exists and not saving -> discards the draft.
- **EK-26** Switch (label "Enabled" / "Disabled", `aria-label="{code} {title}: enabled|disabled"`, `className="w-28"`). Optimistic `pendingEnabled`; `employeeApi.updatePolicy(policy.id, { enabled })`; success toast "{code} enabled" / "{code} disabled"; error title "{code} was not changed"; always awaits `refresh()` afterwards then clears the pending state (so a refused change snaps back). Disabled while its request is in flight.

### Skills tab (`SkillsTab`)
- Empty: EmptyState Puzzle "No skills are published" / "A skill is a versioned playbook a bot retrieves before it works a task."
- Intro: "Skills are versioned with the bot templates. Publishing a rule changes what a bot retrieves; it never changes the model or widens the tools a skill may use."
- Grid `@2xl:grid-cols-2 @5xl:grid-cols-3`, sorted by bot order then name. Card: `BotChip bot={skill.bot}`, version chip (title "Skill version"), name, description, "Tools ({n})" + mono chips or "This skill calls no tools."
- **EK-27** LinkButton "Inspect bot" (ghost, sm, iconRight ArrowRight) -> `/employee/workforce#{skill.bot}` (relies on the workforce hash deep link).

## Fragile points (knowledge)
- `setData` optimistic update followed by `refresh()`; identical payload keeps references so forms (policy drafts) do not reset on poll.
- Rose / violet button colouring is done by overriding `--accent*` CSS variables through Tailwind arbitrary properties on the Button's className; a redesign of Button must keep reading those variables or re-implement the tones.
- `RuleActions` holds three ConfirmDialogs per instance (each queue card and the drawer mount their own).
- The page root must stay a container (`@container`) for the `@…:` grid breakpoints.
- Tr row click ignores clicks on nested interactive elements (kit behaviour).

---

# 3. `/employee/messages` (prefix EM)

## Files
| File | Lines | Role |
|---|---|---|
| `app/employee/messages/page.tsx` | 131 | page (`MessagesPage`) |
| `components/employee/messages/thread-list.tsx` | 161 | `ThreadList`, `sortThreads`, `lastMessage`, `ClientAvatar` |
| `components/employee/messages/thread-pane.tsx` | 93 | `ThreadPane` |
| `components/employee/admin/use-hash.ts` | 41 | `useHash` (shared with admin) |
| `components/domain/message-thread.tsx` | 327 | `MessageThread` composer + list (see domain kit) |

## Data source
`useApi(() => employeeApi.threads(), { topics: ["messages"] })` (poll 8000). Mutation: `employeeApi.sendMessage(clientId, body)` through `useAction`.

## State and hash
- `useHash()` (`useSyncExternalStore` over `hashchange`, `popstate` and the custom window event `arbor:hash`; server snapshot ""). `setHash(next)` = `history.replaceState(null, "", next ? "#"+encodeURIComponent(next) : pathname+search)` then dispatches `arbor:hash`.
- Selected thread: the thread whose `client.id === hash` (e.g. `/employee/messages#CL-001`), else the first thread after sorting.
- `mobileThread: boolean|null`: null = not chosen; on phones (`< lg`) only one pane shows: the thread pane when `mobileThread ?? Boolean(linked)`, else the list. A deep link opens directly into the thread on phones.
- `query` (list filter) lives in the page so it survives pane switches.
- Sorting (`sortThreads`, memoised on `data`): latest message time desc; threads with no messages last; ties by client name.
- `unread` = sum of positive `thread.unread`.

## Layout and states
- `PageHeader` title "Messages", subtitle "One thread per client, shared with the client portal. People and bots write in the same place." Actions (only once data loaded): `Badge tone="teal" dot` "{unread} unread" when > 0, else `Badge tone="slate"` "All caught up".
- Pane height constant: `h-[calc(100dvh-17rem)] min-h-[28rem] sm:h-[calc(100dvh-14.5rem)] sm:min-h-[30rem]`; grid `grid-rows-[minmax(0,1fr)] lg:grid-cols-[20rem_minmax(0,1fr)]`. Only the list and the thread scroll.
- Loading: skeleton grid (`aria-busy="true"`, `aria-label="Loading messages"`), right pane hidden below lg.
- Error: `ErrorState` (**EM-01** retry -> refresh).
- No threads: Card + EmptyState MessagesSquare "No client threads yet" / "A thread opens for each client as soon as the firm has one. Messages from clients, staff and the bots all land here." + **EM-02** LinkButton "Open clients" (secondary) -> `/employee/clients`.
- Otherwise two Cards: `role="region" aria-label="Client threads"` and `role="region" aria-label="Thread with {client.name}"`.

## Interactive elements
- **EM-03** Search Input (`type="search"`, placeholder "Find a client", `aria-label="Find a client thread"`): client-side filter on client `name`, `industry`, `owner_name`, `city` (case-insensitive substring). No match: EmptyState Search "No client matches" / `Nothing matches "{query}". Try the client or owner name.`
- **EM-04** Thread row button (one per client; `aria-current="true"` when selected; selected = `bg-accent-soft` + 2px accent bar on the left): shows `ClientAvatar` (initials, blue-50 / blue-700), client name (semibold when unread), `timeAgo(last.at)`, industry, preview "{who}: {text}" (who = "{Bot name} bot" for bots via `resolveBot`, "You" when the employee's `from_name === user.name`, else the sender's first name; text has markdown characters ``* _ ` # >`` stripped and whitespace collapsed) or "No messages yet", and an unread pill (`bg-accent`, title "{n} unread", sr-only " unread"). Click -> `setHash(client.id)` + `setMobileThread(true)`.
- **EM-05** IconButton "Back to all threads" (ArrowLeft, `lg:hidden`) -> `setMobileThread(false)`.
- **EM-06** Link client name -> `/employee/clients/{encodeURIComponent(client.id)}`. Next to it `HealthChip health={client.health}`.
- **EM-07** `mailto:` link with the owner email (Mail icon), only when `client.owner_email`. Line reads "Owner {owner_name} · {industry} · {email}".
- **EM-08** Button "Draft with Grok" (ghost, sm, Sparkles, `text-violet-700 hover:bg-violet-50`) -> `assistant.open("Draft a reply to {owner_name} at {client.name} about ")` (prefills the Ask Grok input, never sends).
- **EM-09** LinkButton "Open client" (outline, sm, iconRight ArrowUpRight) -> same client URL.
- **EM-10** Message composer (domain `MessageThread`, `key={client.id}` so draft and scroll reset per thread; `viewer="employee"`; placeholder "Message {ownerFirstName} at {client.name}" where the first name strips a leading "Dr."). Enter sends, Shift+Enter newline, Send button. `onSend`: `employeeApi.sendMessage(selected.client.id, body)`; success toast "Message sent to {client.name}"; error toast title "Message not sent"; on failure the handler throws so the draft stays; on success `await refresh()`. `sending={busy}`.
- Footer note: "{owner_name} sees this thread on the Connect page of the client portal, together with updates the bots post."

## Fragile points (messages)
- Fixed viewport-relative pane height (assumes the shell's top bar + page header heights: 17rem / 14.5rem offsets). Changing the shell header or PageHeader size requires re-tuning.
- `min-h-0` chains for nested scrolling; `MessageThread` gets `className="min-h-0 flex-1 px-3 pb-3 sm:px-4"`.
- Hash is the selection source of truth; custom event `arbor:hash` is needed because `replaceState` fires no `hashchange`.

---

# 4. `/employee/admin` (prefix EA)

## Files
| File | Lines | Role |
|---|---|---|
| `app/employee/admin/page.tsx` | 51 | page (`FirmAdminPage`) |
| `components/employee/admin/use-hash.ts` | 41 | `useHash` |
| `components/employee/admin/shared.tsx` | 110 | `useIntegrationSave`, `useConfirmedAction`, `TestResultNote`, `FieldRow`, `MonoValue`, `isHttpUrl` |
| `components/employee/admin/integrations-tab.tsx` | 73 | `IntegrationsTab` |
| `components/employee/admin/driver-card.tsx` | 130 | `DriverCard` |
| `components/employee/admin/grok-api-card.tsx` | 188 | `GrokApiCard` |
| `components/employee/admin/routines-card.tsx` | 279 | `RoutinesCard` (RoutineBlock, TimeoutForm) |
| `components/employee/admin/reach-card.tsx` | 162 | `ReachCard` |
| `components/employee/admin/demo-controls-tab.tsx` | 142 | `DemoControlsTab` (ResetCard) |
| `components/employee/admin/audit-log-tab.tsx` | 328 | `AuditLogTab` (AuditTable) |
| `components/employee/admin/team-tab.tsx` | 169 | `TeamTab` |

## Page
- `PageHeader` eyebrow `meta.firm_name`, title "Firm admin", subtitle "Connect Grok, control the demo, review the audit trail and see who is on the team." Actions: `Badge tone="rose" dot` "Bots paused" when `meta.system_paused`; `AiModeBadge ai={meta.ai}`.
- **EA-01** Tabs (label "Firm admin sections", `className="mb-5"`), with icons: `integrations` "Integrations" (Plug), `demo` "Demo controls" (FlaskConical), `audit` "Audit log" (ScrollText), `team` "Team" (Users). Value comes from `useHash()`; an unknown / empty hash = "integrations". `onChange={setHash}` (so integrations writes `#integrations`). Deep links: `/employee/admin#demo`, `#audit`, `#team`.
- Panel wrapper `div[role=tabpanel][aria-label={tab label}]`; only the active tab is mounted (each tab's local state and fetches reset when switching).

## Shared helpers
- `useIntegrationSave(onSaved)` -> `{ busy, isBusy, save(input, successToast, key?), run }`; `save` calls `employeeApi.updateIntegrations(input)`, toasts success title, default error toast "That didn't work", calls `onSaved(next)`; resolves undefined on failure.
- `useConfirmedAction()` -> `(fn, success)`: success toast `{ title: success, tone: "success" }`; failure toast `{ title: "That didn't work", description: message, tone: "error" }` and rethrows (keeps ConfirmDialog open).
- `TestResultNote({ result, okTitle, failTitle, onDismiss, className })`: `Callout` success / danger, shows `result.detail` and "HTTP {status_code} · {latency} ms"; optional IconButton "Dismiss test result" (X).
- `MonoValue({ value, actions, className })`, `FieldRow({ children, action, className })` (button offset `sm:mt-[1.625rem]` to align with the input under a Field label).

## Tab: Integrations
Data: `useApi(() => employeeApi.integrations(), { topics: ["admin"] })`. `onSaved(next)` = `setData(next)` + `refreshMeta()` + `refresh()`. `onTested()` = `refreshMeta()` + `refresh()`. Loading: `IntegrationsSkeleton` (`aria-busy`, `aria-label="Loading integrations"`). Error: ErrorState (**EA-02** retry).

### DriverCard "Who is driving the bots"
Subtitle "Choose how workflows are orchestrated. The setting applies to every new step, for every client." Header action: "Running on {status.effective_label}" + `DriverBadge driver={status.effective_driver}`.
- **EA-03** Four choice buttons in `div[role=group][aria-label="Bot driver"]` (`aria-pressed`, grid `sm:2 xl:4`): "Auto" ("Prefer Grok Bot routines, then the Grok API, then simulation.", Wand2), "Grok Bot routines" ("Native Grok Bot routines, triggered by webhook.", Webhook), "Grok API" ("In-app Grok API function calling.", Sparkles), "Simulation" ("Deterministic and offline. No model is called.", Cpu). Clicking the selected one does nothing. Otherwise `updateIntegrations({ driver })` with key = option id; success toast "Driver set to {Auto|Grok Bot routines|Grok API|Simulation}". All four disabled while any save runs (saving one shows a Spinner, others `opacity-60 cursor-not-allowed`). Selected: `border-accent bg-accent-soft` + inset ring, Check icon, sr-only "Selected".
- Below: if `status.driver !== "auto"` and differs from `effective_driver` -> `Callout tone="warning"` title "{choice label} is selected, but it is not available yet", body "Work is running on {effective_label} so nothing stalls. Finish the setup in the cards below, then send a test." Else if driver is auto -> "Auto picks the best driver that is connected right now. It currently resolves to {effective_label}."

### GrokApiCard "Grok API"
Subtitle "Used for in-app orchestration, the daily briefing and Ask Grok." Header badge: emerald "Configured" (CircleCheck) when `xai.configured`, else slate "Not configured" (CircleDashed). Form `autoComplete="off"`.
- **EA-04** Input "Model" (mono; value follows `xai.model` until edited; placeholder = saved model; error "Enter a model name" when emptied).
- Read-only "Base URL" in `MonoValue` (`xai.base_url`).
- **EA-05** Input "API key" (`type="password"`, placeholder "xai-...", `autoComplete="new-password"`). Hint: configured -> "A key is saved and never shown again. Enter a new one to replace it."; not configured -> "Stored on the server only. Without a key the bots run on the deterministic simulation."
- **EA-06** Button "Save" (submit, icon Save; disabled unless the model changed or a key was typed, and no model error, and not busy). Sends ONLY changed fields: `{ xai_api_key? , xai_model? }` (an untouched key field must never overwrite the saved key). Success toast: "Grok API key and model saved" / "Grok API key saved" / "Grok model updated". On success clears the key field, the model draft and the test note.
- **EA-07** Button "Test Grok API" (secondary, FlaskConical; `loading` key "test"; disabled while busy). `employeeApi.testGrok()`; transport failure toast title "The test could not run"; result toast: ok -> `{ title: "Grok API responded", tone: "success" }`, not ok -> `{ title: "Grok API test failed", description: result.detail, tone: "error" }`; shows `TestResultNote` (okTitle "Grok API is reachable", failTitle "Grok API test failed") with **EA-08** dismiss IconButton; then `onTested()`.
- **EA-09** Button "Remove key" (ghost, Trash2, rose text; only when configured) -> ConfirmDialog tone danger, title "Remove the Grok API key?", description "In-app Grok orchestration and Ask Grok fall back to the deterministic simulation until a new key is saved. Grok Bot routines are not affected.", confirm "Remove key"; `updateIntegrations({ xai_api_key: "" })`; toast "Grok API key removed"; clears the test note; `onSaved(next)`.
- Status lines: `xai.last_error` -> rose note (`role="note"`) "Last error: {text}"; `xai.last_ok_at` -> "Last successful call {timeAgo}" (title dateTime); else if configured "No successful call recorded yet. Run a test to confirm the key works."

### RoutinesCard "Grok Bot routines"
Subtitle "Arbor Ledger POSTs to a routine's webhook when a workflow starts or a human decides. The bot then works the brief with the tools below." Header badge "{connected} of {n} connected" (violet when > 0 else slate). No routines: EmptyState Webhook "No routines defined" / "The backend did not report any webhook routines."
Per routine (`section[aria-label="{label} routine"]`, key `routine.key`; expected two: Bill to Pay, Month-end Close): heading with Webhook icon, label, mono `routine.key` (hidden on phones); badge violet (Link2, title "Host of the saved routine webhook URL") showing `webhook_host ?? "Connected"` when `webhook_url_set`, else slate dot "Not connected"; badge "Key set" (emerald) / "No key" (slate) with KeyRound. Delivery line: `last_status` set -> "Last delivery" + Badge "HTTP {status}" (emerald for 2xx, rose otherwise) + timeAgo; no status but `last_at` -> "Last attempt" + rose Badge "No response" + time; neither -> "No webhook has been delivered to this routine yet."
- **EA-10** Input "POST to (routine webhook URL)" (`type="url"`, mono; placeholder "https://..." or "Saved ({host|hidden}). Paste a new URL to replace it"; error `Paste the full https:// address shown as "POST to" on the routine.` when not http/https).
- **EA-11** Input "Key" (`type="password"`, placeholder "Routine key" or "Saved. Enter to replace", `autoComplete="new-password"`).
- **EA-12** Button "Save" (submit, sm; disabled unless a URL or key was typed, URL valid, not busy). `updateIntegrations({ routines: [{ key, webhook_url?, webhook_key? }] })` with only typed fields (empty string would mean clear). Toast "{label} routine saved". Clears both inputs and the test note on success.
- **EA-13** Button "Send test webhook" (secondary, sm, Send). `employeeApi.testWebhook(routine.key)`; transport failure title "The test webhook could not be sent"; result toast ok -> "{label}: Grok Bot accepted the test webhook" (success); not ok -> "{label}: test webhook failed" + detail (error). `TestResultNote` okTitle "Grok Bot accepted the test webhook", failTitle "The test webhook failed", dismissible (**EA-14**). Then `onTested()`.
- **EA-15** Button "Disconnect" (ghost, sm, Unplug, rose; only when URL set or key set) -> ConfirmDialog danger, title "Disconnect the {label} routine?", description "The saved webhook URL and key are removed. New work for this routine is picked up by the Grok API or the simulated runner instead.", confirm "Disconnect"; `updateIntegrations({ routines: [{ key, webhook_url: "", webhook_key: "" }] })`; toast "{label} routine disconnected".
- **EA-16** Input "Native timeout (seconds)" (`type="number"`, min 1, max 3600, step 1; hint "If Grok Bot does not act within this window the Grok API / simulated runner takes over so work never stalls."; error "Enter a whole number of seconds between 1 and 3,600.") + **EA-17** Button "Save" (submit, secondary; enabled only when valid and different). `updateIntegrations({ native_timeout_seconds })`; toast "Native timeout set to {n} seconds".

### ReachCard "How Grok Bot reaches Arbor Ledger"
Subtitle "Grok Bot calls back into the control plane for its brief and for every tool. Bots only propose; the backend validates and executes." Badge: emerald "Public URL set" (Globe) when `public_base_url`, else amber "Local only".
- **EA-18** Input "Public base URL" (`type="url"`, placeholder "https://your-tunnel.example.com", hint "Expose the backend with a tunnel, e.g. cloudflared tunnel --url http://localhost:8000, and paste the https URL here"; error "Enter a full URL starting with https://" when non-empty and not http(s)). Trailing slashes trimmed before compare / save.
- **EA-19** Button "Save" (submit, secondary; enabled when changed and valid). `updateIntegrations({ public_base_url })`; toast "Public base URL saved" or "Public base URL cleared" (empty value allowed = clear).
- `KeyValue columns={1}`: "Tools URL (HTTP)" (`status.tools_url`), "MCP server URL" (`status.mcp_url`), "Local runner URL" (`status.local_runner_url`), each `MonoValue` + **EA-20** icon-only `CopyButton` (three of them); "Bot token (Authorization: Bearer)" showing `bot_token_preview` or the full `bot_token` when revealed, with **EA-21** IconButton "Reveal bot token" / "Hide bot token" (Eye / EyeOff, `aria-pressed`) and **EA-22** `CopyButton value={status.bot_token}` (copies the full token even while hidden).
- "Setup guide" ordered list (static, violet numbered circles): 1 "Create the bots" - "Create the seven bots in Grok Bot from the templates in /bots (one markdown file per bot). Paste each file as that bot's instructions." 2 "Give them the tools" - "Attach the MCP server URL to each bot, or give the bot the tools URL and the bot token to send as a bearer token." 3 "Create the two webhook routines" - "One for Bill to Pay and one for Month-end Close, using the routine prompts in /bots." 4 "Connect the routines" - "Paste each routine's "POST to" URL and key into Grok Bot routines above, then save." 5 "Send a test webhook" - "Use "Send test webhook" on each routine and confirm Grok Bot accepts it."
- **EA-23** LinkButton "View bot templates in AI Workforce" (outline, sm) -> `/employee/workforce`.

## Tab: Demo controls
Data: `useApi(() => employeeApi.integrations(), { topics: ["admin", "bots"] })` (separate instance from the Integrations tab).
- **EA-24** Card "Reset demo data" (subtitle "Start the walkthrough again from a clean, known state."; body "Restores the fictional dataset and writes a fresh workbook. Workflows, approvals and learned rules created in this session are removed, in both portals."). Button "Reset demo data" (danger, RotateCcw, `loading` while reloading) -> ConfirmDialog danger, title "Reset demo data?", description "Restores the fictional dataset. All workflows, approvals and learned rules from this session are removed.", confirm "Reset demo data". onConfirm: `employeeApi.resetDemo()`; toast "Demo data restored"; sets `reloading` (status text "Demo data restored. Reloading…", `role="status"`); `setTimeout(() => window.location.reload(), 900)`.
- Card "Excel workbook" (subtitle "The workbook is the single source of truth - open it in Excel to see every sheet, including the general ledger."): label "Workbook path on the server", `MonoValue value={data.workbook_path}` + **EA-25** CopyButton (icon-only); **EA-26** LinkButton "Download the Excel workbook" (`href={workbookUrl()}`, `download`, secondary, Download icon; plain `<a>` to `{API_BASE}/api/employee/admin/workbook?token=…`). Loading `LoadingBlock rows={2}`; error ErrorState.
- Card "Emergency pause" (spans 2 cols at lg; subtitle "Stops every bot from starting new work, across all clients. Work already waiting on a person is not affected."). Header badge rose dot "Bots paused" / emerald dot "Bots running". **EA-27** Switch label "Pause all bots", description "On: queued tasks stay queued until you switch this off." / "Off: bots pick up new tasks as they arrive."; `checked={data.system_paused}`; disabled while busy (Spinner beside). On -> `employeeApi.pauseAll()`, success toast "Emergency pause is on. No bot starts new work."; off -> `employeeApi.resumeAll()`, toast "Bots resumed". onSuccess: `setData({...data, system_paused})`, `refreshMeta()`, `refresh()`. No confirmation here (unlike the workforce page).

## Tab: Audit log
Data: `audit = useApi(() => employeeApi.audit({ limit: 300, kind: kind || undefined, client_id: clientId || undefined }), { deps: [kind, clientId], topics: ["activity"] })`; `clients = useApi(() => employeeApi.clients(), { topics: [], pollMs: 0 })`. Text filter is client-side with `useDebounced(query, 150)`.
- **EA-28** Select "Kind": "All kinds" + Handoff, Tool call, Guardrail, Approval, Decision, Webhook, Message, Learning, Payment, Upload, Status, System (values = EventKind ids). Server-side filter (refetch).
- **EA-29** Select "Client": "All clients" + each client name (value id); disabled while the client list is loading. Server-side filter.
- **EA-30** Input "Filter" (`type="search"`, placeholder "Title, detail, actor or tool", `aria-label="Filter audit events by text"`): substring over title, detail, actor, actor_label, tool, workflow_id.
- **EA-31** Button "Clear" (ghost, FilterX; disabled when nothing set) -> resets all three.
- **EA-32** Button "Export CSV" (secondary, Download; disabled when no rows) -> `downloadCsv("arbor-ledger-audit-log-{meta.today}", …)` with header row `Time, Actor, Actor type, Kind, Title, Detail, Tool, Guardrail class, Client, Client ID, Workflow, Handed to, Evidence, Client visible, Event ID` and one line per currently filtered row (`ts`, `actor_label || actor`, `actor_type`, `kind`, `title`, `detail`, `tool`, `verdict`, `client_name`, `client_id`, `workflow_id`, `to_bot`, `evidence_refs.join(" ")`, "yes"/"no", `id`). Exports all filtered rows, not only the visible page. Toast `{ title: "Exported {n} audit event(s)", tone: "success" }`.
- **EA-33** inline button "Try again" in the rose note "The client list could not be loaded, so the client filter is unavailable." -> `clients.refresh()`.
- Table card header: "Audit trail" / "Every bot tool call, handoff, guardrail verdict and human decision, newest first." Status (`role="status"`): Spinner while refreshing; "{rows} [of {total}] event(s)[ (latest 300)]" (the "of" part when the text filter hides rows; "(latest 300)" when the fetch hit the limit).
- States: LoadingBlock rows 8; ErrorState (retry); empty: EmptyState ScrollText, filtered -> "No events match these filters" / "Try a different kind or client, or clear the text filter." + **EA-34** Button "Clear filters" (secondary, sm, FilterX); unfiltered -> "No audit events yet" / "Events appear here as soon as a bot calls a tool, hands off work, or a person makes a decision."
- `AuditTable` (keyed by `{kind}|{clientId}|{needle}` so paging resets when filters change), `Table className="min-w-[68rem]"`, rows sorted `ts` desc (memoised), key `event.id`. Columns: Time (`dateTime`, title raw ts), Actor (`ActorChip actor actorType label={actor_label || undefined}`), Kind (Badge tones: handoff violet, tool_call blue, guardrail amber, approval teal, decision emerald, webhook violet, message blue, learning violet, payment emerald, upload slate, status slate, system slate; unknown = titleCase slate), Title (truncate + title), Detail (truncate + title, "—"), Tool (code chip, "—"), Guardrail (`GuardrailBadge klass={verdict} compact`, "—"), Client (**EA-35** Link -> `/employee/clients/{id}` showing `client_name ?? client_id`; "Firm" when no client), Workflow (**EA-36** Link mono -> `/employee/workflows/{id}`; "—").
- **EA-37** Button "Show {min(100, remaining)} more" (secondary, sm) and **EA-38** Button "Show all" (ghost, sm), with "Showing {shown} of {rows}". Page size 100.

## Tab: Team
Data: `users = useApi(() => employeeApi.users(), { topics: ["admin"], pollMs: 30000 })`; `clients = useApi(() => employeeApi.clients(), { topics: [], pollMs: 0 })` (client id -> name map).
- Layout `xl:grid-cols-[minmax(0,1fr)_22rem]`.
- Card "People" (`CardHeader inset`, icon Users, subtitle "Everyone with a sign-in: firm staff and the client owners they serve."; action "{staff} staff · {n} client user(s)"). Sort: employees first, then by name. States: LoadingBlock rows 6; ErrorState (**EA-39** retry `users.refresh()`); empty EmptyState Users "No users yet" / "People appear here once they are added to the firm."
- Table columns Name (avatar circle: teal-100 / teal-800 for employees, blue-100 / blue-800 for clients, `user.initials || initials(name)`; name; `Badge tone="teal"` "You" when `user.id === me.id`; mono user id), Role (Badge teal "Employee" / blue "Client"), Title, Email (**EA-40** `mailto:` link with Mail icon), Works for (**EA-41** Link -> `/employee/clients/{client_id}` showing mono id + client name; "Firm" when none).
- Card "Who does what" (subtitle "Bots do the work. People hold the signature and judgment points."), static list: "Controllers" - "Own a set of clients, sign off on closes and make the policy calls the bots are not allowed to make."; "Client leads" - "Own the client relationships: onboarding, expectations and the conversations that need a person."; "Accounting engineers" - "Build, test and monitor the bots, their tools and the rules they learn."; "Security owner" - "Runs the security program: access, guardrail policy and the audit trail."

## Fragile points (admin)
- Tab = URL hash through `useHash` (custom `arbor:hash` event). `setHash("")` would restore the bare path.
- "Send only what changed" logic for secrets (API key, routine key / URL): empty string means clear on the server.
- Draft pattern `string | null` (null follows saved value) in model, timeout, public URL inputs; do not convert to plain controlled state.
- `window.location.reload()` 900 ms after reset.
- `workbookUrl()` and `fileUrl()` embed the session token at render time.
- AuditTable `key` resets pagination; Table `min-w-[68rem]` relies on the kit's horizontal scroll wrapper.
- CSV export depends on `meta.today` for the filename.

---

# 5. Shell, layouts, error boundaries (prefix SH, NF)

## Files
| File | Lines | Role |
|---|---|---|
| `app/layout.tsx` | 22 | root layout (Server Component, the only one) |
| `app/employee/layout.tsx` | 13 | `<PortalProvider portal="employee"><EmployeeShell>` |
| `app/client/layout.tsx` | 13 | `<PortalProvider portal="client"><ClientShell>` |
| `app/employee/error.tsx`, `app/client/error.tsx` | 7 each | route error boundaries -> `RouteError` |
| `app/not-found.tsx` | 75 | 404 page |
| `components/shell/EmployeeShell.tsx` | 150 | employee frame |
| `components/shell/ClientShell.tsx` | 146 | client frame |
| `components/shell/parts.tsx` | 601 | Sidebar, SidebarNav, Avatar, UserMenu, TopBar, MenuButton, DateChip, AiModeChip, AskGrokButton, NotificationsBell, ShellContent, `useDismiss`, `isActivePath` |
| `components/shell/GlobalSearch.tsx` | 299 | employee search combobox |
| `components/shell/GrokAssistant.tsx` | 426 | Ask Grok panel |
| `components/shell/Logo.tsx` | 97 | `ArborMark`, `Wordmark`, `Logo` |
| `components/shell/RouteError.tsx` | 45 | page-crash fallback |
| `components/shell/index.ts` | 6 | barrel: ClientShell, EmployeeShell, GrokAssistant, GlobalSearch, ArborMark, Logo, Wordmark, type LogoTone |
| `components/providers/portal.tsx` | 704 | PortalProvider, ToastProvider, hooks, boot screens |

## Root layout (`app/layout.tsx`)
- `metadata.title` "Arbor Ledger - AI-native accounting firm"; description "Arbor Ledger is an AI-native accounting firm for small businesses: seven Grok bots do the bookkeeping, bill pay, receivables and month-end close, and people sign off at every judgment point."
- `viewport`: device-width, initialScale 1, `themeColor: "#f6f8fb"`.
- `<html lang="en" className="h-full"><body className="min-h-full antialiased">`. Imports `./globals.css`. No fonts loaded here, no providers.

## Error boundary pages
- `app/{employee,client}/error.tsx`: props `{ error: unknown; retry: () => void }` (note: the prop is named `retry`, not `reset`) -> `<RouteError portal error retry />`. They sit below the portal layout, so sidebar, top bar and Ask Grok stay usable.
- `RouteError`: logs `console.error("A page failed to render", error)` in an effect. `PageHeader` title "This page hit a problem", subtitle "Nothing was lost: your data is safe on the server. Try the page again, or carry on from another page."
  - **NF-01** LinkButton (secondary, icon House): client "Back to Home" -> `/client`; employee "Back to Command Center" -> `/employee`.
  - **NF-02** Button "Try again" (icon RefreshCw) -> `retry()`.
  - Card with `<ErrorState error title="The page could not be displayed" onRetry={retry} className="border-0 bg-transparent" />` (**NF-03** its own "Try again").

## 404 (`app/not-found.tsx`, Client Component, no provider)
Full page `bg-[#f6f8fb]`, max-w-3xl. Compass icon, eyebrow "Error 404", h1 "We could not find that page", text "The address may be mistyped, or the page may have moved. Pick a portal below, or start again from the landing page."
- **NF-04** Logo link (`aria-label="Arbor Ledger home"`) -> `/` (`<Logo size={32} />`).
- **NF-05** Link card "Client portal" - "Home, To-do, Finances, Documents and Connect" -> `/client` (blue border / text).
- **NF-06** Link card "Employee portal" - "Command Center, Clients, Workflows, AI Workforce, Knowledge, Messages and Firm admin" -> `/employee` (teal).
- **NF-07** Link "Back to the landing page" (dark slate button) -> `/`.

## PortalProvider (`components/providers/portal.tsx`)

### Exports
- `type ToastTone = "success" | "error" | "info" | "warning"`
- `interface ToastInput { title: string; description?: string; tone?: ToastTone; durationMs?: number; subtle?: boolean }`
- `ToastProvider({ children })`
- `useToast(): { toast: (t: ToastInput) => void }` (no-op default outside a provider)
- `useLive(handler: (e: LiveEvent) => void, topics?: string[]): void` (no-op outside a provider)
- `useAssistant(): { isOpen: boolean; open: (prefill?: string) => void; close: () => void; prefill: string | null }` (inert default outside a provider)
- `usePortal(): { portal, session, user, client: Client | null, meta, refreshMeta(): void, refreshSession(): Promise<void>, switchUser(userId?): Promise<void> }` (throws "usePortal() must be used inside <PortalProvider> (the /client and /employee layouts provide it)." outside)
- `PortalProvider({ portal, children })`

### Behaviour that pages rely on
- Wrapper `div.{portal-client|portal-employee}.min-h-dvh[data-portal]`; ALSO adds the same class to `document.body` in an effect (removed on unmount) so portalled modals / drawers / toasts inherit the accent CSS variables. A redesign must keep the accent variables reachable from `<body>`.
- Boot sequence: `loadSession(portal)` (`ensureSession` -> `publicApi.me(portal)`; ignores non-network errors from `me`; merges fresh `user` / `client` into the stored session and re-stores when changed) then `publicApi.meta()`. Children render only when ready, so `usePortal()` values are never null inside pages.
- **Boot screen** (`role="status" aria-live="polite"`, `bg-canvas`): accent square with a lucide `Leaf` icon (NOT the ArborMark), "Arbor Ledger", Spinner + "Opening the client portal…" / "Opening the employee portal…".
- **Boot error** (`role="alert"`, `ui-card`, `animate-slide-up`): label "Arbor Ledger · {client portal|employee portal}"; heading "We can't reach the Arbor Ledger API" (ApiError status 0 or non-Error) or "The portal couldn't start"; body "Everything in this portal is loaded live from the Arbor Ledger control plane, and it isn't answering right now. Nothing is lost - start the backend and this page will pick up where it left off." or "The control plane answered, but signing in to the demo failed. The details below usually point to the cause." plus the error message in a rose box (second case only). "API address" row with `API_BASE` + **SH-40** CopyButton. "Start the backend" row (dark) with `cd backend && uv run uvicorn app.main:app --port 8000` + **SH-41** CopyButton. **SH-42** Button "Retry" (primary, RefreshCw, `loading={retrying}`) -> re-run boot. **SH-43** LinkButton "Back to start" (ghost) -> `/`. Text "Retrying automatically every few seconds." An interval re-attempts boot every 5000 ms while the error page is up (skipped while the tab is hidden).
- `refreshMeta()`: refetches meta, replaces only when JSON differs; failures ignored.
- Session watching: every 3000 ms, on window `focus` and on `storage` events, compares the stored token with the current one; on change adopts the stored session and emits a synthetic live event `{ type: "session.changed", topics: ALL_TOPICS }` so every `useApi` with topics refetches. `ALL_TOPICS = workflows, approvals, documents, finance, bots, messages, knowledge, activity, admin, meetings, billing, connections`.
- `switchUser(userId?)`: `demoLogin(portal, userId)`, replaces session, announces the change. `refreshSession()`: re-runs `loadSession`.
- Live events: ONE `EventSource` per portal (re-subscribed when the token changes), fanned out through an in-memory bus. On each event: emit to bus; if topics include `admin` or `bots` -> debounced (300 ms) `refreshMeta()`; if the event has a non-empty `title` and topics include `approvals` or `workflows` -> a subtle live toast.
- Live toast throttling: `{ title, tone: "info", subtle: true, durationMs: 4000 }`; identical title within 10 s is dropped; minimum gap 2500 ms between live toasts; inside the quiet window only the newest pending title is kept and shown when the window ends.
- Assistant state: `open(prefill?)` ignores non-string arguments (safe as an `onClick`), blank strings become `null`; `close()` clears the prefill.

### Toasts
- Stack container: `aria-label="Notifications"`, fixed bottom (full width with 0.75rem inset on phones; bottom-right `sm:w-[22.5rem]`), `z-[100]`, `pointer-events-none` (cards re-enable). Max 4 on screen (oldest dropped). A toast identical in title + description + tone replaces the existing one instead of stacking.
- Durations: default 4500 ms; errors 6500 ms; overridable with `durationMs`. Timer pauses on mouse enter / focus and resumes with the remaining time (minimum 600 ms). Progress bar animation `ui-toast-life` (keyframes in globals.css) with `animationPlayState` paused / running. Subtle toasts have no icon / bar, only a pulsing accent dot.
- `role="alert"` for errors, `role="status"` otherwise. Icons: success CheckCircle2 emerald-600, error XCircle rose-600, info Info accent, warning AlertTriangle amber-600. Entry animation `animate-slide-up`.
- **SH-44** per-toast button `aria-label="Dismiss notification"` (X).

## Shared shell parts (`parts.tsx`)
- `useDismiss(ref, active, onDismiss)`: while active, document `mousedown` / `touchstart` outside the ref or `keydown` Escape calls `onDismiss`.
- `isActivePath(pathname, href, exact = false)`: exact = `pathname === href || href + "/"`; otherwise also any nested path.
- `Sidebar({ theme: "light" | "dark", open, onClose, label, children })`: `<aside aria-label={label}>` 16rem wide; static at `lg`, otherwise a fixed slide-over (`-translate-x-full` + `invisible` when closed, 200 ms transition) with a backdrop (`bg-slate-900/40 backdrop-blur-[1px]`, `lg:hidden`). Dark: `bg-slate-900 text-slate-100`; light: white with right border. No focus trap, no body scroll lock, no Esc handler for the slide-over.
  - **SH-01** backdrop click -> close. **SH-02** button `aria-label="Close menu"` (X, `lg:hidden`) -> close.
- `SidebarNav({ items: NavItem[], theme, onNavigate })`: `<nav aria-label="Main">`, scrolls on its own. `NavItem { href, label, icon: LucideIcon, exact?, count?, countLabel? }`. Active link: `aria-current="page"`, 3px left bar (teal-400 dark / blue-600 light), `bg-white/10 text-white` (dark) or `bg-blue-50 text-blue-700` (light). Count pill only when `count > 0` (teal-500 / blue-600, with sr-only " {countLabel ?? "pending"}").
- `Avatar({ initials, className })` (aria-hidden circle).
- `UserMenu({ portal, user, theme })`:
  - **SH-10** trigger button (`aria-haspopup="menu"`, `aria-expanded`): avatar (`user.initials`, teal-600 dark / blue-600 light), name, title, ChevronsUpDown. Toggles the menu, which opens ABOVE the trigger (`bottom-full`). Closes on outside press / Esc (`useDismiss`). No arrow-key roving.
  - Menu (`role="menu" aria-label="Account"`) header: user name + email.
  - **SH-11** menuitem Link "Open {employee|client} portal" + "new tab" -> `/{other}` with `target="_blank" rel="noopener"`.
  - **SH-12** menuitem Link "Back to start" -> `/`.
  - **SH-13** menuitem button "Sign out" -> `clearSession(portal)` (only this portal) then `router.push("/")`.
- `TopBar({ children })`: `<header>` h-14, white, bottom border, `z-20`.
- **SH-03** `MenuButton({ onClick, expanded })`: `aria-label="Open menu"`, `aria-expanded`, `lg:hidden` -> opens the sidebar.
- `DateChip({ today, className })`: title "Demo date - all data is fictional and pinned to this day", CalendarDays + `dateFull(today)`.
- `AiModeChip({ ai, href?, className? })`: live (`driver` native or api) = violet-50 / violet-700; otherwise slate. Sparkles icon + `ai.label` (truncate, max 15rem). Title: "AI mode: {label} (model {model})" or "AI mode: {label} - deterministic offline simulation, no Grok calls"; with `href` it is a Link and the title gets ". Open integrations.".
- **SH-30** `AskGrokButton({ onClick, active })`: `aria-label="Ask Grok"`, `aria-pressed={active}`, violet-600 (`bg-violet-700` when active), Sparkles, label "Ask Grok" hidden below `sm`. In both shells it toggles: `assistant.isOpen ? close() : open()`.
- `ShellContent({ children })`: `<main>` is the scroll container (`min-h-0 flex-1 overflow-y-auto overflow-x-hidden`); on every `pathname` change `scrollTo({ top: 0 })` (hash changes do not trigger it). Inner wrapper `mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8`. The window itself never scrolls (shell root is `h-dvh overflow-hidden`).

### NotificationsBell
Props: `{ title, items: ActivityEvent[] | undefined, loading, error, onRetry, storageKey, limit, hrefFor(event), footer: { href, label }, showClient = false, emptyText }`.
- **SH-20** bell button: `aria-label={title}` or "{title} (new activity)" when unread; `aria-haspopup="dialog"`, `aria-expanded`. Rose dot (`bg-rose-500 ring-2 ring-white`) when the newest item is newer than the stored "seen" timestamp and the dropdown is closed.
- Seen logic (fragile): `seen` initialised from `localStorage[storageKey]` (lazy `useState`; keys `arbor.notifications.employee.{user.id}` / `arbor.notifications.client.{user.id}`; storage errors swallowed). Opening stores the previous `seen` in `marker` (items newer than the marker get a "New" pill), then marks the newest as seen and writes it to storage. Closing also marks seen.
- Dropdown (`role="dialog" aria-label={title}`): fixed full-width under the top bar on phones (`inset-x-2 top-[3.75rem]`), absolute right-aligned 23rem at `sm`; `max-h-[min(32rem,calc(100dvh-5rem))]`; header title + "Latest {n}"; list sorted `ts` desc, sliced to `limit`. Closes on outside press / Esc. No focus trap.
- States: `items === undefined && loading` -> Spinner + "Loading activity"; `items === undefined && error` -> ErrorState with retry (**SH-21**); empty -> Bell icon, "Nothing new yet", `emptyText`.
- **SH-22** item Link -> `hrefFor(event)`, closes the dropdown. Shows a coloured dot (bot actor = `BOTS[actor].color`; client `#2563eb`; employee `#0f766e`; else `#94a3b8`), title (2-line clamp), optional "New" pill (rose), detail (2-line clamp), meta line "{actor_label}[ to {BOTS[to_bot].name}][ · {client_name}] · {timeAgo}". Key `event.id`. NOTE: `BOTS[event.to_bot].name` throws if `to_bot` is not a known bot id.
- **SH-23** footer Link with ArrowRight -> `footer.href`, closes the dropdown.

## EmployeeShell
Root: `div[data-portal="employee"].portal-employee.flex.h-dvh.w-full.overflow-hidden.bg-[#f6f8fb]`.
Data:
- `approvals = useApi(() => employeeApi.approvals("pending"), { topics: ["approvals"] })` -> sidebar count = approvals with `status === "pending" && audience === "employee"`.
- `handoffs = useApi(() => employeeApi.handoffs(12), { topics: ["activity", "workflows", "bots", "approvals"] })` -> bell.
Sidebar (dark, label "Employee portal navigation"):
- **SH-04** Logo link (`<Logo tone="employee" dark />`) -> `/employee`, closes the mobile menu.
- Info card: "Employee portal" (teal-300 label), `meta.firm_name`, "Current period {meta.period_label}".
- **SH-05** nav links (each closes the mobile menu): "Command Center" `/employee` (exact, LayoutDashboard), "Clients" `/employee/clients` (Users), "Workflows" `/employee/workflows` (Workflow; count pill = pending employee decisions, sr label "pending decisions"), "AI Workforce" `/employee/workforce` (Bot), "Knowledge & Learning" `/employee/knowledge` (BookOpen), "Messages" `/employee/messages` (MessagesSquare), "Firm admin" `/employee/admin` (Settings).
- Footer: demo date row (title "Demo date - all data is fictional and pinned to this day", `dateFull(meta.today)`), `UserMenu portal="employee" theme="dark"` (SH-10..13: "Open client portal").
Top bar order: MenuButton (SH-03), `GlobalSearch className="max-w-xl"`, spacer (`hidden sm:block`), **SH-06** `AiModeChip ai={meta.ai} href="/employee/admin"` (`hidden md:flex`), **SH-07** "Bots paused" Link (only when `meta.system_paused`) -> `/employee/workforce`, title "Emergency pause is on - no bot starts new work. Open AI Workforce to resume.", rose pill with CirclePause (text hidden below `sm`, sr-only fallback), NotificationsBell (title "Bot handoffs", limit 12, `showClient`, `hrefFor` = `/employee/workflows/{workflow_id}` or `/employee/workforce` when the event has no workflow, footer "Open the live handoff feed" -> `/employee/workforce`, empty text "Handoffs between bots appear here as workflows run."), AskGrokButton (SH-30).
Then `ShellContent`, then `<GrokAssistant portal="employee" />` as a flex sibling (so the docked panel shrinks the content column at `xl`).

## ClientShell (for completeness; shared parts identical)
Root `div[data-portal="client"].portal-client…`. Data: `todos = useApi(() => clientApi.todos(), { topics: ["approvals"] })` (count = `pending.length`); `activity = useApi(() => clientApi.activity())` (no topics = refetch on any live event).
Sidebar (light, label "Client portal navigation"): **SH-08** Logo link (`tone="client"`) -> `/client`; info card "Client portal" / `client?.name ?? user.name` / "Books for {period_label}"; nav: "Home" `/client` (exact, House), "To-do" `/client/todo` (ListChecks, count "pending to-dos"), "Finances" `/client/finances` (ChartLine), "Documents" `/client/documents` (FileText), "Connect" `/client/connect` (Plug). "Your controller" card (only when `client`): avatar initials of `controller_name` (teal-50 / teal-700), name, title, **SH-09** Link "Message" (MessageCircle) -> `/client/connect`. `UserMenu portal="client" theme="light"` ("Open employee portal").
Top bar: MenuButton, **SH-14** compact Logo link (`aria-label="Arbor Ledger home"`, `lg:hidden`, size 26) -> `/client`, `DateChip` (`hidden md:flex`), spacer, `AiModeChip` without href (`hidden sm:flex`), NotificationsBell (title "Recent activity", limit 8, no client names, `hrefFor`: kind approval -> `/client/todo`; message -> `/client/connect`; upload or any `workflow_id` -> `/client/documents`; else `/client`; footer "See everything on Home" -> `/client`; empty "When the firm works on your books, updates show up here."), AskGrokButton. Then ShellContent and `<GrokAssistant portal="client" />`.

## GlobalSearch (employee top bar)
- Data: `employeeApi.search(debounced)` called directly in an effect (not `useApi`) when the trimmed term (debounced 220 ms) has at least 2 characters; cancelled flag per effect; `attempt` counter for retry. Results are "settled" only when `outcome.query === term && outcome.attempt === attempt`, otherwise the loading state shows.
- **SH-24** input `#employee-global-search` (`role="combobox"`, `aria-expanded`, `aria-controls="employee-global-search-results"`, `aria-autocomplete="list"`, sr-only label "Search clients, workflows, documents, bills, vendors and rules", placeholder "Search clients, workflows, bills…"). Focus opens the panel; typing resets the highlight to 0 and opens.
- **SH-25** global shortcuts (document keydown): Cmd/Ctrl+K anywhere, or "/" when not typing in an input / textarea / select / contenteditable and without modifier keys -> preventDefault, focus + select the input, open the panel.
- Keys inside the input: ArrowDown (opens, moves +1, wraps), ArrowUp (moves -1, wraps), Enter (opens the highlighted result), Escape (preventDefault + stopPropagation, closes, blurs). The highlighted option is scrolled into view (`[data-index]`, `block: "nearest"`).
- **SH-26** button `aria-label="Clear search"` (X, only when there is text) -> clears and refocuses. When empty a `<kbd>/</kbd>` hint shows at `md`. A small Spinner shows while loading.
- Panel (`role="listbox" aria-label="Search results"`; fixed under the top bar on phones, absolute at `sm`, `sm:min-w-[22rem]`, `max-h-[min(28rem,calc(100dvh-5rem))]`), closes on outside press / Esc (`useDismiss`):
  - under 2 chars: "Search the whole firm" / "Type at least 2 characters to find clients, workflows, documents, bills, vendors and rules."
  - loading: Spinner + `Searching for "{term}"`
  - error: "Search is unavailable" + message + **SH-27** button "Try again" (RotateCcw) -> bump `attempt`
  - empty: "No results" / `Nothing matches "{term}". Try a client name, vendor, invoice number or workflow id.`
  - results grouped in fixed order with headings and tints: client "Clients" (Building2, teal-50/teal-700), workflow "Workflows" (Workflow, violet), document "Documents" (FileText, cyan), bill "Bills" (Receipt, amber), vendor "Vendors" (Store, slate), rule "Rules" (BookOpen, fuchsia).
  - **SH-28** result option button (`role="option"`, `aria-selected`, `data-index`, key `{type}-{id}`): title + subtitle; hover sets the highlight; selected row `bg-teal-50` + CornerDownLeft icon. Click / Enter -> close, clear the query, blur, `router.push(result.link)` (link supplied by the API).
  - footer: "{n} result(s)" and "Up/Down to move · Enter to open · Esc to close".

## GrokAssistant (Ask Grok panel)
- Renders nothing while closed (`if (!isOpen) return null`), but the component stays mounted in the shell, so `messages`, `input`, `error` survive close / reopen and navigation within the portal. Cleared only by "New chat" or leaving the portal.
- Layout: `<aside role="complementary" aria-label="Grok assistant">`. Below `xl`: fixed right slide-over, full width on phones, `sm:w-[26rem]`, `z-40`, with a backdrop (`bg-slate-900/30`, `xl:hidden`, **SH-31** click closes). At `xl`: static docked column `xl:w-[25rem]` beside the content. Entry animation from an inline `<style>` keyframes `arbor-grok-in` (180 ms). **SH-32** Escape pressed inside the panel closes it (stopPropagation). No focus trap.
- Persona: client subtitle "Client Relations · answers from your books", heading "Ask anything about your business", blurb "Grok reads your live books, bills and to-dos and answers in plain English.", placeholder "Ask about cash, bills, margin, to-dos…", starters "How much cash do we have?", "Why is margin down this month?", "What do I need to do?", "Which bills are due?". Employee subtitle "Chief of Staff · your firm at a glance", heading "What do you want to know?", blurb "Grok reads every client's books, the workflow queue and the bot activity log.", placeholder "Ask about clients, workflows, decisions, bots…", starters "What needs me right now?", "Give me the portfolio overview", "Which workflows are blocked?", "What are the bots working on?". On `/employee/clients/[id]` the starters become "Summarize this client", "Why is margin down this month?", "What's open on the close?", "Draft a status update for this client".
- Data: client `clientApi.chat(turns, pathname)`; employee `employeeApi.chat(turns, pathname, clientIdFromPath(pathname))` where the client id is the decoded `[id]` segment of `/employee/clients/[id]`. `turns` = the full history `{ role, content }`.
- Header: violet gradient avatar, "Grok", persona subtitle.
  - **SH-33** button "New chat" (SquarePen, title "Start a new conversation"; disabled when there are no messages, no error, nothing pending and an empty input) -> bumps `generation` (in-flight replies are dropped), clears messages / input / error / pending, focuses the input.
  - **SH-34** button `aria-label="Close Grok"` (X) -> `close()`.
- Empty state: large avatar, heading, blurb, "Try asking" and **SH-35** one button per starter (sends it immediately).
- Conversation (`aria-live="polite"`, background `#f6f8fb`): user bubbles right (`bg-blue-600` client / `bg-teal-700` employee, `whitespace-pre-wrap`); assistant bubbles left with avatar, rendered via `<Markdown text className="break-words text-sm" />`; under each reply: one chip per `reply.tool_calls[]` "Looked up: {summary}" (title = tool name, Search icon) and a mode label "Grok API" (violet-600, when `reply.mode === "grok_api"`) or "Simulated (offline)" (slate-400).
  - **SH-36** suggestion chips (`reply.suggestions`), shown only under the LAST assistant message and only when not pending and no error -> send that text.
  - Pending: bubble with three bouncing violet dots (`role="status" aria-label="Grok is thinking"`).
  - Error (`role="alert"`): "Grok could not answer that" + message (fallback "Grok could not answer just now.") + **SH-37** button "Try again" (RotateCcw) -> resend the same history.
- Composer (form):
  - **SH-38** textarea `#grok-input-{portal}` (sr-only label "Message Grok", rows 1, auto-grows to max 168px through an effect that sets `style.height`). Enter sends (not during IME composition), Shift+Enter newline. Never disabled; sending is blocked while pending.
  - **SH-39** submit button `aria-label="Send message"` (violet-600, ArrowUp; a small spinner while pending); disabled when the input is blank or pending.
  - Footnote: client "Grok answers from your books. For tax or legal questions it connects you with {controller first name | your controller}."; employee "Grok reads across every client. It can draft; it never approves or sends for you."; plus "Enter sends, Shift+Enter adds a line." at `sm`.
- Fragile: prefill handling is done during render with `openKey` / `handledKey` state (sets the input once per open / per new prefill, never auto-sends); focus on open via `requestAnimationFrame` with the caret at the end; `endRef.scrollIntoView` on message count / pending / error changes (smooth after the first message); `generation` ref guards stale replies; message ids from a ref counter.

## Logo (`Logo.tsx`)
- `type LogoTone = "brand" | "client" | "employee"`; gradients brand `#10b981 -> #0f766e`, client `#3b82f6 -> #1d4ed8`, employee `#14b8a6 -> #0f766e`.
- `ArborMark({ size = 32, tone = "brand", className })`: inline SVG `role="img" aria-label="Arbor Ledger"`, gradient / clipPath ids made unique with `useId()` (several marks can be on one page).
- `Wordmark({ dark = false, className })`: "Arbor" semibold + " Ledger" lighter.
- `Logo({ tone = "brand", dark = false, size = 30, className })`: mark + wordmark.

---

# 6. `/` landing page (prefix LP)

File: `app/page.tsx` (581 lines, Client Component, default export `LandingPage`; local `PortalCard`, `ActorTag`, `SectionLabel`). Uses only `Logo` from the shell; NO kit components, NO provider (so no toasts, no `usePortal`). All styling is hand-written Tailwind.

## Data and state
- `publicApi.meta()` called in an effect keyed on `attempt`. States: `loading` (initial) -> `ready` (meta) or `offline`. While offline a `setTimeout` bumps `attempt` after 5000 ms (silent retry, state stays `offline` during the retry); `alive` flag + timer cleanup on unmount.
- `retryMeta()` sets state back to `loading` and bumps `attempt`.
- `entering: Portal | null` (one sign-in at a time), `loginError: { portal, message } | null`.
- `enter(portal, userId)`: guard on `entering`; `await demoLogin(portal, userId)` (stores the session in localStorage) then `router.push("/{portal}")`. On failure: error under that card (message or "Could not sign in. Is the backend running?") and `entering` reset. On success `entering` is never cleared (the page navigates away).
- `live` = `meta.ai.driver` is `native` or `api`.

## Interactive elements
- **LP-01** status chip (header, right):
  - ready: non-interactive span, Sparkles + `meta.ai.label` (title "AI mode: {label}"); violet when live, white / slate otherwise.
  - offline: BUTTON "API offline - start the backend" (WifiOff + RotateCcw, rose; title "Cannot reach the Arbor Ledger API. Click to retry now.") -> `retryMeta()`.
  - loading: span with spinning LoaderCircle + "Connecting".
- Demo date chip (only when meta loaded, hidden below `sm`): CalendarDays + `dateFull(meta.today)`, title "Demo date - all data is fictional and pinned to this day". Not interactive.
- Header logo `<Logo size={32} />` is NOT a link.
- **LP-02** Client portal card button: label "Enter as {first name}" (first name of the selected persona, "Dr." stripped) or "Enter the client portal" when no persona is known; while signing in: spinner + "Signing in" (`aria-busy`). Disabled while either portal is signing in. Action `enter("client", selected?.id)` -> `/client`. Works with `userId` undefined when the API meta is not loaded (the backend picks the default persona).
- **LP-03** Employee portal card button: same, "Enter the employee portal" fallback -> `/employee`.
- **LP-04** and **LP-05** `<select>` "Sign in as someone else" (one per card, only when that role has more than one demo user in `meta.demo_users`): options "{name} - {title}"; changes the selected persona (updates the avatar, name, title and button label). Disabled while signing in. `id` from `useId()`.
- Per-card login error: `role="alert"` rose box under the button.
- No other links or buttons on the page (footer is plain text).

## Content and conditional rendering
- Backdrop: decorative absolutely positioned layer (two radial gradients `rgba(13,148,136,0.14)` and `rgba(37,99,235,0.08)` + repeating 32px ledger lines `rgba(15,23,42,0.04)`, masked to fade out). Page background `#f6f8fb`. Max width `max-w-6xl`.
- Hero: pill "Client accounting services, run by Grok Bot" (violet Sparkles); h1 `meta?.firm_name ?? "Arbor Ledger"`; tagline `meta?.tagline || "Books that keep themselves. People who sign what matters."` (teal-800); paragraph "An AI-native accounting firm: seven Grok bots keep the books; humans approve what matters."; list `aria-label="The seven bots"` with one pill per bot in `BOT_ORDER` (dot in `BOTS[id].color`, number, name, title = role). Bot colours: Chief of Staff `#7c3aed`, Client Relations `#2563eb`, Document Intelligence `#0891b2`, Accounting `#059669`, Cash Operations `#d97706`, Controller `#dc2626`, Learning & Optimization `#c026d3`.
- Portal cards (`section[aria-label]`, grid `md:grid-cols-2`), top gradient bar (client `from-blue-500 to-blue-700`, employee `from-teal-500 to-teal-700`):
  - Client: audience "For the business owner", title "Client portal", pill "/client"; verbs See "Cash, margin and bills in plain English" (Eye), Ask "Grok answers from your live books" (MessageCircle), Provide "Upload invoices, explain transactions" (Upload), Approve "Authorize payments before money moves" (BadgeCheck).
  - Employee: audience "For the firm's controller", title "Employee portal", pill "/employee"; verbs Supervise "Seven bots, every client, one queue" (LayoutDashboard), Resolve "Exceptions and blocked workflows" (Wrench), Approve "Entries, close sign-off, rule changes" (BadgeCheck), Teach "Corrections become tested rules" (GraduationCap).
  - Persona row: while meta is loading and no user is known -> pulse skeleton (`role="status" aria-label="Loading the demo persona"`); otherwise avatar (`user.initials || initials(name)`, or a UserRound icon), name (or placeholder "Demo business owner" / "Demo controller") and title (or "Sign-in persona loads once the API is reachable").
  - Default persona = lowest `user.id` (localeCompare) of that role, mirroring the API default.
- "How the work moves" section, h2 "Two workflows, run end to end by Grok Bot", side note "Bots only propose. Deterministic backend code validates and executes, and a human gate sits wherever judgment or money is involved." Two static flow cards, each an `<ol>` of 8 steps (2 cols, 4 at `sm`), each step: 2-digit index, label, `ActorTag` (bot: colour dot + bot name, title "{name} bot - {role}"; `system`: Lock + "Backend code", title "Deterministic backend code validates and executes - no AI"; client / employee: UserRound + "Client" / "Employee"), optional gate chip (class letter bold + text, toned per class; slate when no class):
  - "Bill to Pay" - "Client app: invoice upload → webhook → Grok Bot": Upload (client) · Extract (document_intelligence) · Classify (accounting) · Review (controller; B "Employee decides if flagged") · Authorize (cash_operations; C "Client authorizes") · Execute (system) · Sync (client_relations) · Learn (learning; B "Employee approves rule").
  - "Month-end Close" - "Employee app: Start close → webhook → Grok Bot": Kick-off (chief_of_staff) · Reconcile (accounting) · Client input (client_relations; no class, "Client explains") · Adjust (accounting) · Review (controller) · Sign-off (employee; B "Employee signs off") · Publish (client_relations) · Learn (learning; B "Employee approves rule").
- "Guardrails" section (h2 sr-only "Guardrail classes"): four cards from `GUARDRAILS`: A "Automate" - "Validated routine work under approved rules." (emerald-600 tile); B "Employee review" - "Unusual entries, policy choices, close sign-off and learning deployment." (amber-500); C "Client authorize" - "Payments, payroll and commitments need the client." (blue-600); D "Block / escalate" - "Unverified bank changes, fraud signals, missing authority or cross-client access." (rose-600). sr-only prefix "Class {k}: ".
- Footer: Sparkles (violet when live) + "AI mode: {label}" / "AI mode unknown - API offline" / "Checking AI mode" · "Fictional data. No real money moves." and "Bookkeeping, bill pay, receivables, payroll support and month-end close."

## Fragile points (landing)
- Must render fully when the API is down (no thrown errors, placeholders everywhere).
- 5 s retry timer + `alive` flag; `attempt` is the only effect dependency.
- Step keys are `step.label` (unique within each flow; "Review" and "Learn" repeat across flows but not inside one).
- Sign-out from a portal lands here (`router.push("/")`) with only that portal's session cleared.

---

# 7. UI kit behaviour (`components/ui/**`, barrel `@/components/ui`)

Styling lives in `app/globals.css` (865 lines) as plain CSS classes `ui-*` inside `@layer components`, so any Tailwind utility passed via `className` wins. Things in globals.css that are BEHAVIOUR, not decoration:
- Accent CSS variables `--accent`, `--accent-strong`, `--accent-soft`, `--accent-muted` set by `:root` (client blue default), `.portal-client` (`#2563eb / #1d4ed8 / #eff6ff / #dbeafe`), `.portal-employee` (`#0f766e / #115e59 / #f0fdfa / #ccfbf1`); exposed as Tailwind colours `accent`, `accent-strong`, `accent-soft`, `accent-muted`, `canvas` (`#f6f8fb`) through `@theme inline`. Components override them locally (`[--accent:#e11d48]` etc. in rule-actions and review-queue).
- Tone classes `ui-tone-{slate|blue|teal|emerald|amber|rose|violet}` set `--tone-bg / --tone-fg / --tone-border / --tone-solid` (consumed by Badge, ProgressBar).
- Animations: `animate-fade-in`, `animate-slide-in-right`, `animate-slide-up`, `animate-pulse-dot`; keyframes `ui-spin`, `ui-shimmer`, `ui-toast-life` (toast progress bar). `prefers-reduced-motion` collapses animations except `.ui-spinner`.
- `.ui-table-wrap { overflow-x: auto }`; `.ui-table:has(.ui-th:nth-child(4)) { min-width: 34rem }` and `:nth-child(6) { min-width: 44rem }` (wide tables scroll sideways instead of crushing).
- `.ui-input` font-size becomes 1rem on small screens (prevents iOS zoom); `[aria-checked="true"] > .ui-switch` drives the switch visual; `.ui-btn[aria-disabled="true"]` and `[aria-busy="true"]` styles; `.ui-tr-click`, `.ui-tr-selected`.
- Global `:focus-visible` outline in the accent colour; `cursor: pointer` on buttons / tabs / switches / `label[for]`; thin scrollbars; `@utility no-scrollbar`.
- System font stack only (no web fonts loaded).

## Exports and exact signatures

### `button.tsx` (205 lines)
- `type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "success"`; `type ButtonSize = "sm" | "md" | "lg"`.
- `Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant = "primary"; size?: ButtonSize = "md"; loading?: boolean = false; icon?: ReactNode; iconRight?: ReactNode; block?: boolean })`.
  - `type` defaults to `"button"` when `onClick` is given and to `"submit"` otherwise.
  - `disabled = disabled || loading`; `aria-busy` when loading; while loading the leading icon is replaced by a Spinner and `iconRight` is hidden.
  - Classes `ui-btn ui-btn-{variant} ui-btn-{size} [ui-btn-block]`. Primary / outline read `--accent*`.
- `LinkButton(props: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & VisualProps & { href: string; target?: string; disabled?: boolean })`.
  - Plain `<a>` when the href is absolute / protocol-relative, starts with `#`, or `download` is set; otherwise `next/link`.
  - `rel` defaults to `"noopener noreferrer"` when `target="_blank"`.
  - `disabled` or `loading`: click `preventDefault`, `aria-disabled`, `tabIndex=-1`. `onClick` still forwarded otherwise.
- `IconButton(props: Omit<ButtonHTMLAttributes, "children"> & { label: string; icon: ReactNode; size?: "sm" | "md" = "md"; variant?: "ghost" | "outline" = "ghost"; loading?: boolean })`: `type` defaults to `"button"` always; `aria-label={label}`; `title = title ?? label`; Spinner while loading.

### `card.tsx` (62)
- `Card({ className?, children, padded = true, ...divProps })` -> `div.ui-card[.ui-card-pad]` (accepts `style`, `role`, `aria-*`).
- `CardHeader({ title: ReactNode; subtitle?: ReactNode; action?: ReactNode; icon?: ReactNode; className?: string; inset?: boolean })`: `inset` adds its own padding + bottom border (for `Card padded={false}`), otherwise `mb-4`. Title is an `<h3>`. Icon tile uses `bg-accent-soft text-accent-strong`.

### `badge.tsx` (38)
- `type BadgeTone = Tone`; `Badge({ tone = "slate", children, icon?, dot?, className?, title? })`. Unknown tone falls back to slate.

### `stat.tsx` (77)
- `interface StatDelta { value: string; direction: "up" | "down" | "flat"; good?: boolean }`
- `interface StatProps { label: string; value: ReactNode; sub?: ReactNode; delta?: StatDelta | null; icon?: ReactNode; href?: string; className?: string }`
- `Stat(props)`: with `href` the whole tile is a `next/link` (`ui-card ui-card-pad ui-card-link group`). Delta chip: up = good (emerald), down = bad (rose), flat = neutral unless `good` is set; sr-only "Up " / "Down " / "No change ".

### `page-header.tsx` (30)
- `PageHeader({ title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: string; className?: string })`: `<header>` with `<h1>`; actions wrap under the title below `sm`; default bottom margin `mb-5 sm:mb-6`.

### `tabs.tsx` (115)
- `interface TabItem { id: string; label: string; count?: number | null; icon?: ReactNode; disabled?: boolean }`
- `Tabs({ tabs: TabItem[]; value: string; onChange: (id: string) => void; className?: string; label?: string })`.
  - `role="tablist"` (`aria-label={label}`), buttons `role="tab"` with `aria-selected`, roving `tabIndex` (active 0, others -1), `data-tab-id`, id `{useId}-{tab.id}`.
  - Keyboard on the list: ArrowRight / ArrowLeft (wrap, skipping disabled), Home, End -> calls `onChange` AND focuses the new tab (automatic activation).
  - Effect on `value`: scrolls the active tab into view horizontally (`scrollTo` smooth, 16px margin). List is `overflow-x-auto no-scrollbar`.
  - Renders only the tab list; there is no `aria-controls` / panel wiring (pages add their own `role="tabpanel"` in some places).
  - Count pill shown when `count` is neither null nor undefined (0 is shown).

### `overlay.tsx` (480): `Modal`, `Drawer`, `ConfirmDialog`
Shared machinery (module-level overlay stack):
- Rendered with `createPortal(…, document.body)`; content is unmounted while closed (`if (!open) return null`).
- Body scroll lock: on first overlay, `body.style.overflow = "hidden"` and `paddingRight` = scrollbar width; restored when the LAST overlay closes.
- One document `keydown` listener: only the TOP overlay reacts. Esc closes it when `dismissible` (skipped if the event was already `defaultPrevented`); Tab is trapped inside the top panel (focusable = links, enabled buttons / inputs / selects / textareas, `[tabindex]` not -1, visible only).
- On open (next animation frame): focuses `[data-autofocus]` or `[autofocus]` inside the panel, else the panel itself (`tabIndex=-1`), unless focus is already inside. On close: focus returns to the previously focused element if still in the document.
- Backdrop closes on `mousedown` (not click) through `requestClose` (respects `dismissible`). The close IconButton is `disabled` when not dismissible.
- `interface ModalProps { open; onClose; title: ReactNode; description?: ReactNode; children?: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl" = "md"; dismissible?: boolean = true; className?: string }`. `role="dialog" aria-modal="true"`, `aria-labelledby`, `aria-describedby` when a description exists. Sizes `sm:max-w-md | xl | 2xl | 4xl`. Bottom sheet on phones (`items-end`, `rounded-t-2xl`, `max-h-[92dvh]`), centred at `sm`. Header and footer fixed, body scrolls (`overscroll-contain`). Body omitted when children are undefined / null / false. Footer is `flex-col-reverse` on phones (primary on top), right-aligned row at `sm`. Close button label "Close". `z-50`. Animations `animate-fade-in` (backdrop) + `animate-slide-up`.
- `interface DrawerProps { open; onClose; title: ReactNode; subtitle?: ReactNode; children?: ReactNode; footer?: ReactNode; width?: "md" | "lg" | "xl" = "md"; dismissible?: boolean = true; padded?: boolean = true; headerAction?: ReactNode; className?: string }`. Right panel, full width on phones, `sm:max-w-[28rem] | [40rem] | [56rem]`. Close button label "Close panel". Footer right-aligned, wraps. `animate-slide-in-right`. `z-50`.
- `interface ConfirmDialogProps { open; onClose; onConfirm: (note: string) => void | Promise<void>; title: ReactNode; description?: ReactNode; confirmLabel?: string = "Confirm"; cancelLabel?: string = "Cancel"; tone?: "primary" | "danger" = "primary"; noteLabel?: string; notePlaceholder?: string; noteRequired?: boolean = false; busy?: boolean = false; children?: ReactNode }`.
  - Inner component mounts per open, so note / pending / error reset every time.
  - Built on `Modal size="sm" dismissible={!working}`; danger tone adds a rose AlertTriangle badge in the title and a `danger` confirm button.
  - Note field shows when `noteLabel` or `noteRequired`; label falls back to "Note"; "Optional" tag when not required, red asterisk when required; confirm disabled until a non-blank note when required. Cmd/Ctrl+Enter in the textarea confirms. `onConfirm` receives the trimmed note.
  - Autofocus: the note textarea when present; otherwise Cancel for danger tone, Confirm for primary tone.
  - Flow: `onConfirm` may return a promise -> confirm button `loading`, dialog locked; when it resolves (and external `busy` is false) the dialog calls `onClose` itself. If it throws / rejects, the dialog stays open and shows the error message in a rose `role="alert"` box (fallback "That didn't go through. Please try again.").
  - `children` render between the description and the note field.

### `form.tsx` (164)
- `Input(props: InputHTMLAttributes & { ref? })`: `type` defaults to "text"; class `ui-input`.
- `Textarea(props & { ref? })`: `rows` defaults to 3; class `ui-input`.
- `Select(props & { ref? })`: native select, class `ui-input`, option children.
- `Field({ label: string; hint?: string; error?: string | null; children: ReactNode; required?: boolean; className?: string })`: when the SINGLE child is an `Input` / `Textarea` / `Select` (or a native input / select / textarea element) it is cloned with `id` (kept if provided, else `useId`), `aria-invalid` (when error) and `aria-describedby` (when hint or error) and a `<label htmlFor>` is rendered. Any other child (for example a wrapper div around an input with an icon, as in the audit filter) is NOT auto-wired: the wrapper becomes `role="group" aria-label={label}` with a `<span>` label, so such inputs need their own `aria-label`. Error replaces the hint (`role="alert"`). `required` only adds a visual asterisk.
- `Switch({ checked: boolean; onChange: (checked: boolean) => void; label?: string; disabled?: boolean; description?: string; className?: string; "aria-label"?: string })`: `<button type="button" role="switch" aria-checked>`; click calls `onChange(!checked)` (Space / Enter via native button). NOTE: when `label` is present the `aria-label` prop is ignored (`aria-label={label ? undefined : (ariaLabel ?? "Toggle")}`), so the accessible name is the visible label + description text.

### `table.tsx` (98)
- `Table(props: TableHTMLAttributes & { wrapperClassName?: string })`: `div.ui-table-wrap > table.ui-table` (horizontal scroll wrapper).
- `THead`, `TBody` (section attrs). `Th(props & { numeric?: boolean })`: `scope` defaults to "col". `Td(props & { numeric?: boolean })`: `numeric` = right-aligned tabular (`ui-num`).
- `Tr(props: HTMLAttributes<HTMLTableRowElement> & { selected?: boolean })`: with `onClick` the row gets `tabIndex=0`, class `ui-tr-click`, Enter / Space activate it (only when the key event target is the row itself), and clicks that land on a nested `a[href], button, input, select, textarea, label, summary, [role=button], [role=switch], [role=tab]` are ignored (row actions need no stopPropagation). `selected` sets `data-selected` and `ui-tr-selected`.

### `feedback.tsx` (211)
- `Skeleton({ className? })` (aria-hidden span `ui-skeleton`).
- `LoadingBlock({ rows = 3, className? })`: `role="status" aria-busy="true" aria-live="polite"`, sr-only "Loading…", one short line + `rows` shimmer lines with cycling widths.
- `ProgressBar({ value: number /* 0..1 */; tone?: Tone; className?: string; label?: string })`: clamps, `role="progressbar"` with `aria-valuenow` percent and `aria-label` (default "{n}% complete"); accent colour unless a tone is given.
- `EmptyState({ icon?, title: string, description?: ReactNode, action?: ReactNode, className? })`.
- `ErrorState({ error: unknown; onRetry?: () => void; className?: string; title?: string })`: `role="alert"`; title by `error.status`: 0 -> "Can't reach the server" (WifiOff icon), 403 -> "You don't have access to this", 404 -> "We couldn't find that", else "Something went wrong loading this"; message = error message (fallback "An unexpected error occurred."); Button "Try again" (secondary, sm, RefreshCw) when `onRetry` is given.
- `type CalloutTone = "info" | "success" | "warning" | "danger" | "ai"`; `Callout({ tone = "info", title?: ReactNode, children?, icon?, action?, className? })`: `role="alert"` for danger / warning, `role="note"` otherwise; default icons Info / CheckCircle2 / AlertTriangle / ShieldAlert / Sparkles; action stacks under the text on phones.

### `spinner.tsx` (20)
- `Spinner({ className?, label? })`: SVG `ui-spinner`; `role="status"` + `aria-label` only when `label` is given, otherwise `aria-hidden`.

### `data.tsx` (119)
- `CopyButton({ value: string; label?: string; className?: string })`: copies with `navigator.clipboard.writeText` in secure contexts, falling back to a hidden textarea + `document.execCommand("copy")`. Inline confirmation for 1600 ms (timer cleared on unmount): with a label the button text becomes "Copied" / "Copy failed" (`aria-live="polite"`, title "Copy {label}", classes `ui-btn ui-btn-secondary ui-btn-sm`); icon-only variant uses `aria-label` / title "Copy to clipboard" -> "Copied" / "Copy failed" (classes `ui-iconbtn ui-iconbtn-sm`), icon switches to an emerald Check. No toast.
- `KeyValue({ items: { label: string; value: ReactNode }[]; columns?: 1 | 2 | 3 = 2; className? })`: `<dl>` grid (1: one col; 2: `sm:grid-cols-2`; 3: `grid-cols-2 lg:grid-cols-3`); null / undefined / "" / false render as "—". Keys `{label}-{index}`.

### `markdown.tsx` (343)
- `Markdown({ text: string; className?: string })`: parsing memoised on `text`; output wrapped in `div.ui-md`. Safe: React elements only, raw HTML shown as text.
- Supports: `#`..`######` headings (levels 4-6 all render `<h4>`), paragraphs with single newlines as `<br>`, `**bold**`, `*italic*`, `` `code` ``, `[label](url)` links (only `http(s):`, `mailto:`, `tel:`, in-app `/path`, `#hash`; other URLs render the label as plain text; http links open in a new tab with `rel="noopener noreferrer"`), nested bullet (`- * + •`) and numbered (`1.` / `1)`) lists with `start`, block quotes, horizontal rules, fenced code (``` or ~~~, `data-lang`), pipe tables (wrapped in `overflow-x-auto`), and a leading `---` front-matter block of up to 40 lines rendered as `<pre aria-label="Template metadata">`. Inline nesting depth capped at 4.

### `tone.ts` (13)
- `type Tone = "slate" | "blue" | "teal" | "emerald" | "amber" | "rose" | "violet"`; `TONE_CLASS: Record<Tone, string>` (`ui-tone-*`).

### `index.ts` (40) barrel
`Button, LinkButton, IconButton, Card, CardHeader, Badge, Stat, PageHeader, Tabs, Modal, Drawer, ConfirmDialog, Field, Input, Textarea, Select, Switch, Table, THead, TBody, Tr, Th, Td, EmptyState, ErrorState, Skeleton, LoadingBlock, ProgressBar, Callout, Spinner, CopyButton, KeyValue, Markdown, TONE_CLASS` and types `ButtonProps, ButtonSize, ButtonVariant, IconButtonProps, LinkButtonProps, CardProps, BadgeTone, StatDelta, StatProps, TabItem, ConfirmDialogProps, DrawerProps, ModalProps, InputProps, SelectProps, TextareaProps, CalloutTone, Tone`.

---

# 8. Domain kit behaviour (`components/domain/**`, barrel `@/components/domain`)

All are Client Components, take API shapes from `@/lib/types`, fetch nothing, render their own empty state, accept `className`. Interactive bits inside them are numbered DK-xx.

Barrel (`index.ts`, 30 lines): `StatusChip, GuardrailBadge, HealthChip, DriverBadge, AiModeBadge, PulseDot, statusInfo, GUARDRAIL_TONE` (+ type `StatusKind`); `BotAvatar, BotChip, ActorChip, resolveBot, actorColor` (+ types `ActorType, AvatarSize`); `WorkflowStepper`; `ActivityFeed`; `DocumentPreview, ExtractionFields`; `JournalEntryTable`; `Money, Delta`; `BarChart, Sparkline, AgingBars` (+ types `BarGroup, BarSeriesValue`); `PnLTable, BalanceSheetTable, CashFlowTable, TrialBalanceTable`; `RuleSummary, TestResults, ruleSentence, ruleParts`; `CloseChecklist, VarianceTable, ExceptionsList, ReconciliationCard`; `MessageThread`.

## `shared.tsx` (92, internal, not in the barrel)
`type Tone`; table class strings `tableWrap` ("w-full overflow-x-auto"), `tableBase`, `thBase`, `tdBase`, `numCell`; `signedMoney(n)`; `isZero(n)` (< 0.005); `shortPeriod("2026-11") -> "Nov 2026"`; `BalancedIndicator({ balanced, difference?, okLabel = "Balanced", badLabel = "Out of balance", className? })` (emerald check or rose warning " by $X"); `Muted`; `useElementWidth<T>(fallback = 640): [refCallback, width]` (ResizeObserver in a layout effect, callback ref so it survives element swaps).

## `chips.tsx` (337)
- `StatusChip({ kind: StatusKind; status: string; className?: string; viewer?: "client" | "employee" })` -> `Badge` with the tone; a pulsing dot icon (`PulseDot`, `animate-ping`) for in-flight states, otherwise a static dot.
- `statusInfo(kind, status, viewer?) -> { tone, label, pulse? }`; unknown status -> slate + `titleCase(status)` (or "Unknown").
- Full label / tone table (must be preserved exactly):
  - workflow: queued "Queued" slate; running "Bots working" violet PULSE; awaiting_employee "Needs accountant" amber; awaiting_client "Waiting on client" blue; blocked "Blocked" rose; paused "Paused" slate; completed "Completed" emerald; failed "Failed" rose; rejected "Rejected" rose; cancelled "Cancelled" slate.
  - step: pending "Pending" slate; running "In progress" violet PULSE; waiting "Waiting" amber; done "Done" emerald; skipped "Skipped" slate; failed "Failed" rose; blocked "Blocked" rose.
  - task: queued "Queued" slate; running "Running" violet PULSE; awaiting_employee "Needs accountant" amber; awaiting_client "Waiting on client" blue; validated "Validated" teal; executed "Executed" emerald; completed "Completed" emerald; failed "Failed" rose; blocked "Blocked" rose.
  - doc: received "Received" slate; extracting "Reading" violet PULSE; extracted "Extracted" teal; needs_review "In review" amber; processed "Processed" emerald; blocked "Blocked" rose; duplicate "Duplicate" amber; rejected "Rejected" rose.
  - bill: processing "Processing" violet PULSE; in_review "In review" amber; awaiting_authorization "Needs your OK" blue; approved "Approved" teal; paid "Paid" emerald; blocked "Blocked" rose; rejected "Rejected" rose.
  - invoice: open "Open" blue; overdue "Overdue" rose; paid "Paid" emerald.
  - approval: pending "Pending" amber; approved "Approved" emerald; corrected "Corrected" teal; rejected "Rejected" rose; returned "Returned" blue; superseded "Superseded" slate.
  - close: open "Open" slate; in_progress "In progress" violet PULSE; awaiting_signoff "Awaiting sign-off" amber; closed "Closed" emerald.
  - rule: proposed "Proposed" amber; approved "Approved" teal; published "Published" emerald; rejected "Rejected" rose; rolled_back "Rolled back" slate.
  - connection: connected "Connected" emerald; disconnected "Disconnected" slate; needs_attention "Needs attention" amber.
  - entry: proposed "Proposed" amber; posted "Posted" emerald; rejected "Rejected" rose; superseded "Superseded" slate.
  - txn: matched "Matched" emerald; unmatched "Unmatched" amber; needs_explanation "Needs explanation" blue; categorized "Categorized" teal.
  - feedback: captured "Captured" slate; proposed "Rule proposed" amber; published "Rule published" emerald; dismissed "Dismissed" slate.
  - bot: idle "Idle" slate; working "Working" violet PULSE; paused "Paused" amber.
  - exception: open "Open" amber; resolved "Resolved" emerald.
  - check: pass "Pass" emerald; warn "Warning" amber; fail "Fail" rose; pending "Pending" slate.
  - meeting: booked "Booked" emerald; cancelled "Cancelled" slate.
  - firm_invoice: due "Due" amber; paid "Paid" emerald.
  - change: received "Received" blue; in_progress "In progress" violet; done "Done" emerald.
  - client: active "Active" emerald; onboarding "Onboarding" blue.
  - risk: low "Low risk" slate; medium "Medium risk" amber; high "High risk" rose.
- Viewer overrides: `viewer="employee"`: bill awaiting_authorization "Awaiting client OK"; workflow / task awaiting_employee "Needs your review". `viewer="client"`: workflow awaiting_client "Needs your OK", awaiting_employee "With your accountant", running "We're on it"; task awaiting_client "Needs your OK", awaiting_employee "With your accountant"; doc needs_review "In review".
- `GUARDRAIL_TONE = { A: emerald, B: amber, C: blue, D: rose }`.
- `GuardrailBadge({ klass: GuardrailClass; compact = false; className? })`: icons A ShieldCheck, B Eye, C PenLine, D ShieldBan; full text "A · Automate" / "B · Employee review" / "C · Client authorize" / "D · Block / escalate"; compact = letter only with an sr-only label; tooltip "Class {k} · {label}: {description}". Returns null for an unknown class.
- `HealthChip({ health, className? })`: good "Healthy" emerald, watch "Watch" amber, at_risk "At risk" rose (dot); unknown = titleCase slate.
- `DriverBadge({ driver: Driver; label?: string; className? })`: native "Grok Bot routine" violet (Webhook; tip "Driven by a native Grok Bot routine, triggered by webhook."), api "Grok API" violet (Sparkles; "Orchestrated in-app through the Grok API."), sim "Simulated" slate (Cpu; "Deterministic offline simulation. No model is called."); unknown falls back to sim.
- `AiModeBadge({ ai: AiMode; className? })`: shows `ai.label || def.label`; when the driver is not `sim` the icon is a `PulseDot` and the model name is appended in mono at `sm`; tooltip = driver tip + " Model: {model}."
- `PulseDot({ className? })`.

## `actors.tsx` (164)
- `type ActorType = "bot" | "employee" | "client" | "system"`; `type AvatarSize = "xs" | "sm" | "md" | "lg"` (h-5 / h-6 / h-8 / h-10).
- `resolveBot(value) -> BotMeta | null`: accepts a bot id or a display name ("Accounting", "Accounting bot", "Learning & Optimization bot").
- `actorColor(actor, actorType?) -> hex`: bot colour; employee `#0f766e`; client `#2563eb`; system / other `#94a3b8`.
- `BotAvatar({ bot: string; size = "sm"; actorType?; className? })`: bot = filled circle in the bot colour showing its two-digit number (title "{name} bot · {role}", sr-only name); "system" / "" / "System" / "Arbor Ledger" = dark slate circle with a Cog; "employee" / "client" = UserRound icon tinted teal / blue; any other string = initials, tinted by `actorType` (teal staff, blue client, slate otherwise).
- `BotChip({ bot: string; size = "xs"; showRole = false; className? })`: pill with avatar + bot name (or `actorLabel`), role appended at `sm` when `showRole`.
- `ActorChip({ actor: string; actorType?; label?; size = "xs"; className? })`: avatar + `label` or "{Bot name} bot" or `actorLabel(actor)` ("Arbor Ledger" for system, "Accountant" for employee, "Client").

## `workflow-stepper.tsx` (248)
- `WorkflowStepper({ steps: WorkflowStep[]; compact = false; viewer?: "client" | "employee"; className? })`.
- Empty: "No steps planned yet."
- Current step = first of running / waiting / blocked / failed, else first pending, else none (all finished).
- Compact: `<ol aria-label="Workflow progress">` of small bars (done emerald-500, running violet-500 pulsing, waiting amber-400 or blue-500 when waiting on the client, blocked / failed rose-500, skipped / pending slate-200; current has a ring; each has a title "{n}. {label} · {Status}" and sr-only text) + "Step {i} of {n} · {label}" + status text (not for running) or "{n} of {n} · Complete" in emerald.
- Full: wrapper is `@container`; vertical list by default, horizontal grid at container width `@3xl` (48rem) using inline `gridTemplateColumns: repeat(n, minmax(0, 1fr))`. Current step has `aria-current="step"`. Node visuals: done = emerald check; running = spinning violet ring + dot; waiting = clock (blue when on the client, amber otherwise); blocked = rose lock; failed = rose X; skipped = dashed minus; pending = step number. Connectors: emerald after a done step, dashed after skipped, slate otherwise. Per step: label (title "Finished|Started {dateTime}"), status text ("Working now" violet, "Waiting on you" / "Waiting on client" / "Waiting on accountant" / "Waiting", "Blocked", "Failed", "Skipped"), actor avatar + name ("You" for the viewer's own role, "Client", "Accountant", "System", bot name), summary (clamped to 4 lines in horizontal mode, title = full text).
- Keys: `step.key || index`.

## `activity-feed.tsx` (223)
- `ActivityFeed({ events: ActivityEvent[]; showClient = false; compact = false; emptyText?; limit?; linkWorkflows?: "employee" | "client" | null = null; onWorkflowClick?: (workflowId: string) => void; className? })`.
- Sorted newest first inside (memoised on `[events, limit]`), then sliced to `limit`. Empty: Inbox icon + `emptyText ?? "No activity yet."`.
- Row (`<li key={e.id}>`): 3px left rail in `actorColor(actor, actor_type)` (inline style), kind icon tile (handoff ArrowRightLeft violet; tool_call Wrench slate; guardrail Shield slate, tinted by verdict A emerald / B amber / C blue / D rose and ShieldBan when D; approval ClipboardCheck amber "Approval requested"; decision CircleCheck emerald; webhook Webhook indigo; message MessageSquare blue; learning Sparkles fuchsia; system Server slate; upload Upload cyan; payment Banknote emerald; status Activity slate), `ActorChip` (+ arrow + target bot chip for handoffs with `to_bot`, sr-only "hands off to"), `<time>` timeAgo (title full date + time), title, detail (`whitespace-pre-line`; one line clamp in compact), meta chips: tool (mono, Wrench, title "Controlled tool call"), `GuardrailBadge klass={verdict} compact={compact}`, client name (when `showClient`), up to 4 evidence refs + "+N more" (not in compact).
- **DK-01** workflow reference: with `onWorkflowClick` a BUTTON showing the workflow id (takes priority); else with `linkWorkflows` a Link (title "Open workflow") to `/employee/workflows/{id}` or `/client/documents#{id}`.

## `message-thread.tsx` (327)
- `MessageThread({ messages: Message[]; viewer: "client" | "employee"; onSend: (body: string) => Promise<void> | void; sending = false; placeholder?; className? })`.
- Height: if `className` contains none of `h-`, `max-h-`, `min-h-`, `flex-1`, `grow`, `basis-` (regex test) it adds `h-[30rem]`.
- Sorted oldest first (memoised). Scroll container `aria-live="polite"`; a layout effect pins `scrollTop = scrollHeight` whenever the last message id, the count or the busy flag changes.
- Day separators ("Today", "Yesterday", or `dateFull`). Sender header shown when the day, sender type or name changes or the previous message was a system card.
- Own messages (from_type === viewer): right aligned, `bg-blue-600` (client) / `bg-teal-700` (employee), plain text (`whitespace-pre-wrap`), time below with sr-only "You, ". Others: left with `BotAvatar`, name + role tag ("Client" / "Accountant") or the violet "Grok" tag for bots; bot bubbles violet-50 and rendered through `Markdown`; people bubbles white, plain text. `kind === "request"` adds a "Request" label (HandHelping icon). `kind === "status" | "summary"` render as centred system cards ("Status update" / "Summary", summary body through Markdown).
- **DK-02** workflow reference link inside a message with `workflow_id` (title "Open the related workflow") -> `/employee/workflows/{id}` or `/client/documents#{id}`.
- Empty: MessagesSquare icon, "No messages yet", client text "Ask a question or send a note. Your accountant and the firm's assistant both read this thread." / employee text "Start the conversation. The client sees this thread in their Connect page."
- **DK-03** composer textarea (sr-only label = placeholder; default placeholder "Write a message to your accounting team" / "Write a message to the client"; auto-grows to 144px via effect; `readOnly` + `aria-busy` while sending). Enter sends (not during IME composition), Shift+Enter newline.
- **DK-04** Button `aria-label="Send message"` (primary, Send icon, text "Send" at `sm`; `type="submit"`; disabled when blank or busy; `loading` while busy). Hint "Enter to send · Shift+Enter for a new line" at `sm`.
- Send flow: `await onSend(trimmed)`; on resolve the draft clears only if it still equals what was sent; on throw the draft is kept (the caller toasts); focus returns to the textarea; a "Sending…" status row shows while busy.

## `charts.tsx` (461)
- `interface BarSeriesValue { key: string; label: string; value: number; color: string }`; `interface BarGroup { label: string; values: BarSeriesValue[] }`.
- `BarChart({ data: BarGroup[]; height = 240; format = moneyCompact; className?; ariaLabel? })`: hand-written SVG; width from `useElementWidth` (ResizeObserver, min 220); nice ticks (about 4 intervals), zero line when negatives; bars max 24px wide with rounded data end; x labels skipped when they would collide; legend only for 2+ series; an sr-only `<table>` with every value.
  - Empty: dashed box of the given height, ChartColumn icon, "No data to chart yet".
  - **DK-05** interaction: wrapper `tabIndex=0 role="group"` with `aria-label="{ariaLabel | Bar chart of …}. Use the left and right arrow keys to read each group."`; ArrowRight / ArrowLeft move the active group, Escape clears, blur clears, pointer enter / move / down on a column's transparent hit rect activates it, pointer leave clears (except touch). Active group: highlighted band `#f1f5f9`, other groups dimmed to 0.45 opacity, bold x label, tooltip (`role="status"`, positioned left or right of the column) listing every series value with `format`.
  - Hard-coded chart colours: grid `#e9eef4`, zero line `#cbd5e1` / `#94a3b8`, tick text `#64748b`, active label `#0f172a`. Series colours come from the caller.
- `Sparkline({ values: number[]; color = "var(--accent, #2563eb)"; width = 120; height = 32; className?; ariaLabel? })`: `role="img"`; label "Trend over N points, trending up|trending down|flat" or "No trend data" (dashed line); gradient id from `useId()`.
- `AgingBars({ buckets: AgingBucket[]; noun = "item"; className? })`: segmented bar (`role="img"`, aria-label listing buckets or "Nothing outstanding") with the severity ramp `#10b981, #f59e0b, #f97316, #e11d48` by bucket index (last colour repeats), segment titles "{label}: {amount} · {count noun(s)} · {pct}", legend rows with count, amount and share; "No aging data yet." when empty; "Nothing outstanding." when the total is 0.

## `documents.tsx` (319)
- `DocumentPreview({ portal: Portal; doc: Doc; className? })`: uses `fileUrl(portal, doc.id)`; PDF (mime or `.pdf`) in an `<iframe src="{url}#toolbar=0&navpanes=0&view=FitH">` (title "Preview of {filename}", `key={url}`); images in `<img>` (`object-contain`, onError -> fallback); anything else a fallback card ("No inline preview for this file type" / "This file could not be displayed here"). Pulse skeleton until the load event. Minimum body height 26rem; give a height via `className`.
  - **DK-06** link "Open in new tab" (`target="_blank" rel="noreferrer"`) in the header; **DK-07** link "Open the original" in the fallback.
- `ExtractionFields({ extraction: Extraction; className? })`: optional Callouts: danger "Instructions aimed at the AI were found" - "This document contained instructions aimed at the AI. They were treated as data and ignored." (when `injection_detected`); warning "Possible duplicate" - "This looks like the same invoice as {duplicate_of}. It will not be booked or paid twice."; info "New vendor - not in the vendor file" - "There is no payment history or verified bank account for this vendor yet, so an accountant reviews it before anything is booked." (when `!vendor_known`). Header "Extracted fields" + "Overall confidence" bar (>= 0.9 emerald "High", >= 0.7 amber "Medium", else rose "Low"). Summary line. Field list (`<dl>` with `@container`): Vendor (+ amber "New vendor" tag), Invoice number (mono), Invoice date, Due date, Terms, Subtotal, Tax, Total (bold), Remit-to bank ("Account ending ••1234"); missing values "Not on the document"; per-field confidence bar looked up by field name and aliases; non-USD currency code appended to amounts.
  - **DK-08** per-field "source" toggle button (`aria-expanded`, `aria-controls="src-{key}"`, only when a source snippet exists) -> shows the snippet in a `<pre>`.
  - Line items table (Description, Qty, Unit price, Amount, footer Total) or "No line items were read from this document."

## `journal.tsx` (139)
- `JournalEntryTable({ entry: JournalEntry; highlightAccount?: string | null = null; className? })`: header (mono id, date, source type chip + source id, memo, `StatusChip kind="entry"`), lines (credit lines indented `pl-5`; memo column only when some line has a memo, shown inline below `md`), highlighted account row `bg-amber-50` with an inset amber bar (`#f59e0b`), totals row with `BalancedIndicator`, footer: "Created by" `ActorChip`, "Approved by" (`actorType="employee"`) or "Not yet approved" (amber, when status proposed), "Rule {id}" (violet chip), "Policy {version}", "Posted {dateTime}" or "Created {dateTime}". Empty lines: "This entry has no lines." Not interactive.

## `money.tsx` (104)
- `Money({ value: number | null | undefined; compact = false; colored = false; className? })`: `money()` or `moneyCompact()` (full value in the title when compact); `colored` = emerald positive, rose negative, slate zero; missing = "—" slate-400.
- `Delta({ current: number; prior: number | null | undefined; kind = "pct" ("money" | "pct" | "points"); invert = false; label?; className? })`: "—" when prior missing; pct with prior 0 -> "new" (or "0.0%"); arrows ArrowUpRight / ArrowDownRight / Minus; emerald when good (up XOR invert), rose when bad, slate when flat; title "prior → current"; sr-only "Up" / "Down" / "No change".

## `reports.tsx` (465)
- `PnLTable({ pnl: PnL; onLineClick?: (line: ReportLine) => void; className? })`: sections "Revenue", "Cost of goods sold", "Operating expenses" with subtotals "Total revenue", "Total cost of goods sold", "Gross profit" (+ "{pct} margin", prior margin, change in points), "Total operating expenses", "Net income" (grand row, double rule, rose when negative). Prior + Change columns when `pnl.prior` is set (header = short period labels; cost increases are bad = rose; `min-w-[34rem]`, scrolls). Empty texts: "No posted activity in this period.", "No revenue recorded", "No cost of goods sold recorded", "No operating expenses recorded". sr-only caption.
- `BalanceSheetTable({ bs: BalanceSheet; onLineClick?; className? })`: "As of {date}" + `BalancedIndicator`; sections Assets / Liabilities / Equity; totals "Total assets", "Total liabilities", "Total equity", "Total liabilities & equity"; prior columns when any line has a prior. Empty texts "No assets recorded" etc.
- **DK-09** line rows with `onLineClick` (both tables): the whole `<tr>` is clickable AND contains a `<button title="View transactions">` (keyboard access; hover reveals "View transactions" + chevron in the accent colour). The computed line code `3900` (current year earnings) is never clickable (title "Computed from this year's profit and loss"). Note: a click on the button bubbles to the row handler, which is the one that calls `onLineClick` (the button itself has no handler).
- `CashFlowTable({ cf: CashFlow; className? })`: "Opening cash", "Cash in" (absolute values), "Total cash in", "Cash out" (always shown negative), "Total cash out", "Net change in cash" (signed, emerald / rose), "Closing cash". Empty texts "No cash received in this period" / "No cash paid out in this period". Row keys `in-{code}-{name}` / `out-{code}-{name}`.
- `TrialBalanceTable({ tb: TrialBalance; className? })`: "As of" + `BalancedIndicator` (okLabel "Debits equal credits"), columns Code, Account, Type (hidden below `sm`; "Cost of goods sold" for cogs), Debit, Credit; footer "Totals"; empty "No posted balances as of this date."

## `rules.tsx` (194)
- `ruleParts(rule) -> { when, then, scope, version }`; `ruleSentence(rule)` = "{when} → {then}. {scope} {version}."; e.g. "When a bill from X is $2,500 or more → book to 1500 Equipment (capitalize). Applies to Y only. v1." Variants: subject "a bank transaction" / "a bill"; ` containing "…"`; amount "is between A and B" / "is A or more" / "is A or less"; fallback verb "arrives" / "appears"; treatment text omitted for `other`; scope "Applies to all clients (firm-wide)." / "Applies to {client | this client} only."
- `RuleSummary({ rule: Rule; showMeta = true; className? })`: sentence with a violet arrow + chips: Badge "Firm-wide" (violet) / "Client rule" (slate), `GuardrailBadge` A or B (title "Bots may apply this without employee review" / "Matches still go to an employee for review"), "Not applied yet" / "Applied N time(s)".
- `TestResults({ run: TestRun | null; className? })`: null -> dashed box "Not tested yet" (FlaskConical). Otherwise "{passed} passed", "{failed} failed" (rose when > 0), a small pass-rate bar, "{total} case(s)", "Ran {timeAgo}"; table Result / Kind (Badge "Regression" slate, "Held-out" violet) / Case / Expected / Actual; failed rows `bg-rose-50/70`; "This run recorded no individual cases." when empty. Row key `c.id`.

## `close.tsx` (272)
- `CloseChecklist({ checks: CloseCheck[]; className? })`: "{passed} of {n} checks passed · N failing · N warning(s)"; rows with icon + label + detail + status word (Pass / Warning / Fail / Pending). Empty "Close checks have not run yet."
- `VarianceTable({ rows: VarianceRow[]; className? })`: Account / Current / Prior / Change / %; flagged rows amber with a "Flagged" tag and the comment. Empty "No variances to review for this period."
- `ExceptionsList({ exceptions: CloseException[]; className? })`: "{open} open · {resolved} resolved"; open first; kind badges (unmatched_txn "Unmatched transaction" amber, duplicate "Possible duplicate" rose, variance "Variance" violet, missing_doc "Missing document" amber, explanation "Client explanation" blue), Open / Resolved badge, ref id, title, detail, amount, "Resolution: …". Empty: emerald box "No exceptions. Everything in this period is matched and explained."
- `ReconciliationCard({ rec: Reconciliation | null; bare = false; className? })`: null -> "Not reconciled yet. The Accounting bot matches the bank feed to the ledger when the close starts."; else "Bank reconciliation" + Badge "Reconciled" (emerald) / "Unreconciled difference" (amber); figures "Bank balance" (Per bank feed), "Book balance" (Per ledger (cash)), "Difference" ("Bank and books agree" / "To be matched or explained"); counts matched, unmatched, "auto-categorized by rules".
- None of the close components are interactive.

---

# 9. Cross-cutting regression notes

1. **Accent variables on `<body>`**: `PortalProvider` adds `portal-client` / `portal-employee` to `document.body` so portalled overlays and toasts get the accent. Several buttons recolour themselves by overriding `--accent`, `--accent-strong`, `--accent-soft` inline (Reject / Roll back = rose, Propose a rule = violet).
2. **Hash-driven state** in four places with two different helpers: `useHashTarget` + `writeHash` (workforce, knowledge; one-way read on mount / `hashchange`, `replaceState` writes that do not notify) and `useHash` (admin, messages; `useSyncExternalStore` + custom `arbor:hash` event). Cross-page deep links in use: `/employee/workforce#{botId}` (from the Skills tab), `/client/documents#{workflowId}` (ActivityFeed / MessageThread with client links), `/employee/knowledge#RULE-…`, `/employee/admin#audit` etc., `/employee/messages#{clientId}`.
3. **Scroll model**: window never scrolls; `ShellContent <main>` scrolls and resets to top on pathname change; Messages page computes pane heights from the viewport; overlays lock body scroll.
4. **Container queries**: workforce and knowledge page roots, LearningLoop card, ToolRow, PolicyRow, WorkflowStepper (`@3xl`), ExtractionFields `<dl>`; Tailwind 4 `@container` / `@xl:` syntax. The Ask Grok panel docking at `xl` narrows the content column by 25rem, which is why these use container queries instead of viewport breakpoints.
5. **Keyed remounts that reset state on purpose**: `InspectorBody key={bot.id}`, `RedirectForm key={task.id}`, `AuditTable key={kind|client|needle}`, `MessageThreadView key={client.id}`, `ConfirmDialogInner` (mounts per open), iframe / img `key={url}`.
6. **Unique list keys relied on**: `event.id`, `task.id`, `tool.name`, `rule.id`, `feedback.id`, `policy.id`, `skill.id`, `d.id` (webhooks), `routine.key`, `{type}-{id}` (search), `user.id`, `client.id`.
7. **Timers / effects to preserve**: toast auto-dismiss with pause on hover, live toast throttle (2.5 s gap, 10 s dedupe), meta refresh debounce 300 ms, session token watcher 3 s, boot retry 5 s, landing retry 5 s, CopyButton 1.6 s reset, reset-demo reload after 900 ms, search debounce 220 ms, audit filter debounce 150 ms, useApi live debounce 250 ms + poll intervals (workforce 4000, inspector 5000, users 30000, tools / clients lists 0).
8. **Focus management**: overlays (trap, restore, `data-autofocus`), Tabs roving tabindex + arrow keys, GlobalSearch shortcuts (`/`, Cmd/Ctrl+K) and listbox navigation, Grok panel focus on open with caret at end, MessageThread refocus after send, Tr keyboard activation, BarChart arrow keys.
9. **Sorting done client-side**: bots by number; tasks by `updated_at` desc; webhooks by `ts` desc; handoff kinds by count; tool groups by fixed order; rules by status rank then id; policies by class then code; skills by bot order then name; threads by last message; audit rows by `ts` desc; notifications by `ts` desc; users employees first then name; landing default persona by lowest id.
10. **File / download links**: `workbookUrl()` (`download` attribute, employee token in the query), `fileUrl()` in DocumentPreview (iframe / img / new-tab links), `downloadCsv` for the audit export.
11. **Things that are easy to lose in a restyle**: sr-only texts (counts, "then", "Selected", "hands off to", status words), `title` tooltips carrying full timestamps and explanations, `aria-current` on active nav / thread / driver / step, `aria-pressed` on FilterChips, driver choices, Ask Grok and reveal-token buttons, `role="status"` / `role="alert"` on async feedback, and the disabled-with-title explanations (emergency pause, redirect).

## Interactive element count for this area
EF 35 · EK 27 · EM 10 · EA 41 · LP 5 · SH 38 (01-14, 20-28, 30-44) · NF 7 · DK 9 = 172.
