# Arbor Ledger design system

The client and employee portals share one appearance. The client home puts requests for the business owner first. The employee inbox leads with decisions waiting for the firm. Every workflow keeps its own history and supporting documents.

## Appearance and type

Both portals open in light mode. The account menu’s “Match system appearance” setting lets a user follow the device’s light or dark preference across both portals. Light mode uses a pale gray canvas and white grouped surfaces. Dark mode uses dark neutral surfaces. Both use hairline dividers. Source documents retain their paper appearance. The component gallery can also pin a specimen to a particular palette.

Use the system sans-serif stack with the bundled Geist face as fallback. Large page titles are 32–38 px. Section titles use 20–22 px, row headlines 15–17 px, body text 14–16 px and footnotes 12–13 px. Use sentence case, upright text and tabular figures for money. Write dates as the reader would say them and use the demo calendar for relative times.

Arbor green marks the primary action, active destination, selection and keyboard focus. Pair each workflow state with words and a small marker.

| Marker | Who acts |
| --- | --- |
| Green | The bots are working or a routine check passed |
| Orange | The firm needs to review something |
| Blue | The client needs to respond or authorize a payment |
| Red | Work is blocked pending verification or intervention |

## Navigation

Client navigation has five destinations. Home shows urgent requests, To-do holds decisions, Finances opens the books, Documents accepts uploads and sample invoices, and Connect brings messages, meetings, billing and accounts together. A tab bar sits at the bottom on phones.

The employee sidebar has Inbox, Workflows, Clients, Bots, Knowledge and Settings. Messages, search, notifications and the assistant sit in the toolbar. Search also opens with Command-K, Control-K or the slash key. On small screens a menu button opens the sidebar.

## Decisions and activity

List rows open a sheet with the request, the amount when applicable, and the available actions. A client can authorize or decline a payment, explain a charge or attach a missing document. An employee can review, correct, return, reject, sign off or publish according to the package. Additional confirmations record consequential choices. A bank change requires a phone-verification note and the last four digits of the verified account.

Use disclosures for evidence, policy references, chart details and past decisions. Keep the warning about a blocked payment or a failed check visible before confirmation. A workflow status line names the current step, with the stage list and audit trail available for inspection. Show the latest notification briefly and retain earlier events in activity history.

## Controls and accessibility

Use a large title and one short orientation line. Group related rows with a divider, and use segmented controls for views of the same data. Buttons and links have a visible focus ring. Dialogs trap keyboard focus, support Escape when safe and restore focus on dismissal. Give phone controls a 44 px target. Use brief transitions and honor reduced motion.

The public homepage uses an always-light paper canvas with green contour lines, two-line headline and framed employee inbox preview. React Bits provides the topography and headline, Magic UI the preview frame and run log, Uiverse the portal buttons and workflow selector, and the 21st.dev registry the navigation highlight. The preview uses the same bot avatars, status indicators and workflow stages as the portals. Both sign-in buttons honor the selected demo persona. Each workflow has a three-step explanation alongside an example run. The public visual treatment belongs to the homepage. Inside the portals, decisions and data take priority.

The workspace tokens and grouped-list styles live in `frontend/src/styles/workspace.css`. Shared controls live under `frontend/src/components/ui/`. The `/design` routes retain the vendor specimens.
