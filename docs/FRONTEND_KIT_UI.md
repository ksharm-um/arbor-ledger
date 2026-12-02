# Frontend kit — UI components, hooks, providers

Usage reference for `frontend/src/components/ui/*`, `frontend/src/lib/hooks.ts` and
`frontend/src/components/providers/portal.tsx`. One example per export. Everything is a Client Component.
The visual language, tokens and page direction are in `docs/DESIGN_SYSTEM.md`; read that first.

```tsx
import { Button, Card, CardHeader, Table /* … */ } from "@/components/ui";
import { useApi, useAction, useDebounced } from "@/lib/hooks";
import { usePortal, useToast, useAssistant, useLive } from "@/components/providers/portal";
```

## Things to know first

- **`className` always wins.** Kit defaults live in `@layer components` (plain CSS classes `ui-*` in
  `globals.css`), so any Tailwind utility you pass overrides them reliably: `<Card className="p-0 bg-well">`,
  `<Spinner className="h-6 w-6" />`, `<Button className="w-full justify-start">`. Where a kit component sets a
  Tailwind utility itself, `cn` (from `@/lib/format`, the same as `@/lib/utils`) merges with tailwind-merge, so your
  utility for the same property replaces the kit's (`text-sm` replaces `text-xs`, `p-0` replaces `p-4`).
  One deliberate exception: below 640px every kit field (`ui-input`) is 16px, whatever text size you pass, so iOS
  does not zoom the page when it is focused.
