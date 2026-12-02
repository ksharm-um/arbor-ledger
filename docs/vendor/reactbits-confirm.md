# React Bits: confirm set (`rb-confirm`)

Deliberate gestures, live status marks, the toast look and the assistant composer.

- Files: `frontend/src/components/vendor/reactbits/<Name>.tsx` (default export plus a named export of the same name)
- Live reference, both themes: `/design/vendor/rb-confirm` (`frontend/src/app/design/vendor/rb-confirm/page.tsx`)
- Source: React Bits (reactbits.dev, DavidHDev/react-bits). Licence: MIT + Commons Clause. Use inside the app only; do not republish as a library.
- No global CSS: every component injects its own small `<style>`. Nothing was added to `vendor-reactbits.css`.
- Every colour prop defaults to a `var(--token)`, so all ten re-colour with `<ThemeScope>`. Pass tokens, never hex.
- Every `className` goes through `cn`, so a utility you pass overrides the built-in one.
- All are Client Components. None makes a network request, loads a remote asset or touches the camera or microphone.

Colour rule used throughout: accent / ok = the machine has it, warn = the firm's employee, info = the client, danger = blocked.

| Component | Use it for |
| --- | --- |
| `HoldButton` | Anything that moves money or locks the books |
| `SlideCommit` | The same moments on touch screens |
| `StatusMark` | Status glyph for a workflow step or bot task |
| `LatticeLoader` | "Bot is working" status row |
| `ThoughtLine` | Reasoning trace header (bot step, Ask Grok) |
| `CallChip` | One bot tool call |
| `TearTicket` | Payment voucher with a remittance stub |
| `SwipeToast` | The toast look |
| `PromptBar` | Composer for the Ask Grok panel |
| `FuseButton` | An action whose done state carries an undo |

---

## HoldButton

```tsx
import { HoldButton } from "@/components/vendor/reactbits/HoldButton";
```

Client payment authorization ("Hold to authorize $8,450.00"), close sign-off ("Hold to sign off November"), "Hold to pause all bots".

| Prop | Default | Notes |
| --- | --- | --- |
| `children` / `doneLabel` | "Hold to confirm" / "Confirmed" | Idle and done labels. The button is as wide as the longer one. |
| `icon` / `doneIcon` | none | 14 to 15px lucide icons. |
| `onHold` | | Fires once per completed hold. Verified with pointer, Space and Enter. |
| `onTap` | | Fires for a press under 250 ms. Use it to show "Keep holding". A tap never calls `onHold`. |
| `holdTime` | `2000` | ms. 1400 feels right for a single payment; keep 2000+ for a payment run or close. |
| `resetAfter` | `1200` | ms in the done state before it rearms. `0` keeps it done (use this after a payment). |
| `fillColor` / `fillTextColor` | `var(--accent)` / `var(--on-accent)` | Destructive: `var(--danger)` / `var(--on-solid)`. |
| `backgroundColor` / `textColor` / `borderColor` | `var(--raised)` / `var(--ink)` / `var(--line-2)` | Neutral at rest so the fill reads on both themes. |
| `fillDirection` | `"right"` | `"up"` for a stamp-like fill. |
| `size` | `"md"` | `sm` 36px, `md` 44px, `lg` 52px. |
| `radius` | `var(--r-ctl)` | Number or CSS length. |
| `wave`, `glow`, `pressScale`, `releaseTime` | on, on, 0.97, 200 | Feel. Leave alone. |
| `disabled` | `false` | |

```tsx
<HoldButton icon={<Lock size={15} />} doneLabel="Authorized" holdTime={1400} resetAfter={0}
  onHold={authorize} onTap={() => setHint("Keep holding to authorize.")}>
  Hold to authorize $8,450.00
</HoldButton>
```

- Keyboard: hold Space or Enter; Escape cancels. A hidden description announces the hold time.
- Leaving the button, losing window focus or switching tabs cancels the hold.
- Reduced motion: the fill fades in over `holdTime` instead of sweeping.
- Do not use the console's lime `--btn-bg` as `backgroundColor`: the fill is the same lime and would be invisible.
- Performance: one rAF loop while held, nothing at rest.

## SlideCommit

```tsx
import { SlideCommit } from "@/components/vendor/reactbits/SlideCommit";
```

Slide-to-confirm for the HoldButton moments on phones and tablets.

