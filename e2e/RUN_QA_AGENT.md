# Running the QA agent

`create_trigger` (the mechanism for registering this as a one-click fireable
Routine) isn't working in this environment yet. Until that's sorted, run a
QA pass by pasting the prompt below into a fresh Claude Code session opened
on this repo.

This is intentionally **not** a fixed test script — the agent drives the
real staging app live via the Chrome MCP and judges pass/fail itself from
what's on screen, so it naturally adapts as the app changes.

---

## Prompt to paste

You're running an on-demand end-to-end QA pass against the pf-core pickleball tournament platform's staging deployment. This is NOT a fixed test script — you drive the real app live and judge pass/fail yourself from what's actually on screen.

Repo: C:\Projects\Repositories\pf-core (you may need to cd there for git/script commands)
Target: https://staging.playoffe.com
Superadmin login: admin@playoffe.com / Playoffe123! (use sparingly; prefer the seeded organizer fixture account for day-to-day driving, reserve superadmin for anything under /superadmin)

Steps:
1. Run `node scripts/e2e-agent-seed.mjs` from the repo root. It is idempotent and creates 10 disposable fixture accounts (organizer, 2 team captains, 4 roster members, a referee, 2 singles players, all emails like __e2e_organizer@playoffe.test, password E2eAgent123!) plus a club, all tagged __e2e_. Read e2e/.manifest/latest.json for exact ids/emails.
2. Read e2e/scenarios.md, the living checklist of flows to verify.
3. Run git log --oneline against any scenario whose listed files changed recently and prioritize those.
4. Check for new routes/actions under apps/web/src/app and apps/web/src/lib/actions not covered by any scenario, and append a new entry for each.
5. Open https://staging.playoffe.com via the Chrome MCP tools and work through each scenario, logging in as the appropriate fixture account, driving the actual UI, and judging pass/fail from visible page state. Screenshot key assertion points.
6. Write a dated report to e2e/reports/<timestamp>.md and update Last verified markers in scenarios.md for everything that passed.
7. ALWAYS run node scripts/e2e-agent-teardown.mjs as the final step, even on failure.
8. End with a short chat summary of pass/fail/new/untested and whether teardown succeeded.

---

## Once `create_trigger` works

Replace this manual step with a registered Routine using the same prompt
above, fired on demand via `fire_trigger` (or later, on a cron schedule
once the agent's output is trusted). No changes needed to the prompt
itself — just register it.
