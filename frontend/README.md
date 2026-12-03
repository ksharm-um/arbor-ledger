# Arbor Ledger portals

The landing page (`/`), the client portal (`/client`) and the employee portal (`/employee`), built with Next.js 16,
React 19 and Tailwind 4. Every page loads its data live from the control plane in `../backend`, so start that first.
The full setup is in [../SETUP.md](../SETUP.md).

## Run it

The quickest way is `./dev.sh` from the repository root. It starts the backend on port 8000 and the portals on
http://localhost:3000.

To run the two by hand, use two terminals:

```bash
# 1. the control plane
cd backend && uv sync && PORT=8000 uv run uvicorn app.main:app --port 8000

# 2. the portals
cd frontend && npm install && NEXT_PUBLIC_API_URL=http://localhost:8000 npm run dev
```

`NEXT_PUBLIC_API_URL` is the backend address the portals call (default `http://localhost:8000`). If the backend is not
running, the portals open on a "We can't reach the Arbor Ledger API" page that shows the command to start it.

## Where things are

- `src/app`: the routes. `page.tsx` is the landing page, `client/` and `employee/` are the two portals, and `design/`
  is a live reference of the components in both themes.
- `src/components`: `ui` (the kit), `fx` and `domain` (shared building blocks), `shell`, `providers`, the page parts
  for `client` and `employee`, `landing`, and `vendor` (components from React Bits, Magic UI, 21st.dev and Uiverse).
- `src/lib`: the API client and its types, formatting (including the demo clock), hooks and themes.
- The design system: [../docs/DESIGN_SYSTEM.md](../docs/DESIGN_SYSTEM.md).

## Checks

```bash
npx tsc --noEmit
npm run lint
```