| Prop | Default | Notes |
| --- | --- | --- |
| `label` / `doneLabel` / `errorLabel` | "Slide to confirm" / "Confirmed" / "Could not confirm" | |
| `onConfirm` | | Return a promise: the handle shows a spinner until it settles. Reject (or throw) for the error state. |
| `onDone` / `onError` | | After success / failure. |
| `width` / `height` | `280` / `56` | Pixels only. The travel is computed from them, so it is not fluid. |
| `holdMs` | `1500` | How long "done" shows before it rearms. `0` keeps it done. |
| `radius` | 13 paper, 10 console | |
| `handleColor` / `handleTextColor` | `var(--btn-bg)` / `var(--btn-fg)` | |
| `trackColor` / `borderColor` / `labelColor` | `var(--well)` / `var(--line-2)` / `var(--ink-3)` | |
| `successColor` / `successTextColor` | `var(--ok)` / `var(--on-solid)` | |
| `dangerColor` / `dangerTextColor` | `var(--danger)` / `var(--on-solid)` | |
| `disabled`, `icon` | | |

```tsx
<SlideCommit label="Slide to authorize" doneLabel="Authorized" width={292} holdMs={0}
  onConfirm={() => api.authorizePayment(id)} onError={() => toast.error("Bank declined")} />
```

- Keyboard: it is a `role="slider"`. Arrow keys step 10%, End commits, Home or Escape returns.
- Does not work: text colours are no longer derived from the fill (the library parsed hex). If you change a fill, set its text colour too.
- A drag that stops short springs back and commits nothing.

## StatusMark

```tsx
import { StatusMark, type StatusMarkStatus } from "@/components/vendor/reactbits/StatusMark";
```

One glyph per workflow step or bot task. The ring morphs between states, so keep one instance mounted and change `status`.

| `status` | Glyph | Colour | Meaning |
| --- | --- | --- | --- |
| `pending` | dashed ring | text colour | queued |
| `running` | spinning arc, or a progress arc with `progress` 0..1 | `var(--accent)` | a bot is on it |
| `done` | ring + check | `var(--ok)` | finished |
| `waiting-employee` | ring + dot | `var(--warn)` | the firm's move |
| `waiting-client` | ring + dot | `var(--info)` | the client's move |
| `blocked` | ring + bar | `var(--danger)` | class D, cannot proceed |
| `failed` | ring + cross | `var(--danger)` | the step errored |
| `cancelled` | dashed ring + cross | text colour | skipped |

| Prop | Default | Notes |
| --- | --- | --- |
| `size` | `16` | 14 to 20 for rows. |
| `label` | none | Text beside the glyph; set its colour with `className="text-ink"`. Without a label the glyph gets an `aria-label`. |
| `progress` | none | 0..1, only while `running`. |
| `strike` | `false` | Strike the label through when done (to-do lists only). |
| `runningColor`, `doneColor`, `errorColor`, `warnColor`, `infoColor`, `color` | tokens above | |

```tsx
<StatusMark status={step.done ? "done" : step.owner === "client" ? "waiting-client" : "running"}
  label={step.title} className="text-ink" />
```

- `blocked`, `waiting-employee` and `waiting-client` are Arbor Ledger additions.
- Reduced motion: no spin; the running arc pulses.
- Performance: an indeterminate `running` mark animates one SVG attribute per frame. Fine for a list of steps; do not put hundreds of running marks in a table.

## LatticeLoader

```tsx
import { LatticeLoader } from "@/components/vendor/reactbits/LatticeLoader";
```

The "bot is working" row: lattice, label, stopwatch. For example "Document Intelligence · reading invoice".

| Prop | Default | Notes |
| --- | --- | --- |
| `status` | `"working"` | `"done"` draws a check in the lattice, `"error"` a cross. |
| `label` / `doneLabel` / `errorLabel` | "Working" / "Done in" / "Failed after" | The timer follows the label: "Extracted 14 fields in 4.1s". |
| `elapsed` | none | Seconds. Pass it to show a stored duration; omit it for a live stopwatch that starts on mount. |
| `showTimer` | `true` | |
| `grid` / `pattern` / `shape` | `3` / `"orbit"` / `"round"` | 3x3: arrow, dots, orbit, ripple, snake, spiral. 4x4: orbit, snake, sweep, spin, rain, pulse. |
| `color` / `doneColor` / `errorColor` | `var(--accent)` / `var(--ok)` / `var(--danger)` | The label inherits the surrounding text colour. |
| `cellSize` / `gap` / `fontSize` | `6` / `2` / `13` | |
| `glow` | `false` | Leave off. |

