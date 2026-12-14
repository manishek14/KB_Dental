# Shell Retry Policy — evidence log

Executed on the `final/comprehensive-readiness` branch, sandbox date
2026-12-14, against `scripts/shell-retry.sh`.

## Unit tests (all executed for real, raw exits quoted)

| # | Scenario | Command (abridged) | Expected | Actual | Result |
| --- | --- | --- | --- | --- | --- |
| T1 | Deterministic error never retried | `scripts/shell-retry.sh -- ls /nonexistent-xyz-12345` | exit 2, exactly 1 attempt | exit=2 attempts=1 | PASS |
| T2 | Transport failure retried, then success | fails once with exit 7 (flag-file probe), succeeds on attempt 2 | exit 0, 2 attempts | exit=0 attempts=2 | PASS |
| T3 | Attempt budget exhausted → 111 | always-failing command, test override 3 attempts | exit 111 | exit=111 attempts=3 | PASS |
| T4 | Wall-clock window expired → 112 | failing command, test override 1 s window | exit 112 | exit=112 attempts=1 | PASS |
| T5 | Command-not-found never retried | `definitely-not-a-command-xyz` | exit 127, 1 attempt | exit=127 attempts=1 | PASS |

Notes:

- Overrides `SHELL_RETRY_MAX_ATTEMPTS` / `SHELL_RETRY_MAX_SECONDS` /
  `SHELL_RETRY_BACKOFF` were used in T2–T4 to keep the test fast; they are
  unit-test-only affordances and the production defaults remain 50 / 120 s / 2 s.
- Raw stderr from the failing attempts (example, T1):
  `ls: cannot access '/nonexistent-xyz-12345': No such file or directory`.

## Real usage during this session

| Step | Usage | Outcome |
| --- | --- | --- |
| GitHub API CI probe | unauthenticated `curl api.github.com/...check-runs` | BLOCKED (upstream answered `API rate limit exceeded for <ip>` — external infrastructure); recorded, not retried into a fake success |
| URL2 public Orchard probe | `curl https://k133pa3kb6x1-d.space-z.ai/orchard` | BLOCKED (platform edge returned HTTP 500 on every probe; old sandbox URL is dead upstream) |
| URL1 public site probe | `curl https://banafsheh-dental-5ndb.zai-ai.site/{,/fa,/api/clinic/services,/api/clinic/doctors}` | PASS — HTTP 200 with real Orchard records (see final report) |
| GitHub push auth | `git push origin main --dry-run` | BLOCKED — `fatal: could not read Username for 'https://github.com': No such device or address` (sandbox restart cleared `/home/z/.git-credentials`; owner must re-provide the token) |
