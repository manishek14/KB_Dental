#!/usr/bin/env bash
# shell-retry.sh — deterministic retry wrapper for agent shell transports.
#
# Implements docs/shell-retry-policy.md:
#   - max 50 attempts per command (SHELL_RETRY_MAX_ATTEMPTS override is for
#     UNIT TESTS ONLY — real operations always use the fixed default)
#   - max 120 s wall-clock window per command (same override rule)
#   - 2 s backoff between attempts (SHELL_RETRY_BACKOFF for unit tests)
#   - exit 111 when the attempt budget is exhausted
#   - exit 112 when the wall-clock window expires
#   - deterministic errors are NEVER retried (see NO_RETRY_CODES)
#   - every attempt is logged with its raw exit code — output is never
#     fabricated; a command that never succeeded is never reported as success
#   - no environment restarts, no parallel duplicate loops
#
# Usage:
#   scripts/shell-retry.sh [--log FILE] -- <command> [args...]
#
# Exit codes:
#   0    success (first or later attempt)
#   N    the command's own deterministic exit code (not retried)
#   111  attempt budget exhausted
#   112  wall-clock window expired

set -uo pipefail

MAX_ATTEMPTS="${SHELL_RETRY_MAX_ATTEMPTS:-50}"
MAX_SECONDS="${SHELL_RETRY_MAX_SECONDS:-120}"
BACKOFF_SECONDS="${SHELL_RETRY_BACKOFF:-2}"

# Exit codes considered DETERMINISTIC (a retry cannot change the outcome):
#   2   CLI usage / file-not-found style errors
#   126 command found but not executable
#   127 command not found
#   130 terminated by SIGINT (operator abort)
NO_RETRY_CODES="${SHELL_RETRY_NO_RETRY_CODES:-2 126 127 130}"

LOG_FILE="${SHELL_RETRY_LOG:-/tmp/shell-retry.log}"

log() {
  # Single log line per attempt; also mirrored to the caller's stderr.
  printf '%s\n' "$1" | tee -a "$LOG_FILE" >&2
}

is_no_retry() {
  local code="$1"
  local c
  for c in $NO_RETRY_CODES; do
    if [ "$code" = "$c" ]; then
      return 0
    fi
  done
  return 1
}

# ---- argument parsing -------------------------------------------------------
while [ $# -gt 0 ]; do
  case "$1" in
    --log)
      LOG_FILE="$2"
      shift 2
      ;;
    --)
      shift
      break
      ;;
    *)
      break
      ;;
  esac
done

if [ $# -eq 0 ]; then
  echo "usage: $0 [--log FILE] -- <command> [args...]" >&2
  exit 2
fi

start_epoch="$(date +%s)"
attempt=0

while :; do
  attempt=$((attempt + 1))
  set +e
  "$@" >/dev/null 2>"/tmp/.shell-retry-last-err.$$"
  code=$?
  set -e 2>/dev/null || true

  last_err="$(head -n 1 "/tmp/.shell-retry-last-err.$$" 2>/dev/null || true)"
  rm -f "/tmp/.shell-retry-last-err.$$"

  log "$(date -u +%Y-%m-%dT%H:%M:%SZ) attempt=$attempt exit=$code cmd=$* err=${last_err:-<none>}"

  if [ "$code" -eq 0 ]; then
    exit 0
  fi

  if is_no_retry "$code"; then
    log "$(date -u +%Y-%m-%dT%H:%M:%SZ) DETERMINISTIC exit=$code — not retried (policy)"
    exit "$code"
  fi

  now="$(date +%s)"
  elapsed=$((now - start_epoch))

  if [ "$attempt" -ge "$MAX_ATTEMPTS" ]; then
    log "$(date -u +%Y-%m-%dT%H:%M:%SZ) EXHAUSTED attempts=$attempt last_exit=$code err=${last_err:-<none>} — BLOCKED (111)"
    exit 111
  fi

  if [ "$elapsed" -ge "$MAX_SECONDS" ]; then
    log "$(date -u +%Y-%m-%dT%H:%M:%SZ) WINDOW expired elapsed=${elapsed}s last_exit=$code err=${last_err:-<none>} — BLOCKED (112)"
    exit 112
  fi

  sleep "$BACKOFF_SECONDS"
done