```tsx
<LatticeLoader status={job.status} label={`${BOTS[job.bot].name} · reading invoice`}
  doneLabel="Extracted 14 fields in" errorLabel="Could not read page 2 after" />
```

- It is a `role="status"` region; the result is announced once.
- Reduced motion: the cells pulse together instead of chasing.
- Performance: CSS animations plus a 100 ms text timer. Cheap.

## ThoughtLine

```tsx
import { ThoughtLine } from "@/components/vendor/reactbits/ThoughtLine";
```

Header of a reasoning trace: "Thinking… 2.3s" while working, then it folds to "Checked 3 rules in 4.1s".

| Prop | Default | Notes |
| --- | --- | --- |
| `working` | `true` | Flip to `false` when the step finishes. |
| `label` / `doneLabel` | "Thinking…" / "Thought for" | `doneLabel` is followed by the timer. |
| `steps` | `[]` | Trace lines. The last one pulses while working. With steps the header becomes a toggle. |
| `collapseOnSettle` / `collapsible` | `true` / `true` | |
| `elapsed` | none | Seconds, for a stored trace. |
| `settleAfter` | `0` | Auto-settle after N seconds (demos). |
| `onSettle` | | `(seconds) => void`. Also fires on mount when `working` starts false. |
| `glyph` | `"dot"` | `"sparkle"`, `"none"`, or a node. |
| `glyphColor` / `color` | `var(--accent)` / inherits | |
| `fontSize` | `13` | |
| `shimmer`, `showTimer` | on, on | |

```tsx
<ThoughtLine working={!answer} label="Thinking…" doneLabel={`Checked ${rules.length} rules in`} steps={trace} />
```

- Reduced motion: no shimmer; the glyph breathes gently.
- Performance: a 100 ms text timer and one CSS animation while working.

## CallChip

```tsx
import { CallChip, type CallChipStatus } from "@/components/vendor/reactbits/CallChip";
```

A mono chip for one bot tool call (`execute_payment`, `review_proposal`, `submit_extraction`).

| Prop | Default | Notes |
| --- | --- | --- |
| `name` | required | Tool name. |
| `argument` | none | Short argument: "INV-20418", "ACH $8,450.00". |
| `status` | `"running"` | `idle`, `running`, `done`, `error`. |
| `durationMs` | none | Reported duration. Shown once the call is done or failed; required for a chip that mounts already finished (otherwise it shows a dash). |
| `expectedMs` | `2500` | How long the progress wash takes to reach 90%. |
| `onRetry` | | With `status="error"` the whole chip becomes a retry button. |
| `icon` | `"terminal"` | `"file"`, `"search"`, `"edit"`, or any node. |
| `size` | `28` | Height in px; type scales with it. |
| `showTimer` | `true` | |
| `progressColor` / `doneColor` / `errorColor` | `var(--accent)` / `var(--ok)` / `var(--danger)` | |
| `surfaceColor` / `borderColor` / `color` | `var(--well)` / `var(--line)` / `var(--ink)` | |

```tsx
<CallChip icon="file" name="submit_extraction" argument="INV-20418" status={call.status} durationMs={call.ms} />
```

- Performance: a running chip rewrites its timer text every animation frame. A handful is fine; for a long trace keep only live calls `running` and pass `durationMs` for the rest.
- Reduced motion: no shake, the timer updates every 100 ms.

## TearTicket

```tsx
import { TearTicket } from "@/components/vendor/reactbits/TearTicket";
```

Payment voucher (payee, amount, account ending, date) with a remittance stub that comes off once paid.

