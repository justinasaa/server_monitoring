#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -x .venv/bin/python ]]; then echo 'Pirma paleisk ./setup.sh'; exit 1; fi
export API_BASE=/api
.venv/bin/python backend/app3.py &
backend=$!
cleanup() { kill "$backend" "${frontend:-$backend}" 2>/dev/null || true; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
.venv/bin/python dev_proxy.py &
frontend=$!
echo 'Atidaryk http://127.0.0.1:8080 (Ctrl+C sustabdo abu procesus)'
wait -n "$backend" "$frontend"
