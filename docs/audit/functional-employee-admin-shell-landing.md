# Functional audit: employee-admin-shell (messages, firm admin, landing, both shells, provider, 404)

> Snapshot of the Dec 1, 2026 UI audit. The interface has changed in places since, and the screenshots and scripts
> this report cites were kept locally; they are not in the repository. Since this audit, for example, the timeout row
> (EA-16, EA-17) reads "Grok Bot timeout", accepts 5 to 3,600 seconds and saves with "Grok Bot timeout set to {n}
> seconds", and "How Grok Bot reaches Arbor Ledger" (EA-18) treats an empty Public base URL as the normal local setup.

Auditor: independent QA (did not build this). No repository file was edited.
Checklist: `tmp/checklists/employee-admin-shell.md`, ids EM-01..10, EA-01..41, LP-01..05, SH-01..14, SH-20..28, SH-30..44, NF-01..07 (101 numbered items).
Rules read: `docs/DESIGN_SYSTEM.md` section 10 (behaviour frozen, tokens only, plain type, accessible, look at 1440 and 390).
Environment: dev server http://localhost:3000 (Next 16.4.6, React StrictMode on in dev), private control plane `audit-employee-admin-shell` on http://127.0.0.1:8045 (BOT_DRIVER=sim, no API key). Code checked at the state of 15:17 (no file in scope changed during the audit, last mtime 15:17:01).

## How to reproduce

- Scenario runner (outside the repo): `cd eas && node run.mjs <scenario>.mjs --api http://127.0.0.1:8045`
  It opens Chrome headless with clipboard permission and downloads enabled, points the app at the private API (localStorage `arbor.apiBase`), prints what the scenario logs plus console errors / failed requests. Failure states are produced with Playwright route interception inside the scenario (no backend file was touched).
- Screenshots: `screenshots/audit/eas/*.png`
- Objective audits: `screenshots/audit/eas/obj/*.txt|json` (audit-page.mjs, widths 1440, 1024, 390).
- Seed states used: `message` (unread), `s1-review` (pending decision, fresh handoffs), `reset s1-done s4-auto s2-declined s3-authorize close-done message meeting` plus 60 harmless timeout saves (to exceed 300 audit events).

## Result

| | count |
|---|---|
| Numbered items | 101 |
| pass | 93 |
| fail | 0 |
| changed (works; label, place or flow differs) | 8 (EA-03, EA-20, EA-21, EA-22, SH-06, SH-09, SH-24, NF-03) |
| not testable | 0 |

No numbered control is dead or wrong. The defects found are in behaviour around the controls (layout at phone width, keyboard layering, copy) and four pre-existing mismatches carried over unchanged from the old interface.

### Findings (fails), all seen at least twice