| Prop | Default | Notes |
| --- | --- | --- |
| `children` / `stub` | | Body and stub content. Each fills its area; pad it yourself (`p-4`). |
| `torn` | uncontrolled | Controlled. Flipping it to `true` drops the stub with physics; back to `false` restores it. |
| `interactive` | `true` | `false`: no drag, no focus, no dimming. Use it when payment state drives the tear. |
| `onTear` | | Fires when the user tears the stub (drag, or Enter / Space on the focused stub). Not fired for a state-driven tear. |
| `width` / `height` / `stubSize` | `460` / `250` / `150` | Pixels. The ticket scales down to fit a narrower parent. Voucher in a card: about `456 / 160 / 132`. |
| `holes` | `12` | About one per 18px of height. |
| `background` / `stubBackground` / `color` / `borderColor` | `var(--surface)` / same / `var(--ink)` / `var(--line-2)` | `stubBackground="var(--well)"` sets the stub apart. |
| `tornLabel` | "Stub torn off" | Announced to screen readers; use "Paid". |
| `tornOpacity` | `1` | Body opacity once torn. |
| `recenter`, `tilt`, `rotate` | off, off, `0` | Library flourishes, off for the product. |
| `orientation` | `"horizontal"` | `"vertical"` puts the stub at the bottom. |
| `disabled` | `false` | Dims the ticket. For "not interactive" use `interactive={false}` instead. |

```tsx
<TearTicket torn={payment.status === "settled"} interactive={false} width={456} height={160} stubSize={132}
  holes={9} tornLabel="Paid" stub={<RemittanceStub payment={payment} />}>
  <VoucherBody payment={payment} />
</TearTicket>
```

- Tearing by hand needs a swing, not a straight pull: drag the stub away and around its hinge. A short straight drag springs back.
- A thrown stub can fly outside the ticket for about half a second. Near the viewport edge, wrap the ticket in `overflow-clip` to avoid a flash of horizontal scroll.
- `image` (artwork in the body) still exists and has no default. Only pass local assets.
- Reduced motion: the stub disappears at once.
- Performance: rAF only while dragging or falling.

## SwipeToast

```tsx
import { SwipeToast } from "@/components/vendor/reactbits/SwipeToast";
```

The look of a toast: tone icon, title, description, optional action, and a fuse for the time left. It is one toast, not a queue: the toast provider owns the list and renders one `SwipeToast` per item.

| Prop | Default | Notes |
| --- | --- | --- |
| `title` | required | |
| `description` | none | |
| `tone` | `"neutral"` | `success` (ok), `error` (danger), `info`, `warning` (warn). Sets the icon and fuse colour. |
| `icon` | from tone | `null` removes it. |
| `duration` | `4000` | ms. `0` = stays until dismissed, no fuse. |
| `fuse` | `"bottom"` | `"top"`, `"none"`. |
| `onClose` | | `(reason)`: `timeout`, `swipe`, `action`, `close`, `escape`, `programmatic`. Remove the item from your list here. |
| `actionLabel` / `onAction` | | Small ink button; closes the toast. |
| `closeButton` | `false` | |
| `inline` | `false` | `false`: fixed, bottom right, z-index 1000. `true`: in flow, animates its own height (stack these in a column). |
| `open` | `true` | Set to `false` to close from outside. |
| `pauseOnHover`, `dismissible` | on, on | Focus inside the toast pauses the fuse too. |
| `width` | `356` | |
| `background` / `color` / `borderColor` / `fuseColor` | `var(--raised)` / `var(--ink)` / `var(--line-2)` / tone | |

```tsx
<SwipeToast inline tone="warning" title="Receipt needed" description="$148.00 on Nov 24 has no receipt."
  actionLabel="Upload" onAction={openUpload} onClose={() => dismiss(id)} />
```

- It is not portaled, so it keeps the theme of the `<ThemeScope>` it is rendered in. In fixed mode a transformed ancestor would become its containing block: render fixed toasts near the root of the scope.
- Swipe down to dismiss; Escape while focused.
- Reduced motion: fades instead of sliding.

## PromptBar

```tsx
import { PromptBar } from "@/components/vendor/reactbits/PromptBar";
```

Composer for the Ask Grok assistant panel. A field that grows with its text over a small toolbar.

| Prop | Default | Notes |
| --- | --- | --- |
| `value` / `onChange` | uncontrolled | Controlled when `value` is given. `defaultValue` for uncontrolled. |
| `onSubmit` | | `(text, detail)`. Enter sends, Shift+Enter adds a line. The field clears itself (in controlled mode through `onChange("")`). |
| `disabled` | `false` | |
| `placeholder` / `ariaLabel` | "Ask a question" / "Message" | |
| `busy` / `onStop` | `false` | While busy the send button becomes Stop and Enter does not send. |
| `hint` | none | Node at the left of the toolbar, e.g. "Enter to send". |
| `commands` | `[]` | Slash menu: `{ key, name: "/explain", description }`. Opens when the user types `/` at the start of a word. |
| `maxRows` | `5` | Then the field scrolls. |
| `width` / `radius` | `"100%"` / `var(--r-card)` | |
| `accentColor` / `accentTextColor` | `var(--btn-bg)` / `var(--btn-fg)` | Send button. |
| `background` / `color` / `borderColor` / `menuBackground` | `var(--surface)` / `var(--ink)` / `var(--line-2)` / `var(--raised)` | |

