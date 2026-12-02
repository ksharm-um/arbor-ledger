#!/usr/bin/env bash
# Start the Arbor Ledger control plane (FastAPI, :8000) and both portals (Next.js, :3000).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

command -v uv >/dev/null || { echo "uv is required: https://docs.astral.sh/uv/"; exit 1; }
command -v npm >/dev/null || { echo "Node.js / npm is required"; exit 1; }

(cd "$ROOT/backend" && uv sync --quiet)
[ -d "$ROOT/frontend/node_modules" ] || (cd "$ROOT/frontend" && npm install)

cleanup() { kill 0 2>/dev/null || true; }
trap cleanup EXIT INT TERM

(cd "$ROOT/backend" && uv run uvicorn app.main:app --port "${PORT:-8000}") &
(cd "$ROOT/frontend" && NEXT_PUBLIC_API_URL="http://localhost:${PORT:-8000}" npm run dev) &

echo ""
echo "  Client portal    http://localhost:3000/client"
echo "  Employee portal  http://localhost:3000/employee"
echo "  API docs         http://localhost:${PORT:-8000}/docs"
echo ""
wait
