#!/usr/bin/env bash
set -Eeuo pipefail

# Learn Logger dev runner
# - Creates/uses backend venv, installs deps
# - Installs frontend deps
# - Starts backend on :8001 and frontend on :3000 concurrently
# - Logs in .dev/backend.log and .dev/frontend.log
# Stop with Ctrl+C

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")"/.. && pwd)"
LOG_DIR="$ROOT_DIR/.dev"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
BACK_PORT=8001
FRONT_PORT=3000

mkdir -p "$LOG_DIR"

log(){ echo -e "\033[1;36m[dev]\033[0m $*"; }
err(){ echo -e "\033[1;31m[dev]\033[0m $*" >&2; }

ensure_cmd(){ command -v "$1" >/dev/null 2>&1 || { err "Missing dependency: $1"; exit 1; }; }

# Check base tools
ensure_cmd python3 || true
ensure_cmd node
ensure_cmd yarn

# ---------- Backend ----------
log "Setting up backend venv and dependencies..."
cd "$BACKEND_DIR"
if [[ ! -d .venv ]]; then
  python3 -m venv .venv || python -m venv .venv
fi
# shellcheck disable=SC1091
source .venv/bin/activate 2>/dev/null || source .venv/Scripts/activate
python -m pip install --upgrade pip >/dev/null
pip install -r requirements.txt

# Create backend .env if missing
if [[ ! -f .env ]]; then
  cat > .env <<EOF
MONGO_URL="mongodb://localhost:27017"
DB_NAME="learn_logger_local"
CORS_ORIGINS="*"
EOF
  log "Created backend/.env"
fi

# Start backend
log "Starting backend on http://localhost:${BACK_PORT} ..."
# Kill if already running
lsof -ti tcp:${BACK_PORT} >/dev/null 2>&1 && kill -9 $(lsof -ti tcp:${BACK_PORT}) || true
(
  uvicorn server:app --host 0.0.0.0 --port ${BACK_PORT} --reload \
    > "$LOG_DIR/backend.log" 2>&1
) &
BACK_PID=$!

# ---------- Frontend ----------
log "Installing frontend dependencies..."
cd "$FRONTEND_DIR"
yarn install

# Create frontend .env if missing
if [[ ! -f .env ]]; then
  cat > .env <<EOF
REACT_APP_BACKEND_URL=http://localhost:${BACK_PORT}
WDS_SOCKET_PORT=${FRONT_PORT}
EOF
  log "Created frontend/.env"
fi

# Start frontend
log "Starting frontend on http://localhost:${FRONT_PORT} ..."
# Kill if already running
lsof -ti tcp:${FRONT_PORT} >/dev/null 2>&1 && kill -9 $(lsof -ti tcp:${FRONT_PORT}) || true
(
  yarn start > "$LOG_DIR/frontend.log" 2>&1
) &
FRONT_PID=$!

# ---------- Summary ----------
log "Backend logs: $LOG_DIR/backend.log"
log "Frontend logs: $LOG_DIR/frontend.log"
log "Open http://localhost:${FRONT_PORT}"

cleanup(){
  log "Shutting down..."
  [[ -n "${FRONT_PID:-}" ]] && kill ${FRONT_PID} >/dev/null 2>&1 || true
  [[ -n "${BACK_PID:-}" ]] && kill ${BACK_PID} >/dev/null 2>&1 || true
}
trap cleanup SIGINT SIGTERM EXIT

# Keep script alive while children run
wait