Off by default, rendered only when the prop is given (the product has none of these today):

| Prop | Turns on |
| --- | --- |
| `sources` (+ `onAttach`) | the + button, the @ menu, attachment chips |
| `models` (+ `defaultModel`) | model picker |
| `efforts` (+ `defaultEffort`, `onEffortChange`) | effort slider; at the top level a particle canvas runs behind the field |
| `onDictate` | microphone button. It only calls your callback and waits for the returned text; it never opens the microphone. |

```tsx
<PromptBar value={draft} onChange={setDraft} busy={pending} onStop={abort} disabled={locked}
  placeholder="Ask Grok about Cedar & Vine's books" ariaLabel="Ask Grok" commands={COMMANDS}
  hint="Enter to send" onSubmit={(text) => ask(text)} />
```

- Suggestion chips are not part of the component. Render buttons above it that call `setDraft(text)` (see the showcase).
- Menus open above the bar and are not portaled: leave room above, and do not put the bar inside `overflow-hidden` when you use `commands`.
- `sparkColor` is drawn on a canvas. It defaults to the theme accent through `useTokenColors()`; if you override it, pass a concrete colour, not `var(--x)`.
- Performance: with the default props there is no animation loop at all. The canvas only runs when `efforts` is set and the top level is selected.

## FuseButton

```tsx
import { FuseButton } from "@/components/vendor/reactbits/FuseButton";
```

An action that commits at once and then offers Undo while a fuse burns ("Mark done" on a setup step).

| Prop | Default | Notes |
| --- | --- | --- |
| `label` | required | |
| `undoLabel` / `doneLabel` | "Undo" / "Done" | |
| `onCommit` | | `(reason)`. With `commitOn="press"` (default) it fires on click; with `"fuseEnd"` only when the fuse runs out. |
| `onUndo` | | Revert here. |
| `undoWindow` | `4000` | ms. |
| `settle` | `"reset"` | `"stay"` ends on a non-interactive "Done". |
| `fuse` | `"outline"` | `"bottom"`, `"top"`. |
| `size` | `"md"` | 30 / 36 / 44px, same heights as the kit buttons. |
| `icon` | none | |
| `fuseColor` | `var(--warn)` | The undo window is the employee's move. |
| `background` / `color` / `borderColor` | `var(--surface)` / `var(--ink)` / `var(--line-2)` | |
| `radius` | `var(--r-ctl)` | |
| `pauseOnHover`, `onFuseEnd`, `onPhaseChange`, `disabled`, `type` | | |

```tsx
<FuseButton size="sm" label="Mark done" settle="stay"
  onCommit={() => setDone(step.id, true)} onUndo={() => setDone(step.id, false)} />
```

- With `commitOn="press"` the write has already happened when Undo shows: `onUndo` must really reverse it. For anything that cannot be reversed use `commitOn="fuseEnd"`, or a `HoldButton`.
- Keyboard: Enter / Space commits, focus moves to Undo, Escape undoes.
- Hover pauses the fuse only after the pointer has left the button once, so the click itself does not freeze it.
- Performance: one Web Animation while armed.

---

## What changed from upstream, in short

- `@hugeicons` replaced with `lucide-react`; all library greys, the purple, the orange and hard-coded shadows replaced with tokens.
- Demo defaults removed (`"Hold to delete"`, `"bash npm test"`, `"File archived"`, `"Archive"`, the PromptBar source / model / command lists).
- Added: StatusMark `blocked` / `waiting-employee` / `waiting-client`; SwipeToast `tone`; CallChip `durationMs`; TearTicket state-driven tear, `interactive`, `tornOpacity`, `tornLabel`; PromptBar `value` / `onChange` / `onSubmit` / `disabled` / `hint`.
- Fixed: HoldButton glow class that Tailwind could not see; ThoughtLine shimmer hiding the label; ThoughtLine reading two CSS variables it never set; PromptBar toolbar menus not opening on the first click; SwipeToast, SlideCommit, ThoughtLine and TearTicket rendering different markup on server and client.
- Each file's header comment lists its own changes.
