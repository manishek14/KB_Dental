# Final Review Package (2026-12-14)

## State at packaging time

| Ref | SHA | Meaning |
|---|---|---|
| pre-audit main (baseline) | `132b484` | last main before the remediation branch |
| audit branch head | `2f4b259` | `audit/p0-p2-remediation` (fast-forwarded to deploy head) |
| origin/main | `90b22aa` | owner-merged PR #6 (all remediation + deploy fixes) |
| PR #5 remaining delta | `origin/main..2f4b259` | 4 files: runner-neutral stage build fix + real-browser test evidence |

PR #6 was merged into main by the repository owner (merge commit `90b22aa`).
PR #5 remains open and now carries only the post-merge additions:

- `.zcode-site-assets/build-stage.sh`: `bun run build` -> runner-neutral
  `npm run build` + obsolete `bun.lock` cleanup reference dropped
- `docs/audit-evidence/browser-test-settings-profile.md` + 2 screenshots:
  real-browser PASS evidence for `settings.update` / `profile.update`

## Artifacts

| File | Content |
|---|---|
| `full-remediation-diff-vs-pre-audit-main.patch` | `git diff 132b484..2f4b259` — the complete 93-commit remediation delta against the pre-audit baseline |
| `pr5-remaining-diff-vs-main.patch` | `git diff origin/main..2f4b259` — exactly what merging PR #5 would add now |

## CI

- `audit/p0-p2-remediation` @ `eb734ef` (pre-ff head): **success**
  (frontend pnpm/lint/tsc/build + backend dotnet restore/build)
- `main` @ `90b22aa`: **success**
- The packaging commit re-triggers the same pipeline on push.

## Verification layers covered elsewhere in this folder

- `profile-update-security-review.md` — code review of update ordering,
  rollback behaviour, authorization, OTP/SMS hardening (devCode relay fix).
- `browser-test-settings-profile.md` — live browser PASS for both actions.
- `commit-diffs/` — preserved diffs of the two deploy-session commits
  (`97624cb`, `4dd9f3f`) + the requested-SHA search evidence.
