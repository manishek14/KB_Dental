# Shell Retry Policy (KB_Dental remediation)

Status: **MANDATORY** — applies to every Bash / shell transport recovery in this project.
Requested by the repository owner; verified against the retry loop used by the agent.

## Rules

| Parameter | Value |
| --- | --- |
| Maximum attempts per command | **50** |
| Maximum total wall-clock time | **2 minutes (120 s)** per command |
| On exhaustion | Declare the operation **BLOCKED**, record the last raw error verbatim, move on |
| Fabricating output | **Forbidden** — a command that did not run or did not return is never reported as success |
| Environment restarts | **Forbidden** as a "fix" for transport failures — retries only |
| Parallel duplicate instances | **Forbidden** — one probe/retry loop at a time |

## Retry loop contract

1. Attempt the command.
2. On failure, capture the raw stderr/exit code.
3. Retry immediately unless either limit is hit (attempts > 50 **or** elapsed > 120 s).
4. If a limit is hit: stop, mark the step **BLOCKED** in the status table, and paste the last raw error.
5. Never lower the limits silently; changes to this file require the owner's approval.

## Reporting requirement

Every blocked step must appear in the final layered report under
"Blocked by external infrastructure" — never marked PASS.