| id | owner | severity | what | how it was seen |
|---|---|---|---|---|
| LP-hero-overflow | landing (or shared: vendor/magicui/border-beam.tsx) | minor | On a phone the landing page intermittently becomes 419-462 px wide and can be moved sideways by about 30 px: the 160 px square of the BorderBeam that travels round the hero preview frame (`components/landing/command-preview.tsx`, `<BorderBeam size={160}>`) sticks out past the right edge; the mask hides it visually but it still counts as scrollable overflow. | `s_lp3.mjs`: fresh 390 load `sw: 452`, owner `div.absolute.aspect-square.bg-linear-to-l`; `s_lp4.mjs` scrollWidth samples `[456,462,451,451,462,456,435,399,390,...]`, owner chain `... < div.relative.rounded-[16px].border < figure.relative < div.mx-auto.mt-14 < section.relative.isolate`; `s_lp5.mjs` (isMobile + touch) run 1 `scrollWidth=419 -> scrollX 29`, run 2 `scrollWidth=420 -> scrollX 30`; shots `lp-390-panned-1.png`, `lp-390-panned-2.png`; audit-page `/` @390 `overflow 1 {"where":"document","scrollWidth":462}`. |
| LP-persona-select-height | landing | minor | The "Sign in as someone else" selects on both portal cards are 22 px tall on phones (310x22) instead of the 32 px `h-8`: in the phone layout (`flex flex-col`) `flex-1` sets flex-basis, which overrides the height, so the text touches the border and the touch target is small. From `sm` (row layout) it is 32 px. | audit-page `/` @390 `[targets] 310x22 select#…ui-input.h-8` for both selects; `s_lp6.mjs` `select box … height 22 / computed height: 22px`; shot `lp-390-select.png`. |
| SH-search-over-modal | shell | minor | With a ConfirmDialog open (e.g. "Reset demo data?"), Ctrl/Cmd+K or "/" opens the search palette on top of it. Tab then pulls focus out of the palette into the dialog (the kit overlay's focus trap wins), and a single Escape closes both the palette and the dialog. | `s_mix1.mjs`: `'/' over modal -> palette: 1`, `Tab -> focus in palette: false · in modal: true`, `Escape #1: palette 0 · modal 0`; `s_mix2.mjs` run 1 and run 2: `after Tab focus={"inSearch":false} · after one Escape: palette=0 modal=0`; shot `mix-palette-over-modal.png`. |
| EM-unread-never-shown | employee-admin-messages (root cause shared with backend `GET /api/employee/messages`) | minor, pre-existing (same hook, call and backend as the old page) | The "{n} unread" header text and the unread marker on a thread row never appear with real data: the backend marks every thread read inside `GET /messages`, and the page issues two GETs within 1 ms on mount (StrictMode double effect in dev) plus a third ~350 ms later, so the response that is kept always says 0. The rendering path itself works (forced data shows "2 unread", title "2 unread", sr-only "unread", bold name). | `s_msg6.mjs` after seed `message`: responses `CL-001:1` then `CL-001:0` (1 ms later) then `CL-001:0`, header "All caught up"; repeated after the long seed chain: `CL-001:3` then `0`, header "All caught up"; `s_msg5.mjs` twice "All caught up", rows `unreadTitle: null`; control: `s_msg9.mjs` with unread forced → header "2 unread", marker title "2 unread", shot `msg-unread-forced.png`. |
| EA-10-http-url | employee-admin-messages | minor, pre-existing | The routine "POST to" field accepts `http://…` (no inline error, Save enabled) but the server refuses anything that is not https; the user gets an error toast "That didn't work · The routine's POST to URL must start with https://". The inline error text itself already says "https://". | `s_adm4.mjs` `http url: alert count= 0 · save disabled: false` then toast `That didn't work · The routine's POST to URL must start with https://`; `s_rep1.mjs` same with `http://example.invalid/hook`. |
| EA-16-timeout-min | employee-admin-messages | minor, pre-existing | Native timeout accepts 1-4 s (min=1, error copy "between 1 and 3,600") but the server only allows 5-3600, so 1-4 end in an error toast "The timeout must be between 5 and 3600 seconds". | `s_adm4.mjs` value 3 → toast `That didn't work · The timeout must be between 5 and 3600 seconds`; `s_rep1.mjs` value 4: no inline error, Save enabled, same toast. |
| EA-13-toast-wording | employee-admin-messages | minor | With no routine URL saved, "Send test webhook" pings the in-app runner; the inline result now says "The in-app runner accepted the test webhook" but the toast at the same moment says "…: Grok Bot accepted the test webhook" (two different statements for one event). | `s_adm4.mjs` Month-end Close: toast `…: Grok Bot accepted the test webhook`, line `The in-app runner accepted the test webhook · HTTP 200`; `s_rep1.mjs` same. |
| SH-search-footer-count | shell | minor | In the palette, typing a destination name lists it under "Go to" while the footer says "0 results". | `s_sh5.mjs` q=Firm: `Go to · Firm admin · 0 results`; `s_rep1.mjs` q=Messages: `Go to · Messages … footer: 0 results`. |
| SH-touch-targets | shell | minor | At 390 the client top-bar logo link and the 404 logo link ("Arbor Ledger home") are 120x22, under the 28 px minimum the audit uses. | audit-page `/client` @390 and `/nope` @390 `[targets] 120x22 "Arbor Ledger home"`; `s_lp6.mjs` boxes `height 22` for both. |

### Changes a user would notice (work correctly)

| id | owner | what changed |
|---|---|---|
| SH-24 | shell | Search is now a centred command palette (cmdk) opened by a trigger button, Ctrl/Cmd+K or "/"; focusing the bar no longer opens a dropdown; an empty query offers the seven destinations as "Go to"; Escape returns focus to the trigger instead of blurring; the input id is no longer `employee-global-search` (nothing in the code referenced it). Intended by DESIGN_SYSTEM §8. |
| SH-06 | shell | The AI mode chip (link to /employee/admin) moved from the top bar into the rail's status rows; below `lg` it is only visible after opening the menu. The rail's info card ("Employee portal", firm name, "Current period …") became Period / AI mode / Date rows; the firm name is now only the logo's tooltip. |
| SH-09 | shell | Client portal has no sidebar any more (DESIGN_SYSTEM §5): top navigation from `md`, a bottom tab bar on phones, so SH-01/02/03 (menu button, backdrop, Close menu) exist only in the employee portal. The "Your controller" card with "Message" moved into the avatar account menu; date and AI mode appear in the bar only from lg/xl, otherwise in the account menu. |
| EA-03 | employee-admin-messages | "Who is driving the bots" card is now "Driver preference", placed after Grok API and Grok Bot routines; its "Running on …" readout became the "Running bot work now" summary at the top of Integrations. |
| EA-20/21/22 | employee-admin-messages | Tools URL, MCP server URL, Local runner URL (copy), bot token (reveal + copy) moved from "How Grok Bot reaches Arbor Ledger" into "Grok Bot routines → What Grok Bot calls back"; a Brief URL row was added. |
| Audit table | employee-admin-messages | Columns are now Time, Actor, Kind, Action (title + tool + detail in one truncated cell, full text in the tooltip), Target (client link + workflow link), Guardrail; Kind is plain text. The CSV export is unchanged. |

## Per-item table

### Messages `/employee/messages`

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| EM-01 | ErrorState retry | page body when GET /messages fails | pass | `s_msg7.mjs`: 500 injected → "Something went wrong loading this / Injected failure for QA / Try again"; click → "after retry rows: 3"; shot `msg-error.png`. |
| EM-02 | "Open clients" in "No client threads yet" | empty frame | pass | `s_msg7.mjs`: `[]` injected → "No client threads yet" + description; href `/employee/clients`; click → `http://localhost:3000/employee/clients`; shot `msg-empty.png`. |
| EM-03 | "Find a client" search (aria-label "Find a client thread") | top of the thread list | pass | `s_msg1.mjs` no match → `No client matches / Nothing matches "zzzz-nope". Try the client or owner name.`; `s_msg8.mjs` 'Bell', 'Ypsilanti, MI', 'Heating', 'HVAC', 'huron' → `["Huron Valley HVAC"]`; cleared → 3 rows. |
| EM-04 | thread row button | thread list rows | pass (unread marker only with forced data, see EM-unread-never-shown) | `s_msg1.mjs` click third → URL `#CL-003`, region "Thread with Northside Dental Studio", `aria-current=true`; reload keeps `#CL-003`; preview "You:", "Maya:", "Client Relations bot:" correct; `s_msg4.mjs` location.hash and history back switch threads, unknown hash → first thread; `s_msg8.mjs` Tab reaches rows, Enter opens `#CL-002`, focus ring 2px; `s_msg9.mjs` forced unread → title "2 unread", sr-only "unread", name weight 600. Avatar initials no longer shown (look only). |
| EM-05 | "Back to all threads" (lg:hidden) | thread pane header on phones | pass | `s_msg3.mjs` 390: list first; select → thread only; Back → list only; `s_msg4.mjs` fresh deep link `#CL-003` at 390 opens straight into the thread, reload keeps it; 1024 shows both panes; shots `msg-390-list.png`, `msg-390-deeplink-fresh.png`. |
| EM-06 | client name link + HealthChip | thread pane header | pass | `s_msg1.mjs` href `/employee/clients/CL-003`, "Healthy"; `s_msg8.mjs` Tab order includes `A:Huron Valley HVAC`. |
| EM-07 | owner mailto link | thread pane header ("Owner … · industry · email") | pass | `s_msg1.mjs` `mailto:elena@northsidedental.example`, line "Owner Dr. Elena Park · Dental practice · elena@…". |
| EM-08 | "Draft with Grok" | thread pane header | pass | `s_msg3.mjs`: panel opens, input value "Draft a reply to Maya Okafor at Kerrytown Coffee Roasters about ", focused, caret at end, 0 messages (not sent), Ask Grok `aria-pressed=true`; shot `msg-draft-with-grok.png`. Icon is a marker instead of Sparkles (look). |
| EM-09 | "Open client" | thread pane header (now secondary) | pass | `s_msg1.mjs` href `/employee/clients/CL-003`; `s_msg8.mjs` tab stop "Open client". |
| EM-10 | composer (textarea + Send) | bottom of the thread pane | pass | `s_msg2.mjs`: Send disabled when blank, blank Enter sends nothing; Shift+Enter newline ("Line one\nLine two…"); Enter → toast "Message sent to Huron Valley HVAC", server count 1 → 2 (MSG-00008, from Jordan Reyes), draft cleared, focus back in textarea, row moved first with "You:"; double-click Send → 1 message; placeholder "Message Elena at Northside Dental Studio" (Dr. stripped); `s_msg7.mjs` POST 500 → toast "Message not sent · Injected send failure", draft kept; footer note present. Shot `msg-after-send.png`. |

Page header: "All caught up" when nothing is unread (pass); "{n} unread" renders with forced data (`s_msg9.mjs`) but never with real data (finding EM-unread-never-shown). Loading skeleton `aria-label="Loading messages"` present in code. Page does not scroll: 390 `mainScrollH 796 = clientH 796`. Objective audit 1440/1024/390: 0 issues.

### Firm admin `/employee/admin`

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| EA-01 | Tabs "Firm admin sections" | under the page header | pass | `s_adm1.mjs`: clicks write `#demo`, `#audit`, `#team`, `#integrations`; ArrowRight/End/wrap/ArrowLeft/Home change tab and focus; fresh loads `#demo`, `#audit`, `#team` open those tabs; `#bogus` and no hash → Integrations; panel `role=tabpanel` labelled by the tab. Tab icons removed (look). |
| EA-02 | Integrations ErrorState retry | Integrations tab | pass | `s_adm8.mjs` GET 500 → "Something went wrong loading this · Injected integrations failure · Try again" → retry → driver status rendered. |
| EA-03 | driver choice (group "Bot driver", 4 aria-pressed buttons) | "Driver preference" section, after Grok Bot routines | changed (moved and renamed; works) | `s_adm2.mjs`: options Auto / Grok Bot routines / Grok API / Simulation (Selected sr-only); clicking the selected one → 0 POSTs; Auto with delayed save → all four disabled, spinner on Auto; toast "Driver set to Auto", server `auto`, POST `{"driver":"auto"}`; hint "Auto picks the best driver… resolves to Simulated (no API key)"; Grok API without key → warning "Grok API is selected, but it is not available yet"; restored Simulation. Shot `adm-driver-api-warning.png`. |
| EA-04 | "Model" input | Grok API section | pass | `s_adm2.mjs` value/placeholder grok-4.7, Save disabled initially; emptied → "Enter a model name", aria-invalid, Save disabled; changed → Save → toast "Grok model updated", server grok-4.7-qa, Save disabled again. |
| EA-05 | "API key" (password, xai-..., new-password) | Grok API section (now first row, with a show/hide toggle) | pass | `s_adm2.mjs` type password, placeholder "xai-...", autocomplete new-password; hint "Stored on the server only…" then "A key is saved and never shown again…" after save; field cleared after save. |
| EA-06 | "Save" (sends only changed fields) | Grok API footer | pass | `s_adm3.mjs` POST bodies: key+model `{"xai_api_key":"xai-qa-fake-1","xai_model":"grok-4.7-x"}` → "Grok API key and model saved"; model only `{"xai_model":"grok-4.7"}` → "Grok model updated"; key only `{"xai_api_key":"xai-qa-fake-2"}` → "Grok API key saved"; Enter in key field submits; double-click Save → 1 POST; empty form → 0 POSTs. |
| EA-07 | "Test Grok API" | Grok API footer | pass | `s_adm3.mjs` (test endpoint mocked, no external call): ok → toast "Grok API responded", line "Grok API is reachable · HTTP 200 · 412 ms"; 401 → toast alert "Grok API test failed · Grok API HTTP 401: invalid key", line explains "Grok refused the key…"; 500 → toast "The test could not run · Injected 500"; real no-key test → toast "Grok API test failed · XAI_API_KEY is not configured", line "No API key is saved…". |
| EA-08 | "Dismiss test result" | inside the test result line | pass | `s_adm2.mjs` after dismiss: 0 result lines. |
| EA-09 | "Remove key" → ConfirmDialog | Grok API footer (only when configured) | pass | `s_adm2.mjs` dialog "Remove the Grok API key? · In-app Grok orchestration… · Cancel · Remove key", focus on Cancel; Escape → closed, still configured; Cancel → closed; confirm → POST `{"xai_api_key":""}`, toast "Grok API key removed", configured false, button gone. Shot `adm-remove-key-dialog.png`. |
| EA-10 | "POST to (routine webhook URL)" | Grok Bot routines → each routine → Webhook row | pass (see finding EA-10-http-url) | `s_adm4.mjs` "not a url" → `Paste the full https:// address shown as "POST to" on the routine.`, aria-invalid, Save disabled; https save → placeholder "Saved (127.0.0.1:9). Paste a new URL to replace it". |
| EA-11 | routine "Key" | same row | pass | `s_adm4.mjs` password, "Routine key" → after save "Saved. Enter to replace", header "Key set". |
| EA-12 | routine "Save" | routine footer | pass | `s_adm4.mjs` URL only POST `{"routines":[{"key":"ap_invoice","webhook_url":"https://127.0.0.1:9/hook"}]}`, key only `{"…","webhook_key":"qa-routine-key"}`, toast "Bill to Pay (invoice -> … -> learning) routine saved", server `set:true, host 127.0.0.1:9`, inputs cleared, section badge "1 of 2 connected". |
| EA-13 | "Send test webhook" | routine footer | pass (see finding EA-13-toast-wording) | `s_adm4.mjs` closed port → toast alert "…: test webhook failed · Grok Bot routine (127.0.0.1:9): ConnectError…", line "The test webhook failed · 30 ms · Nothing answered at 127.0.0.1:9…", delivery "Last attempt · No response"; no URL → toast "…: Grok Bot accepted the test webhook", line "The in-app runner accepted the test webhook · HTTP 200". Shot `adm-routine-test-fail.png`. |
| EA-14 | dismiss routine test result | test result line | pass | `s_adm4.mjs` "after dismiss test lines: 0". |
| EA-15 | "Disconnect" → ConfirmDialog | routine footer (only when URL or key saved) | pass | `s_adm4.mjs` dialog "Disconnect the Bill to Pay routine? · The saved webhook URL and key are removed…"; Escape keeps it set; confirm → POST `{"webhook_url":"","webhook_key":""}`, toast "… routine disconnected", server set false/key false, button gone; `s_mix3.mjs` double-click confirm → 1 POST. Title now uses the short routine name (old used the full label). |
| EA-16 | "Native timeout (seconds)" | Grok Bot routines, last row | pass (see finding EA-16-timeout-min) | `s_adm4.mjs` min 1 max 3600 step 1; 0, 3601, 1.5, "" → "Enter a whole number of seconds between 1 and 3,600.", Save disabled. |
| EA-17 | timeout "Save" | same row | pass | `s_adm4.mjs` 60 → toast "Native timeout set to 60 seconds", POST `{"native_timeout_seconds":60}`, server 60; Enter submits 45 → "Native timeout set to 45 seconds". |
| EA-18 | "Public base URL" | "How Grok Bot reaches Arbor Ledger" | pass | `s_adm4.mjs` ftp → "Enter a full URL starting with https://", Save disabled; trailing slashes trimmed; same URL with slash → Save disabled; hint with `cloudflared tunnel --url http://localhost:8000`. |
| EA-19 | public URL "Save" | same row | pass | `s_adm4.mjs` → POST `{"public_base_url":"https://qa-tunnel.example.com"}`, toast "Public base URL saved", badge "Public URL set", call-back URLs rebuilt on it; empty → "Public base URL cleared", server null. |
| EA-20 | copy Tools URL / MCP URL / Local runner URL | Grok Bot routines → "What Grok Bot calls back" (moved; Brief URL added) | changed (moved; works) | `s_adm4.mjs` each copy: clipboard equals shown value, button label → "Copied". |
| EA-21 | "Reveal bot token" / "Hide bot token" | "What Grok Bot calls back" → Bot token row (moved) | changed (moved; works) | `s_adm4.mjs` aria-pressed false → true, shows full token, label "Hide bot token"; hide → preview "arb_X9...0EK". |
| EA-22 | copy bot token | same row (moved) | changed (moved; works) | `s_adm4.mjs` "token copied while hidden equals full token: true". |
| EA-23 | "View bot templates in AI Workforce" | Setup guide (side column on wide screens) | pass | `s_adm4.mjs` href `/employee/workforce`, click → `/employee/workforce`. |
| EA-24 | "Reset demo data" → ConfirmDialog | Demo controls → Demo data | pass | `s_adm5.mjs` dialog "Reset demo data? · Restores the fictional dataset… · Cancel · Reset demo data", focus Cancel, Escape closes; confirm → toast "Demo data restored", status "Demo data restored. Reloading…", page reloaded (2 navigations), QA messages gone; `s_mix3.mjs` double-click confirm → 1 reset request. Button is now secondary (dialog still danger). |
| EA-25 | copy workbook path | Demo controls → Excel workbook | pass | `s_adm5.mjs` clipboard equals `…/audit-employee-admin-shell/data/arbor_ledger.xlsx`. |
| EA-26 | "Download the Excel workbook" | same row | pass | `s_adm5.mjs` download event `arbor_ledger.xlsx`, 246,837 bytes, page stays on `#demo`. |
| EA-27 | Switch "Pause all bots" | Demo controls → Emergency pause | pass | `s_adm5.mjs` on → toast "Emergency pause is on. No bot starts new work.", server paused, header "Bots paused", top-bar chip appears, description "On: queued tasks stay queued…"; Space → "Bots resumed", chip gone. Shot `adm-demo-paused.png`. |
| EA-28 | Select "Kind" | Audit log filter row | pass | `s_adm6.mjs` 13 options; handoff → GET `/admin/audit?limit=300&kind=handoff`, 16 rows, all Handoff. |
| EA-29 | Select "Client" | Audit log filter row | pass | `s_adm6.mjs` 4 options after load; CL-002 → GET `…&client_id=CL-002`, empty state. |
| EA-30 | text filter | Audit log filter row | pass | `s_adm6.mjs` "cash_operations" → 16 rows, status "16 of 126 events"; placeholder "Title, detail, actor or tool". |
| EA-31 | "Clear" | Audit log filter row | pass | `s_adm6.mjs` disabled when nothing set; enabled with text; click resets query, 100 rows, disabled again. |
| EA-32 | "Export CSV" | Audit trail section header | pass | `s_adm6.mjs` file `arbor-ledger-audit-log-2026-11-30.csv`, header row exact, 16 data rows = filtered rows, toast "Exported 16 audit events"; disabled with 0 rows; `s_adm9.mjs` exports all 300 filtered rows while 200 are visible. |
| EA-33 | "Try again" in the client-list note | under the filters | pass | `s_adm6.mjs` clients 500 → "The client list could not be loaded, so the client filter is unavailable. Try again" → click → 4 options, note gone. |
| EA-34 | "Clear filters" (empty filtered state) | table body | pass | `s_adm6.mjs` visible on "No events match these filters"; click → kind "", client "", 100 rows. |
| EA-35 | client link | "Target" column | pass | `s_adm6.mjs` `/employee/clients/CL-001` "Kerrytown Coffee Roasters" → navigates; "Firm" shown when no client (61 rows after the long seed). |
| EA-36 | workflow link | "Target" column (mono ref) | pass | `s_adm6.mjs` `/employee/workflows/WF-2016` → navigates. |
| EA-37 | "Show {n} more" | under the table | pass | `s_adm6.mjs` "Show 26 more" → 126 rows; `s_adm9.mjs` "Showing 100 of 300", "Show 100 more" → 200. Status "300 events (latest 300)". |
| EA-38 | "Show all" | under the table | pass | `s_adm6.mjs` → 126 rows; changing the filter resets to 100. |
| EA-39 | Team ErrorState retry | Team tab | pass | `s_adm7.mjs` users 500 → "Something went wrong loading this · Injected users failure" → retry → 6 rows. |
| EA-40 | email mailto | Team table | pass | `s_adm7.mjs` 6 links, `mailto:jordan.reyes@arborledger.example`. |
| EA-41 | "Works for" link | Team table | pass | `s_adm7.mjs` 3 links, `/employee/clients/CL-003` "Northside Dental Studio / CL-003" → navigates; staff first then names; "You" on U-001; "3 staff · 3 client users". |

Header: eyebrow firm name, "Firm admin", "Bots paused" when paused (pass, `s_adm5.mjs`), AI mode badge (pass). Objective audit: Integrations, Demo, Audit, Team 0 issues at 1440/1024; at 390 only link heights in tables (Audit client link 140x20, Team email 225x20).

### Landing `/`

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| LP-01 | API status | top bar, right | pass | `s_lp1.mjs` ready "AI mode · Simulated (no API key)", title "AI mode: Simulated (no API key)"; API down → button "API offline - start the backend", title "Cannot reach the Arbor Ledger API. Click to retry now.", click retries; auto retry after 5 s → ready; slow meta → "Connecting" + 2 persona skeletons. Shot `lp-offline.png`. |
| LP-02 | "Enter as {first name}" (client card) | client portal card | pass | `s_lp1.mjs` Elena chosen → "Enter as Elena" → login `{"role":"client","user_id":"U-006"}` → `/client` "Good afternoon, Elena"; login 500 → alert "Injected login failure" under the card, button enabled again; `s_lp8.mjs` meta down → "Enter the client portal" → login `user_id: null` → `/client` as Maya. |
| LP-03 | "Enter as {first name}" (employee card) | employee portal card | pass | `s_lp1.mjs` Priya → double-click → "Signing in" (aria-busy), other enter buttons, hero buttons and select disabled, exactly 1 login `{"role":"employee","user_id":"U-003"}` → rail shows Priya Shah. |
| LP-04 | client "Sign in as someone else" | client card | pass (phone height: finding LP-persona-select-height) | `s_lp1.mjs` 3 options "Name - Title", label linked; change updates avatar, name, title and button. |
| LP-05 | employee "Sign in as someone else" | employee card | pass (same finding) | `s_lp1.mjs` 3 options; Priya selected → "PS · Priya Shah · Client Lead · Enter as Priya". |

Also checked (new controls, not in the checklist): hero "Open the employee portal" / "Open the client portal" sign in as the persona chosen in the card (`s_lp1.mjs` login body `U-003`) and show their own login error (`hero login error: Injected login failure`); top bar and footer "Client portal" / "Employee portal" links navigate (`s_lp7.mjs`); "How it works" segmented switch changes the flow and caption, arrow keys work (`s_lp7.mjs`); footer "AI mode unknown - API offline" when offline. Demo date moved from the top bar into the hero line (still with its title). Objective audit: contrast hits at all widths are text not yet revealed by the scroll fade-in (ratio 1, colour equals background), not real; 390 overflow and the select height are the findings above.

### Shells, provider, search, notifications, Ask Grok

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| SH-01 | sidebar backdrop click | employee portal below lg | pass | `s_sh2.mjs` 390: open → visible x=0; backdrop click → hidden x=-272. Client portal has no sidebar (see SH-09 change). |
| SH-02 | "Close menu" | employee slide-over, top right | pass | `s_sh2.mjs` → hidden. Escape also closes (new). |
| SH-03 | "Open menu" (aria-expanded) | employee top bar below lg | pass | `s_sh2.mjs` expanded false → true; hidden at 1024 (lg). Shot `sh-390-menu-open.png`. |
| SH-04 | logo link → /employee | top of the rail | pass | `s_sh1.mjs` aria-label "Arbor Ledger home", title "Arbor Ledger" (firm name), click → `/employee`; `s_sh2.mjs` closes the slide-over. |
| SH-05 | 7 nav links + Workflows count | rail, grouped Operate / Fleet / Firm | pass | `s_sh1.mjs` all 7 navigate, `aria-current=page` on the active one, nested `/employee/workflows/WF-2016` → Workflows, `/employee/clients/CL-001` → Clients, main scroll resets 900 → 0 on route change; `s_sh3.mjs` count "1" with sr-only "pending decisions"; `s_sh2.mjs` link closes the slide-over. |
| SH-06 | AI mode chip → /employee/admin | rail status rows (moved from top bar) | changed (moved; works) | `s_sh1.mjs` title "AI mode: Simulated (no API key) - deterministic offline simulation, no Grok calls. Open integrations.", click → `/employee/admin`; `s_sh2.mjs` not in the top bar at 390. |
| SH-07 | "Bots paused" chip | employee top bar while paused | pass | `s_adm5.mjs` appears with title "Emergency pause is on - no bot starts new work. Open AI Workforce to resume.", click → `/employee/workforce`, gone after resume. |
| SH-08 | client logo link → /client | client top bar | pass | `s_sh7.mjs` href `/client`, click → `/client`. |
| SH-09 | "Message" (your controller) | client avatar account menu (moved from the sidebar) | changed (moved; works) | `s_sh7.mjs` menu "Your controller · JR · Jordan Reyes · Controller · Message", click → `/client/connect`, menu closed. |
| SH-10 | account menu trigger | employee rail foot; client avatar | pass | `s_sh1.mjs` aria-haspopup menu, aria-expanded false/true, opens above the trigger, Escape closes and focus returns, outside click closes, no arrow roving (as before); `s_sh7.mjs` client avatar label "Maya Okafor, Owner, Kerrytown Coffee Roasters". |
| SH-11 | "Open {other} portal · new tab" | account menu | pass | `s_sh1.mjs` target _blank rel noopener → new tab `/client` "Good afternoon, Maya"; `s_sh7.mjs` → new tab `/employee` "Command Center". |
| SH-12 | "Back to start" | account menu | pass | `s_sh1.mjs` → `/`. |
| SH-13 | "Sign out" | account menu | pass | `s_sh1.mjs` employee: sessions `{e:true,c:true}` → `/` with `{e:false,c:true}`; `s_sh7.mjs` client: → `{e:true,c:false}`. |
| SH-14 | compact logo (phones) | merged into the one client logo link | pass | same link at every width, aria-label "Arbor Ledger home" → `/client`. |
| SH-20 | notifications bell | top bar of both portals | pass | `s_sh3.mjs` "Bot handoffs (new activity)" + dot before opening, aria-haspopup dialog, expanded true, storage key `arbor.notifications.employee.U-001` written, 12 "New ·" marks, after close label "Bot handoffs" and no dot, reopen 0 "New"; Escape and outside click close; `s_sh7.mjs` client "Recent activity (new activity)", "Latest 8". Shot `sh-bell-open.png`. |
| SH-21 | bell ErrorState retry | bell dropdown | pass | `s_sh5.mjs` handoffs 500 → "Something went wrong loading this · Injected handoffs failure · Try again" → 12 items, dropdown stays open. |
| SH-22 | notification item link | bell dropdown | pass | `s_sh3.mjs` → `/employee/workflows/WF-2017`, dropdown closed; `s_sh7.mjs` client items → `/client/documents` (workflow events). |
| SH-23 | footer link | bell dropdown | pass | `s_sh3.mjs` "Open the live handoff feed" → `/employee/workforce`, closed; client footer "See everything on Home" → `/client`. |
| SH-24 | search field | trigger button in the command bar + command palette dialog | changed (flow; works) | `s_sh4.mjs` trigger label "Search clients, workflows, documents, bills, vendors and rules", aria-keyshortcuts "Control+K Meta+K /"; palette input role combobox, aria-expanded, labelled, focused on open; empty → "Go to" 7 destinations. Shot `sh-search-empty.png`. |
| SH-25 | Ctrl/Cmd+K and "/" | anywhere in the employee portal | pass (see finding SH-search-over-modal) | `s_sh4.mjs` "/" from the page opens with the kept query selected `[0,3,'abc']`; Ctrl+K and Meta+K open; "/" typed in the message composer stays text ("a/b"). |
| SH-26 | "Clear search" | palette input row | pass | `s_sh4.mjs` value "" and input refocused, button hidden when empty. |
| SH-27 | search error "Try again" | palette | pass | `s_sh5.mjs` 500 → "Search is unavailable · Injected search failure · Try again" → 10 options. Shot `sh-search-error.png`. |
| SH-28 | result option | palette, grouped Clients / Workflows / Documents / Bills / Vendors / Rules | pass | `s_sh4.mjs` 1 char → "Search the whole firm…"; 2 chars → "Searching for…" then groups; ArrowDown/ArrowUp wrap (`aria-selected`); Enter → `/employee/clients/CL-001`, palette closed, query cleared; click → `/employee/clients/CL-002`; no match → "No results · Nothing matches "zzqqxx"…"; footer "1 result"; Tab stays in the palette; outside click closes; `s_sh5.mjs` double Enter → one navigation. |
| SH-30 | "Ask Grok" (aria-pressed) | top bar of both portals | pass | `s_sh6.mjs` pressed false → true, toggles closed. |
| SH-31 | Grok backdrop click | below xl | pass | `s_sh6.mjs` 1024: panel 416 px wide, backdrop click closes. Shot `sh-grok-1024.png`. |
| SH-32 | Escape inside the panel | Grok panel | pass | `s_sh6.mjs` Escape closes, pressed false; conversation (16 items) survives navigation and reopen. |
| SH-33 | "New chat" | Grok panel header | pass | `s_sh6.mjs` disabled when empty, title "Start a new conversation"; enabled while pending; clears to the empty state, input focused, a late reply (3 s delayed) is dropped; `s_sh10.mjs` enabled once text is typed. |
| SH-34 | "Close Grok" | Grok panel header | pass | `s_sh6.mjs` closes. |
| SH-35 | starter questions | Grok empty state | pass | `s_sh6.mjs` employee starters (4), sent immediately with `"page":"/employee/messages","client_id":null`; on `/employee/clients/CL-001` the four client starters, `"client_id":"CL-001"`; `s_sh7.mjs` client starters and persona. |
| SH-36 | suggestion chips | under the last reply | pass | `s_sh6.mjs` 3 suggestions, click sends; hidden while an error shows. |
| SH-37 | error "Try again" | Grok conversation | pass | `s_sh6.mjs` 500 → "Grok could not answer that · Injected chat failure · Try again" → reply, alert gone. |
| SH-38 | composer textarea `#grok-input-{portal}` | Grok panel bottom | pass (IME composition guard checked by reading the code only) | `s_sh6.mjs` label "Message Grok", Shift+Enter newline, grows to 168 px max, Enter sends and clears, empty Enter sends nothing; `s_sh10.mjs` textarea not disabled while pending, Enter during pending sends nothing and keeps the text. |
| SH-39 | "Send message" | composer | pass | `s_sh6.mjs` disabled when blank; `s_sh10.mjs` disabled while pending with text; "Thinking…" status `aria-label="Grok is thinking"`. Shot `sh-grok-pending.png`. |
| SH-40 | copy API address | boot error | pass | `s_sh8.mjs` clipboard `http://127.0.0.1:8045`. Shot `sh-boot-error.png`. |
| SH-41 | copy start command | boot error | pass | `s_sh8.mjs` clipboard `cd backend && uv run uvicorn app.main:app --port 8000`. |
| SH-42 | "Retry" | boot error | pass | `s_sh8.mjs` retry re-attempts (still down → same page); API back → portal boots by itself after 3.8 s (5 s interval). |
| SH-43 | "Back to start" | boot error | pass | `s_sh8.mjs` client boot error → `/`. |
| SH-44 | "Dismiss notification" | each toast | pass | `s_sh8.mjs` toast stays 5.5 s while hovered, dismiss removes it, auto-dismiss without hover, 3 identical toasts → 1 on screen. |

Provider behaviour also checked: boot screen "Opening the employee portal…" (`s_sh8.mjs`, shot `sh-boot-screen.png`); sign-in failure variant "The portal couldn't start" with the message box, recovers after the fix (`sh-boot-signin-failed.png`); session watching: another tab signs in as Priya, this tab follows within ~1 s (`s_sh9.mjs`); live subtle toast after reset ("We asked you for a missing receipt"); client tab bar on phones with To-do count and `aria-current` (`s_sh7.mjs`, shot `sh-client-390.png`). Objective audit of both shells with account menus, bell, palette and Grok open: 0 overflow, 0 contrast, 0 a11y (only the logo-link height finding).

### Error boundary and 404

| id | control | where it is now | result | evidence |
|---|---|---|---|---|
| NF-01 | "Back to Command Center" / "Back to Home" | route error page | pass | `s_nf1.mjs` crash injected (`[{"client":null}]`) → "This page hit a problem…", shell and Ask Grok still usable; employee link → `/employee` "Command Center"; client crash on Documents (`[null]`) → "Back to Home" → `/client`. Shots `nf-route-error.png`, `nf-client-route-error.png`. |
| NF-02 | "Try again" | route error page | pass | `s_nf1.mjs` after fixing the data → "Messages", 3 threads. |
| NF-03 | ErrorState's own "Try again" in the card | removed: one "Try again" plus a ruled "The page could not be displayed" + message | changed (duplicate button removed) | `s_nf1.mjs` controls `["BUTTON:Try again","A:Back to Command Center"]`. |
| NF-04 | logo link → / | 404 header | pass | `s_nf1.mjs` aria-label "Arbor Ledger home" → `/`. Shot `nf-404.png`. |
| NF-05 | "Client portal" link | 404 list | pass | → `/client`. |
| NF-06 | "Employee portal" link | 404 list | pass | → `/employee`. |
| NF-07 | "Back to the landing page" | 404 | pass | → `/`; `/nope` and `/employee/nope/deeper` console theme, `/client/nope` paper theme, status 404. |

## Careless-user checks

- Double-click: message Send (1 message), Grok API Save (1 POST), landing Enter (1 sign-in), Reset confirm (1 reset), Disconnect confirm (1 POST), search result double Enter (1 navigation): all safe.
- Escape: Remove key, Disconnect, Reset dialogs, palette, bell, account menu, slide-over and Grok panel all close on Escape; Escape with the palette over a dialog closes both (finding).
- Empty submits: composer, Grok composer, Grok API Save, routine Save, timeout, public URL: blocked with a disabled button or an inline error.
- Keyboard: admin tabs arrows/Home/End, thread rows Tab + Enter, switch with Space, palette arrows + Enter, Tab trapped in the palette, menus close on Escape with focus restored.
- Deep links with a hash, fresh load and reload: `/employee/messages#CL-003` (desktop and phone), `/employee/admin#demo|#audit|#team|#bogus`.
