# Agent Shell Retry Policy — operational rules

Status: **MANDATORY** for every agent-driven Bash/shell command in this repo.
Owner-facing contract: `docs/shell-retry-policy.md` (unchanged, authoritative).
Executable helper: `scripts/shell-retry.sh`.

## What the agent must do

1. Wrap fragile/transient commands (network calls, git operations against
   GitHub, backend probes) with the helper:

   ```bash
   scripts/shell-retry.sh -- <command> [args...]
   ```

2. Honor the fixed limits — **50 attempts**, **120 s wall-clock window**,
   **2 s backoff**. These are defaults in the script; they are NOT to be
   lowered for real operations. (`SHELL_RETRY_MAX_*` env overrides exist for
   UNIT TESTS of the script only.)

3. Map exit codes to report statuses:

   | Exit | Meaning | Report as |
   | --- | --- | --- |
   | 0 | command succeeded | PASS (with real evidence) |
   | 2 / 126 / 127 / 130 | deterministic failure, NOT retried | FAIL/BLOCKED with the raw error |
   | 111 | attempt budget exhausted | BLOCKED — paste last raw error |
   | 112 | wall-clock window expired | BLOCKED — paste last raw error |
   | other N (command's own) | retried until a limit hit | per outcome |

4. Never fabricate output. A command that did not run, timed out, or was
   never confirmed is never reported as PASS.

5. Never "fix" a transport failure by restarting the execution environment;
   retry within the limits only.

6. Never run two competing retry loops/probes for the same resource at the
   same time (no duplicate parallel instances).

7. Every attempt is appended to the log (default
   `/tmp/shell-retry.log`, override with `--log FILE`); blocked steps must be
   quoted verbatim in the final layered report.

## Known-good verification

See `docs/audit-evidence/shell-retry-log.md` for the executed unit-test
evidence (deterministic no-retry, transport retry-then-success, exhaustion
111, window 112).
