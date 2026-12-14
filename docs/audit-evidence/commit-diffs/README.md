# Preserved Diffs — Two Local Deploy Commits (2026-12-14)

## Requested SHAs vs. reality (no-fake policy)

The reviewer requested diffs for local commits `9f2297d` and `dc9e1f5`.
**Neither SHA exists anywhere reachable.** Exhaustive search evidence, all
run 2026-12-14 on the sandbox repo (main worktree + `kb-wt` worktree share
one object store):

| Search performed | Result |
|---|---|
| `git cat-file -t 9f2297d` / `git cat-file -t dc9e1f5` | `fatal: Not a valid object name` (object store has neither) |
| `git log --all --oneline \| grep` for both prefixes | no match |
| `git fsck --unreachable --no-reflogs \| grep` for both prefixes | 0 matches |
| `git stash list` (both worktrees) | empty |
| `git fetch origin 9f2297d` / `git fetch origin dc9e1f5` | `fatal: couldn't find remote ref` (GitHub itself has neither) |
| `git ls-remote origin` full ref listing | no ref points at either SHA |

Most likely explanation: the sandbox was reset between sessions and the
same logical commits were re-created with different SHAs (commit SHAs are
content+timestamp+parent dependent). The two newest local commits on
`deploy/remediation-plus-main` are exactly the two deploy-session commits
and are preserved here **without** claiming they are the requested SHAs.

## Preserved files (ground truth, generated with `git diff`)

| File | Commit | Content |
|---|---|---|
| `97624cb.diff` / `97624cb-runner-neutral-stage-build.patch` | `97624cbd9282b066c1ba8c640622f355969b9f7c` (2026-12-14 08:36:47 +0000) | `.zcode-site-assets/build-stage.sh`: `bun run build` → runner-neutral `npm run build` (pnpm-migration coordination, P0-1 follow-up) |
| `4dd9f3f.diff` / `4dd9f3f-cloud-schema-regen.patch` | `4dd9f3fe1b567aa3005b3fc87e5fb6c36a202476` (2026-12-14 09:08:42 +0000) | `.zcode-site-assets/schema.sql`: cloud SQLite schema regenerated — adds `PanelPatient.orchardUserId` + unique index (P1 profile persistence would 500 in cloud) |

`.patch` files are `git format-patch` output (commit metadata + diff);
`.diff` files are bare `git diff <sha>^..<sha>` output.

## Related conflict fix (same day)

PR #5 (`audit/p0-p2-remediation` → `main`) was reported `mergeable=False /
dirty` by GitHub. Resolved by merging `main` (132b484) into the audit
branch on commit `10fed51`, reusing the exact proven resolution tree
`c048837` of deploy merge `4e941f8` (same two parents) — no resolution
content was re-decided. PR #5 verified `mergeable=True` afterwards.
