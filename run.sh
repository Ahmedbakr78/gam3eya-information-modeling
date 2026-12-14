#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# ============================================================================
#  run.sh -- build and serve the whole Gam'eya project
#
#  What it does, in order:
#    1. regenerate the sample book      tools/generate_seed.py
#    2. build the database + proofs     tools/run_all.sh
#    3. bundle the SQL for the app      tools/export_app_sql.py
#    4. build the website               tools/build_site.py
#    5. check every link and anchor     tools/check_links.py
#    6. serve site/ over HTTP          python3 -m http.server
#
#  Usage:
#    ./run.sh                  build everything, then serve on :8000
#    ./run.sh --no-serve       build only
#    ./run.sh --serve-only     serve the already-built site
#    ./run.sh --port 8080      use another port
#    ./run.sh --host 0.0.0.0   serve to the local network (phone, tablet)
#    ./run.sh --help
# ============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

PORT=8000
HOST=127.0.0.1
BUILD=1
SERVE=1

usage() {
  sed -n '2,25p' "$0" | sed 's/^# \{0,1\}//'
}

while [ $# -gt 0 ]; do
  case "$1" in
    --no-serve|--build-only) SERVE=0 ;;
    --serve-only)            BUILD=0; SERVE=1 ;;
    --serve)                 SERVE=1 ;;
    --port)                  PORT="${2:?--port needs a value}"; shift ;;
    --port=*)                PORT="${1#*=}" ;;
    --host)                  HOST="${2:?--host needs a value}"; shift ;;
    --host=*)                HOST="${1#*=}" ;;
    -h|--help)               usage; exit 0 ;;
    *)                       echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

step() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m%s\033[0m\n' "$*"; }
fail() { printf '\033[1;31mERROR:\033[0m %s\n' "$*" >&2; exit 1; }

case "$PORT" in
  ''|*[!0-9]*) fail "--port must be a number (got '$PORT')" ;;
esac

if [ "$BUILD" -eq 1 ]; then
  command -v python3 >/dev/null 2>&1 || fail "python3 is required but was not found."
  command -v sqlite3 >/dev/null 2>&1 || fail "sqlite3 is required but was not found."
  python3 -c "import markdown" >/dev/null 2>&1 || \
    fail "The Python package 'markdown' is missing. Homebrew/Debian Python is externally managed, so install it in a virtualenv: python3 -m venv .venv && . .venv/bin/activate && python3 -m pip install markdown"

  step "1/5  Generating the sample book (tools/generate_seed.py)"
  python3 tools/generate_seed.py

  step "2/5  Building the database and running the 12 proof queries"
  ./tools/run_all.sh

  step "3/5  Bundling the SQL for the browser app (tools/export_app_sql.py)"
  python3 tools/export_app_sql.py

  step "4/5  Building the website from the documents (tools/build_site.py)"
  python3 tools/build_site.py

  step "5/5  Checking links and anchors (tools/check_links.py)"
  python3 tools/check_links.py

  ok "Build complete."
  printf '  Database : gam3eya.db\n'
  printf '  Proof    : sql/outputs/queries_output.txt\n'
  printf '  Website  : site/index.html\n'
fi

if [ "$SERVE" -eq 1 ]; then
  step "Serving site/ on http://localhost:$PORT  (Ctrl+C to stop)"
  printf '  Home : http://localhost:%s/index.html\n' "$PORT"
  printf '  App  : http://localhost:%s/app.html\n' "$PORT"
  if [ "$HOST" = "0.0.0.0" ]; then
    # macOS has no `hostname -I`; Linux has no `ipconfig`.
    IP=""
    if command -v ipconfig >/dev/null 2>&1; then
      IP="$(ipconfig getifaddr en0 2>/dev/null || true)"
    fi
    if [ -z "$IP" ] && command -v hostname >/dev/null 2>&1; then
      IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
    fi
    [ -n "$IP" ] && printf '  Phone: http://%s:%s/app.html  (same Wi-Fi)\n' "$IP" "$PORT"
  fi
  printf '\n'
  python3 -m http.server "$PORT" --bind "$HOST" --directory site &
  SERVER_PID=$!
  trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT INT TERM
  wait "$SERVER_PID" || true
else
  printf '\nOpen it later with: ./run.sh --serve-only --port %s\n' "$PORT"
fi
