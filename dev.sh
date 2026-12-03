#!/usr/bin/env bash
# Start the Arbor Ledger control plane (FastAPI) and both portals (Next.js). Ctrl+C stops both.
#   ./dev.sh                               API on :8000, portals on :3000
#   API_PORT=8001 WEB_PORT=3001 ./dev.sh   other ports (PORT=8001 also sets the API port)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_PORT="${API_PORT:-${PORT:-8000}}"
WEB_PORT="${WEB_PORT:-3000}"
API_URL="http://localhost:$API_PORT"
WEB_URL="http://localhost:$WEB_PORT"

command -v uv >/dev/null || { echo "uv is required: https://docs.astral.sh/uv/"; exit 1; }
command -v npm >/dev/null || { echo "Node.js and npm are required: https://nodejs.org"; exit 1; }

for port in "$API_PORT" "$WEB_PORT"; do
  case "$port" in
    '' | *[!0-9]*) echo "Ports must be numbers (API_PORT=$API_PORT, WEB_PORT=$WEB_PORT)."; exit 1 ;;
  esac
done
if [ "$API_PORT" = "$WEB_PORT" ]; then
  echo "API_PORT and WEB_PORT must be different ports (both are $API_PORT)."
  exit 1
fi
port_in_use() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
for port in "$API_PORT" "$WEB_PORT"; do
  if port_in_use "$port"; then
    echo "Port $port is already in use. Stop what is using it, or choose other ports: API_PORT=8001 WEB_PORT=3001 ./dev.sh"
    exit 1
  fi
done

(cd "$ROOT/backend" && uv sync --quiet)
[ -d "$ROOT/frontend/node_modules" ] || (cd "$ROOT/frontend" && npm install)

cleanup() {
  trap - EXIT INT TERM
  kill 0 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# The API. PORT is the port the backend gives the bots and its own runner to call it back on.
(cd "$ROOT/backend" && PORT="$API_PORT" exec uv run uvicorn app.main:app --port "$API_PORT") &
API_PID=$!
# The portals. PORT is removed so Next.js listens on WEB_PORT; NEXT_PUBLIC_API_URL tells them where the API is.
(cd "$ROOT/frontend" && unset PORT && NEXT_PUBLIC_API_URL="$API_URL" exec npm run dev -- --port "$WEB_PORT") &
WEB_PID=$!

running() { kill -0 "$API_PID" 2>/dev/null && kill -0 "$WEB_PID" 2>/dev/null; }
answers() { curl -fsS -o /dev/null -m 10 "$1" 2>/dev/null; }

echo "Starting the API on port $API_PORT and the portals on port $WEB_PORT..."
ready=no
if command -v curl >/dev/null; then
  waited=0
  while running && [ "$waited" -lt 240 ]; do
    if answers "http://127.0.0.1:$API_PORT/api/meta" && answers "$WEB_URL/"; then
      ready=yes
      break
    fi
    sleep 1
    waited=$((waited + 1))
  done
fi
if ! running; then
  echo "A server stopped while starting. Read the messages above."
  exit 1
fi

echo ""
[ "$ready" = yes ] || echo "  Still starting. These addresses answer once both servers are up:"
echo "  Client portal    $WEB_URL/client"
echo "  Employee portal  $WEB_URL/employee"
echo "  API docs         $API_URL/docs"
echo ""
echo "  Press Ctrl+C to stop both servers."
echo ""

while running; do sleep 1; done
echo "A server stopped. Stopping the other one."
exit 1