- **Themes and tokens.** Two themes, `paper` (light: client portal) and `console` (dark: employee portal, landing), set with
  `<ThemeScope theme>` from `@/lib/theme`. Only semantic colour utilities exist (`bg-surface`, `text-ink-2`,
  `border-line`, `text-accent-fg`, `bg-warn-soft` …); the stock Tailwind palette has been removed. The full table is in
  `docs/DESIGN_SYSTEM.md` section 3. The primary button is ink-black on paper and lime on the console.
  Text anyone needs to read (helper text, counts, empty-state descriptions, an empty value's dash, list numbers) is
  `ink-3` at the quietest, which keeps at least 4.8:1 on the canvas, surfaces, raised panels and wells of both themes.
  `ink-4` is only for disabled controls and decoration (bullets, aria-hidden icons, idle markers, hover borders).
- **Tones** keep their old names but now carry a meaning, not a hue: `slate` neutral · `emerald` ok (the machine has
  it) · `amber` warn (waiting on the employee) · `blue` info (waiting on the client) · `rose` danger (blocked) ·
  `teal` and `violet` both map to the accent.
- **Classes:** `ui-label` (small sentence-case label), `ui-title` (page title), `ui-figure` (headline number),
  `ui-mono` (ids, timestamps), `ui-num` (mono, right-aligned money), `ui-kbd`, `ui-card` / `ui-card-pad` (card surface
  on any element), `ui-callout`. One typeface throughout, upright and in sentence case.
- **Animations:** `animate-fade-in`, `animate-slide-up`, `animate-slide-in-right`, `animate-rise`,
  `animate-pulse-dot`, `animate-ping-slow`, `animate-scan`, `animate-caret`, `animate-sheen`. Helpers: `no-scrollbar`,
  textures `tx-dots` `tx-grid` `tx-ledger` `tx-hatch`, masks `mask-fade-b|t|r|x|y`, `mask-radial`, `rule-fade`.
- **`Button` type:** defaults to `"button"` when it has an `onClick`, and to `"submit"` when it has none — so a bare
  `<Button>Save</Button>` inside a `<form onSubmit>` submits, and click buttons never submit by accident.
- **Overlays unmount their content while closed.** Keep form / chat state in the parent if it must survive a close.
- Icons passed through `icon` props are sized automatically (`<Button icon={<Plus />}>`); explicit size classes win.

## Formatting (`@/lib/format`)

```tsx
moneyCompact(2204)      // "$2.2k"   one decimal at most for every k / M value, trailing zeros dropped:
moneyCompact(83_912)    // "$83.9k"  "$7k", "$1M", "$1.3M"; a value that rounds up moves to the next unit
money(1234.5)           // "$1,234.50"
dateTime(iso)           // "Nov 27, 5:24 PM"   (another year: "Nov 27, 2025, 5:24 PM")
timeAgo(iso)            // "just now", "3m ago", "2h ago", "4d ago", then dateAbsolute: "Nov 17" (or "Nov 17, 2025")
dateAbsolute(iso)       // "Nov 17" in the current year, "Nov 17, 2025" otherwise: the one absolute date format
dateShort(iso)          // "Nov 30"   dateLong(iso) "Nov 30, 2026"   dateFull(iso) "Mon, Nov 30, 2026"
```
Timestamps are data: set them in mono, `font-mono text-xs text-ink-3` (`ui-mono`), wherever they appear (a list, a
table, a drawer), so a time reads the same on every page.

## Hooks (`@/lib/hooks`)

### `useApi<T>(fetcher, opts?)`
```tsx
const [period, setPeriod] = useState<string>();
const { data, error, loading, refreshing, refresh, setData } = useApi(() => clientApi.pnl(period), {
  deps: [period],                      // refetch when these change (compared by value)
  topics: ["finance", "workflows"],    // refetch on matching live events; omit = any event, [] = none
  pollMs: 8000,                        // fallback polling (default 8000, 0 = off); paused while the tab is hidden
  enabled: true,                       // false = do not fetch yet
});

if (loading) return <LoadingBlock rows={5} />;
if (error) return <ErrorState error={error} onRetry={refresh} />;
if (!data) return null;
```
- `loading` is true only when there is nothing to show (first load, retry after an error). Refetches never flash it.
- `refreshing` is true during `refresh()` / a deps change while data stays on screen (good for a small spinner).
- `error` is set only when there is no valid data to show; a failed background refresh keeps the last good data.
- Stale responses are ignored; identical payloads keep the same `data` reference (no re-render, forms do not reset).
- Also refetches on window focus. Extra option `keepPrevious: false` clears to `loading` when deps change
  (use it on detail pages where showing the previous record would be wrong).
- `refresh()` never rejects. `setData(next)` replaces the data locally (e.g. with a mutation's result).

### `useAction()`
```tsx
const { busy, run, isBusy } = useAction();

<Button loading={busy} onClick={() => run(() => clientApi.decideTodo(id, { decision: "approve" }), {
  success: "Payment authorized",       // success toast title
  onSuccess: () => refresh(),          // called with the result
})}>Authorize</Button>

// one hook, many row buttons
<Button size="sm" variant="secondary" loading={isBusy(bot.id)} disabled={busy}
  onClick={() => run(() => employeeApi.pauseBot(bot.id), { key: bot.id, success: `${bot.name} paused` })}>Pause</Button>
```
`run` resolves to the result, or `undefined` on failure (the error message is toasted, never thrown). Optional:
`error` (failure toast title), `onError`, `key` + `isBusy(key)` / `busyKey`.

### `useDebounced(value, ms = 300)`
```tsx
const [query, setQuery] = useState("");
const debounced = useDebounced(query, 250);
const results = useApi(() => employeeApi.search(debounced), { deps: [debounced], enabled: debounced.length > 1, pollMs: 0 });
```

## Providers (`@/components/providers/portal`)

### `PortalProvider`
```tsx
// src/app/client/layout.tsx
<PortalProvider portal="client"><ClientShell>{children}</ClientShell></PortalProvider>
```
Signs in (`ensureSession`), loads `Meta`, opens the single SSE connection, renders the toast stack and wraps
children in `.portal-client` / `.portal-employee`. Shows a branded spinner while booting and a full-page error
(API address, backend start command, Retry, automatic retry) when the API is unreachable.

### `usePortal()`
```tsx
const { portal, session, user, client, meta, refreshMeta } = usePortal();
<p>{meta.period_label} · {user.name}{client ? ` · ${client.name}` : ""}</p>
```
Extras: `switchUser(userId?)` (demo persona switch; every data view refetches) and `refreshSession()` (re-reads
the user / client, e.g. after a setup step changes). `meta` refreshes by itself on `admin` / `bots` events.

### `useToast()`
```tsx
const { toast } = useToast();
toast({ title: "Rule published", description: "RULE-007 now applies to Kerrytown Coffee Roasters", tone: "success" });
```
Tones: `success | error | info | warning`. Auto-dismiss ~4.5 s (pauses on hover), max four on screen.
Outside a portal (landing page) wrap the page in `<ToastProvider>` to get toasts.

### `useAssistant()`
```tsx
const { isOpen, open, close, prefill } = useAssistant();
<Button variant="outline" onClick={() => open("Why is margin down this month?")}>Ask Grok</Button>
```
`open()` with no argument just opens the drawer (passing it straight to `onClick` is safe).

### `useLive(handler, topics?)`
```tsx
useLive((event) => { if (event.workflow_id === id) setPulse(true); }, ["workflows"]);
```
`useApi` already uses this for refetching; call it directly only for side effects.

## Components (`@/components/ui`)

### Button · LinkButton · IconButton
```tsx
<Button variant="primary" icon={<Check />} loading={busy} onClick={approve}>Approve</Button>
<Button variant="danger" size="sm" block onClick={reject}>Reject</Button>   {/* secondary | outline | ghost | success */}
<LinkButton href={`/employee/workflows/${wf.id}`} variant="outline" iconRight={<ArrowRight />}>Open workflow</LinkButton>
<LinkButton href={fileUrl(portal, doc.id)} target="_blank" variant="secondary" icon={<FileText />}>View PDF</LinkButton>
<IconButton label="Refresh" icon={<RefreshCw />} onClick={() => refresh()} />   {/* size "sm" | "md", variant "ghost" | "outline" */}
```
Default variant is `primary`, default size `md`. `LinkButton` uses `next/link` for app routes and a plain `<a>`
for absolute URLs / downloads; it also accepts `disabled`. The primary button is a flat fill (no glow). A disabled
button turns neutral (well fill, `ink-4` text, `line-2` border) so it never reads as a dimmer live button; a
`loading` button keeps its colour and shows its spinner.

### Card · CardHeader
```tsx
<Card>
  <CardHeader title="Cash position" subtitle="As of Nov 30" icon={<Wallet />} action={<Button size="sm" variant="ghost" onClick={open}>Details</Button>} />
  …
</Card>

<Card padded={false}>
  <CardHeader inset title="Open bills" />   {/* inset = own padding + divider, for edge-to-edge cards */}
  <Table>…</Table>
</Card>
```
The title keeps at least 16rem: in a narrow card (a phone) the `action` wraps under the title instead of squeezing
it, and a long action wraps its own buttons.

### Badge
```tsx
<Badge tone="amber" dot>B · Employee review</Badge>
<Badge tone="slate">Draft</Badge>   {/* slate | blue | teal | emerald | amber | rose | violet */}
```
A quiet rectangular tag. Use it sparingly: most statuses are a marker plus words (`StatusChip`), and ids are mono text.

### Stat · StatStrip · DeltaMark
```tsx
<StatStrip label="This month in numbers">   {/* one surface, hairline dividers: the default way to show numbers */}
  <Stat bare label="Cash on hand" value={moneyCompact(o.cash)} sub="vs. 30 days ago"
        delta={{ value: "+4.2%", direction: "up" }} />
  <Stat bare label="Bills due in 7 days" value={moneyCompact(o.ap_due_7d)} href="/client/finances"
        sub="3 bills" visual={<ProgressBar value={0.62} tone="amber" />} />
  …
</StatStrip>

<StatStrip columns={4}>{/* eight figures: 2 per row when narrow, two rows of 4 from 42rem */}</StatStrip>
<StatStrip columns={3}>{/* six figures beside a chart: 2 per row, then 3 from 32rem */}</StatStrip>

<Stat label="Decisions waiting" value="3" sub="Oldest 2h ago" />   {/* a single tile on its own surface */}
<DeltaMark delta={{ value: "-5.0 pts", direction: "down" }} />      {/* the movement marker on its own */}
```
`StatStrip` folds with its **own width** (a container query), so it holds up on a tablet and beside the docked Ask
Grok panel: two figures per row when narrow; 3 per row from 36rem for five or six figures (4 per row from 42rem for
seven or eight); every figure on one row once each cell has about 10.5rem (three from 32rem, four from 42rem, five
from 56rem, six from 64rem, seven from 72rem, eight from 80rem). `columns` (1–8) caps the figures per row; a strip
that wraps uses rows of at most four. A short last row is evened out (no empty cell), and the label, figure, sub line
and visual of the cells in a row line up even when a label wraps. Each child is a cell; padding comes from the strip,
and a `className` on the child still wins. `label` names the group for screen readers.

`Stat`: the label wraps to two lines instead of being cut. `href` makes the tile a link: a small arrow sits in its
top-right corner (it takes no width from the label) and a bare tile gets a hover wash. `visual` puts a small
instrument (a `SegmentBar`, `DotMeter`, `Sparkline`, `ProgressBar`) **under the sub line, pinned to the foot of the
tile** so the bars of a row line up; `visualFirst` puts it straight under the number instead. `bare` drops the card
surface. Deltas are drawn in ink with an arrow (the direction is also read out); `delta.good` is accepted for
compatibility but no longer colours the mark, because colour here only says whose move it is.

### PageHeader
```tsx
<PageHeader eyebrow={meta.period_label} title="Finances" subtitle="Your numbers in plain English."
            actions={<Button variant="secondary" icon={<Download />} onClick={exportCsv}>Export CSV</Button>} />
```
The eyebrow is a plain small label (no marker: a coloured square would read as a status). The subtitle wraps without
leaving a one-word last line. Top-level pages may use `Masthead` from `@/components/fx` instead when the header
carries a figure.

### Tabs
```tsx
const [tab, setTab] = useState("pending");
<Tabs label="To-do lists" value={tab} onChange={setTab} tabs={[
  { id: "pending", label: "Needs you", count: todos.pending.length, countTone: "blue" },   // the client's move
  { id: "done", label: "Completed", count: null },
]} />
{tab === "pending" ? <Pending /> : <Done />}
```
Tabs render only the tab list; you render the panel. Items also accept `icon` and `disabled`. The selected tab is
marked in ink (underline and full-strength text), never the signal colour. Counts are neutral; `countTone` colours a
count only when it says whose move it is (`blue` the client's, `amber` the employee's, `rose` blocked). A count of 0
is hidden. `className` goes on the outer box (margins, padding, `border-b-0` to drop the baseline).

When the list is wider than its box (phones, narrow panels):

- A list only a little too wide first takes a tighter padding (0.5rem a side instead of 0.75rem) when that makes it
  fit, so it never shows a chevron and a fade for a few pixels (`data-fit="tight"` on the list).
- Otherwise it scrolls sideways: the clipped edge fades out and a chevron there scrolls it (pointer only; the arrow
  keys, Home and End move through the tabs and scroll with them).
- The selected tab is always shown clear of the fade and the chevron, never under them. The room it keeps from a
  clipped edge is the list's `scroll-padding`, which globals.css sets from the fade's own width (`--tabs-fade`), so
  the two cannot drift apart. An end of the list has no fade, so a tab near one is shown with the list scrolled all
  the way to that end.
- It is placed at once on first render (a direct load of `/client/connect#team` paints with "Your team" in view) and
  when the value changes from outside the strip (a link, the URL hash, a "Book a call" button). A tab chosen in the
  strip (click, arrow keys) glides into view; with reduced motion that is instant too.
- It stays in view when the strip or its tabs resize: the web font arriving, a count loading, the column narrowing as
  Ask Grok docks. Once the user scrolls it out of view themselves (chevron, swipe, wheel), a resize leaves the strip
  where they put it, until a tab is chosen again.

### Modal
```tsx
<Modal open={open} onClose={() => setOpen(false)} title="Add a note" description="Visible to your accountant" size="md"
       footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
                 <Button loading={busy} onClick={save}>Save note</Button></>}>
  <Field label="Note"><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
</Modal>
```
Sizes `sm | md | lg | xl`. Esc / backdrop / × close it; `dismissible={false}` locks it during a mutation.
Bottom sheet on phones; the body scrolls, header and footer stay put.

### Drawer
```tsx
<Drawer open={!!selected} onClose={() => setSelected(null)} title={selected?.vendor_name} subtitle={selected?.invoice_number}
        width="lg" footer={<Button onClick={pay}>Authorize payment</Button>}>
  {selected ? <BillDetail bill={selected} /> : null}
</Drawer>
```
Widths `md` 28rem · `lg` 40rem · `xl` 56rem (full width on phones). Extras: `headerAction`, `padded={false}`,
`dismissible`. On a phone the footer's buttons (direct children) share each row evenly, so two or three buttons wrap
into full rows instead of trailing off to the right; classes you put on a button (`basis-full`, `order-first`) still
win.

### ConfirmDialog
```tsx
<ConfirmDialog open={!!target} onClose={() => setTarget(null)} tone="danger"
  title="Reject this entry?" description="It goes back to the Accounting bot with your note."
  confirmLabel="Reject entry" noteLabel="Reason" noteRequired
  onConfirm={async (note) => { await run(() => employeeApi.decide(target!.id, { decision: "reject", note }), { success: "Entry rejected", onSuccess: () => refresh() }); }} />
```
`onConfirm` receives the note (`""` when there is no note field). The dialog shows a spinner while the returned
promise is pending (or while `busy` is true), then **closes itself by calling `onClose`**. If `onConfirm` throws it
stays open, shows the message and puts focus back on the note (or the confirm button). The note field appears when
`noteLabel` or `noteRequired` is set; with `noteRequired` the field is marked required and "A note is required."
shows under it until a note is typed. `tone="danger"` makes the confirm button the danger button; there is no icon.

### Field · Input · Textarea · Select · Switch
```tsx
<Field label="Amount" hint="USD" error={errors.amount} required>
  <Input type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
</Field>
<Field label="Account">
  <Select value={code} onChange={(e) => setCode(e.target.value)}>
    {accounts.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}
  </Select>
</Field>
<Field label="Explanation"><Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></Field>
<Switch checked={policy.enabled} onChange={(on) => toggle(policy.id, on)} label="Enabled" disabled={busy}
        aria-label={`${policy.code} ${policy.title}: ${policy.enabled ? "enabled" : "disabled"}`} />
```
`Field` wires the label / hint / error to a single `Input`, `Textarea` or `Select` child automatically, and with
`required` it also marks the control `aria-required` (the asterisk itself is hidden from screen readers).
A `Switch` is named, in order, by `aria-label`, `aria-labelledby`, its visible `label`, then "Toggle": when the
visible words do not say which setting it is (a row of switches that each read "Enabled"), pass the setting's name in
`aria-label`. It also takes `aria-describedby`, and is at least 28px tall so it is easy to hit on a phone.
Placeholders are `ink-3` (they carry real hints). In a `type="search"` input the browser's clear button is drawn as
the kit's 16px x in `ink-3`; it clears the field and fires `onChange` as before (Esc clears it too).

### Table · THead · TBody · Tr · Th · Td
```tsx
<Card padded={false}>
  <Table>
    <THead><Tr><Th>Vendor</Th><Th>Due</Th><Th numeric>Amount</Th></Tr></THead>
    <TBody>
      {bills.map((b) => (
        <Tr key={b.id} onClick={() => setSelected(b)} selected={selected?.id === b.id}>
          <Td className="font-medium text-ink">{b.vendor_name}</Td>
          <Td>{dateShort(b.due_date)}</Td>
          <Td numeric>{money(b.amount)}</Td>
        </Tr>
      ))}
    </TBody>
  </Table>
</Card>
```
The table scrolls horizontally inside its wrapper on small screens. A `Tr` with `onClick` is keyboard-activatable
(its focus ring is drawn inside the row, so the scrolling wrapper cannot clip it) and ignores clicks that land on a
button / link / input inside the row, so row actions need no `stopPropagation`.

```tsx
<Table dense>   {/* about 36px rows instead of 41px, for long employee lists */}
  <THead><Tr><Th hideBelow="@2xl">ID</Th><Th>Rule</Th><Th hideBelow="@2xl">Status</Th></Tr></THead>
  <TBody>{rules.map((r) => (
    <Tr key={r.id}><Td hideBelow="@2xl">{r.id}</Td><Td>{r.title}</Td><Td hideBelow="@2xl">{r.status}</Td></Tr>
  ))}</TBody>
</Table>
```
`hideBelow` hides a column below a width: container sizes `"@sm"` … `"@5xl"` (the nearest query container; in the
portals, the page column) or viewport sizes `"sm" | "md" | "lg"`. Give the same value to the column's `Th` and every
`Td`. While a first or last column is hidden, its neighbour takes the outer gutter, so the visible edge cells still
line up with the card's padding (no manual `pl-*` / `pr-*` needed).

### EmptyState · ErrorState
```tsx
<EmptyState icon={<Inbox />} title="You're all caught up" description="Nothing needs your sign-off right now."
            action={<LinkButton href="/client/documents" variant="secondary">Upload a bill</LinkButton>} />
<ErrorState error={error} onRetry={refresh} />
<ErrorState error={error} onRetry={refresh}
            action={<LinkButton href="/employee/workflows" variant="secondary">Back to all workflows</LinkButton>} />
```
Icons sit beside the title at 16px (`ink-3` in an empty state, the tone colour in an error), never inside a tile.
`ErrorState` is a danger panel with "Try again" for a genuine failure (server unreachable, an error). A record that
does not exist (404) or may not be opened (403) is not a failure: it renders as a quiet neutral state with no retry
(retrying cannot help). Pass the way out as `action`, so it sits inside the state rather than below it.

### Spinner · Skeleton · LoadingBlock · ProgressBar
```tsx
<Spinner className="h-5 w-5 text-accent-fg" />
<Skeleton className="h-8 w-40" />
<Card><LoadingBlock rows={4} /></Card>
<ProgressBar value={workflow.progress} />            {/* 0..1, accent by default */}
<ProgressBar value={0.4} tone="amber" className="h-2" />
```

### Callout
```tsx
<Callout tone="ai" title="Why is margin down?" action={<Button size="sm" variant="secondary" onClick={() => open("Why is margin down?")}>Ask Grok</Button>}>
  Green coffee cost rose faster than revenue this month.
</Callout>
```
Tones: `info` · `success` · `warning` · `danger` · `ai` (accent). A callout is a plain surface with a hairline: the
tone is a small square status marker beside the title (the `StatusChip` marker), or the `icon` you pass, drawn in
the tone's colour. No tint, no side bar. Do not stack several, and prefer a row in a list when the message is a to-do.

### CopyButton · KeyValue
```tsx
<CopyButton value={status.mcp_url} label="Copy MCP URL" />          {/* a small labelled button */}
<CopyButton value={status.bot_token} aria-label="Copy bot token" />  {/* icon-only: name each one by what it copies */}
<KeyValue columns={2} items={[
  { label: "Invoice", value: bill.invoice_number },
  { label: "Due", value: dateLong(bill.due_date) },
  { label: "Payment ref", value: bill.payment_ref },        // null / "" renders as — (quiet ink-3: it says "no value")
]} />
```

### Markdown
```tsx
<Markdown text={detail.template} />
<Markdown text={reply.reply} className="text-[13px]" />
```
Safe renderer (React elements only, no `dangerouslySetInnerHTML`): headings, **bold**, *emphasis* (set upright in
medium weight), `code`, links
(http/https/mailto and in-app paths only), nested bullet / numbered lists, block quotes, rules, fenced code, pipe
tables, and a leading `---` front-matter block (bot templates) shown as a metadata box. List numbers are read, so they
are ink-3; bullets are decoration and stay ink-4. Text written by the API goes through `readableText()` first
(`<Markdown text={readableText(reply.reply)} />`), so its ISO dates read as "Nov 24".

### Tone helpers
```tsx
import { TONE_CLASS, type Tone } from "@/components/ui";
<span className={cn(TONE_CLASS[tone], "rounded px-1 bg-[var(--tone-bg)] text-[var(--tone-fg)]")}>…</span>
```
