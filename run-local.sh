#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="/home/ze_simples/.openclaw/workspace"
BACKEND_DIR="$ROOT_DIR/irrigation_erp_backend"
FRONTEND_DIR="$ROOT_DIR/irrigation_erp_frontend"
BACKEND_PORT="${BACKEND_PORT:-3000}"
FRONTEND_PORT="${FRONTEND_PORT:-3001}"

NO_INSTALL="false"
NO_SEED="false"

for arg in "$@"; do
  case "$arg" in
    --no-install) NO_INSTALL="true" ;;
    --no-seed) NO_SEED="true" ;;
    *) echo "Unknown option: $arg"; echo "Usage: $0 [--no-install] [--no-seed]"; exit 1 ;;
  esac
done

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || { echo "Missing required command: $1"; exit 1; }
}

require_cmd docker
require_cmd npm

if docker compose version >/dev/null 2>&1; then
  DOCKER_COMPOSE_CMD=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  DOCKER_COMPOSE_CMD=(docker-compose)
else
  echo "docker compose not found (plugin or docker-compose binary required)."
  exit 1
fi

cleanup() {
  local code=$?
  if [[ -n "${BACKEND_PID:-}" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
  if [[ -n "${FRONTEND_PID:-}" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
  echo
  echo "Stopped local services."
  exit $code
}
trap cleanup INT TERM EXIT

echo "[1/6] Starting postgres + redis containers..."
"${DOCKER_COMPOSE_CMD[@]}" -f "$ROOT_DIR/docker-compose.staging.yml" up -d postgres redis

echo "[2/6] Preparing backend..."
cd "$BACKEND_DIR"
if [[ ! -f .env ]]; then
  cp .env.example .env
fi

if [[ "$NO_INSTALL" != "true" ]]; then
  npm install
fi

npm run prisma:generate
npm run prisma:deploy
if [[ "$NO_SEED" != "true" ]]; then
  npm run prisma:seed
fi

echo "[3/6] Starting backend on :$BACKEND_PORT ..."
PORT="$BACKEND_PORT" npm run start:dev >/tmp/irri-backend.log 2>&1 &
BACKEND_PID=$!
sleep 2

echo "[4/6] Preparing frontend..."
cd "$FRONTEND_DIR"
if [[ ! -f .env.local ]]; then
  cp .env.development.example .env.local
fi

if [[ "$NO_INSTALL" != "true" ]]; then
  npm install
fi

echo "[5/6] Starting frontend on :$FRONTEND_PORT ..."
PORT="$FRONTEND_PORT" BACKEND_URL="http://localhost:$BACKEND_PORT" NEXT_PUBLIC_APP_ENV=development npm run dev >/tmp/irri-frontend.log 2>&1 &
FRONTEND_PID=$!
sleep 2

echo "[6/6] Local stack is up"
echo
echo "Backend:  http://localhost:$BACKEND_PORT"
echo "Swagger:  http://localhost:$BACKEND_PORT/api/docs"
echo "Frontend: http://localhost:$FRONTEND_PORT"
echo
echo "Seeded login (if unchanged):"
echo "  email:    admin@irri-erp.local"
echo "  password: ChangeMe123!"
echo
echo "Logs:"
echo "  tail -f /tmp/irri-backend.log"
echo "  tail -f /tmp/irri-frontend.log"
echo
echo "Press Ctrl+C to stop backend/frontend (containers stay running)."

wait "$BACKEND_PID" "$FRONTEND_PID"
