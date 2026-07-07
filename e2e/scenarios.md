# QA agent scenario catalog

Living checklist driven by an on-demand Claude Code Routine that exercises
the real staging app (`https://staging.playoffe.com`) through a browser,
judging pass/fail from what's actually on screen rather than fixed
selectors. See `e2e/reports/` for run history.

## How this file is used by the agent

1. Before a run, the agent runs `git log --since=<date of the most recent
   "last verified" marker below>` and flags any scenario whose listed files
   were touched since — those are tested first.
2. The agent also scans for files under `apps/web/src/app/**` (new routes)
   and `apps/web/src/lib/actions/*.ts` (new server actions) that aren't
   referenced by any scenario below, and appends a new `### ` entry for each
   one it finds (status `untested`) rather than silently skipping it.
3. After a scenario passes in a run, its `Last verified` line is updated to
   the run's date + the current `git rev-parse HEAD` short hash.
4. `scripts/e2e-agent-seed.mjs` creates fixture accounts (organizer, two
   team captains, four team roster members, a referee, two singles
   players — all `__e2e_*@playoffe.test`, password `E2eAgent123!`) but
   deliberately does **not** pre-create tournaments/categories/draws — those
   are created live by the agent walking the UI as part of running these
   scenarios. `scripts/e2e-agent-teardown.mjs` removes everything afterward.

---

## Registration

### Player signup
**Files:** `apps/web/src/app/(auth)/register`, `apps/web/src/lib/actions/auth.ts`
**Last verified:** never
New account creation, email verification banner, login after confirm.

### Club creation
**Files:** `apps/web/src/app/clubs/new`, `apps/web/src/lib/actions/clubs.ts`
**Last verified:** never
Organizer creates a club, becomes owner, club appears in `/clubs`.

### Singles/doubles self-registration
**Files:** `apps/web/src/components/tournaments/PublicCategoryCard.tsx`, `apps/web/src/lib/actions/registration.ts`
**Last verified:** never
Player registers for a singles category; for doubles, partner invite + confirm flow.

### Team roster registration + captain invite flow
**Files:** `apps/web/src/lib/actions/teams.ts`, `apps/web/src/components/tournaments/TeamInvitesBanner.tsx`
**Last verified:** never
Captain creates a team with a roster, invited members see + confirm/decline invites.

## Tournament setup

### Wizard creation
**Files:** `apps/web/src/app/tournaments/new`
**Last verified:** 2026-07-07 d8dd9eb
New tournament via the AI-assisted wizard, lands on tournament dashboard.

### Category add/edit — rubber lineup, roster composition, decider format
**Files:** `apps/web/src/components/tournaments/AddCategoryInline.tsx`, `apps/web/src/components/tournaments/CategoryEditInline.tsx`, `apps/web/src/components/tournaments/RubberLineupEditor.tsx`
**Last verified:** 2026-07-07 d8dd9eb
Create a `team_event` category with a multi-rubber lineup, roster composition rules, and a decider format; all fields persist on edit.

### Entry approval queue
**Files:** `apps/web/src/app/tournaments/[id]/registrations`
**Last verified:** 2026-07-07 d8dd9eb (partial — organizer add-player path; pending→approve path not driven)
Organizer approves/rejects pending entries; counts update.

## Draws

### Singles/doubles knockout + round robin generation
**Files:** `apps/web/src/lib/actions/draws.ts`, `apps/web/src/app/tournaments/[id]/categories/[catId]/knockout-builder`
**Last verified:** never
Generate both draw formats for a non-team category, bracket/standings render.

### Team event draw generation
**Files:** `apps/web/src/lib/actions/draws.ts` (`generateTeamEventDraw`)
**Last verified:** never
Generate a team_event draw, confirm one tie + N rubber matches created per pairing.

## Lineups

### Captain lineup submission
**Files:** `apps/web/src/components/tournaments/TieLineupForm.tsx`, `apps/web/src/lib/actions/teams.ts` (`submitTieLineupAction`)
**Last verified:** never
Both captains submit lineups for a tie; second captain can see the first's before submitting.

### Manager override
**Files:** `apps/web/src/lib/actions/teams.ts` (`submitTieLineupAsManagerAction`)
**Last verified:** never
Organizer overrides a tie's lineup directly.

### Default lineup apply-to-all-ties
**Files:** `apps/web/src/components/tournaments/TeamRosterList.tsx`, `apps/web/src/lib/actions/teams.ts` (`setTeamDefaultLineupAction`, `fillTeamDefaultLineupForTie`)
**Last verified:** never
Team sets a default lineup; it auto-applies to existing and newly-generated ties.

## Scheduling

### Smart schedule generation
**Files:** `apps/web/src/lib/actions/scheduling.ts` (`generateSmartScheduleAction`)
**Last verified:** never
Auto-schedule a category, including team-event ties as atomic same-court blocks.

### Tie-block drag-reorder
**Files:** `apps/web/src/components/tournaments/ScheduleEditor.tsx`, `apps/web/src/components/tournaments/RubberOrderEditor.tsx`
**Last verified:** never
Admin reorders a tie's rubber order pre-schedule; reorders a tie-block on the schedule page.

### Court/referee assignment
**Files:** `apps/web/src/components/scoring/TieAssignmentCard.tsx`
**Last verified:** never
Assign court + referee to a team-event tie; rubber rows show player names once lineup is set.

## Scoring

### Organizer scoring page
**Files:** `apps/web/src/app/tournaments/[id]/scoring`
**Last verified:** 2026-07-07 d8dd9eb (render only — no matches to score)
Score a singles/doubles match and a team-event rubber from the organizer view.

### Referee PIN flow
**Files:** `apps/web/src/app/ref`, `apps/web/src/lib/actions/referee.ts`
**Last verified:** 2026-07-07 d8dd9eb (render only — PIN entry page confirmed; no active match to complete)
Referee logs in via PIN, sees team names alongside player names, can't score before "Start Match", completes a match.

### Tie auto-completion + standings update
**Files:** `apps/web/src/lib/actions/scoring.ts` (`checkAndAdvanceTie`, `decideTieOutcome`)
**Last verified:** never
Completing all rubbers in a tie flips its status and updates group standings/bracket immediately.

### Walkover
**Files:** `apps/web/src/lib/actions/scoring.ts`, `apps/web/src/lib/actions/teams.ts` (whole-tie walkover, withdrawal cascade)
**Last verified:** never
Single match walkover and whole-tie walkover both resolve correctly.

## Results / public views

### Bracket view
**Files:** `apps/web/src/components/tournaments/BracketView.tsx`
**Last verified:** never
Singles/doubles bracket and team-event tie cards (with expandable rubbers) render correctly.

### Public live tie scoreline
**Files:** `apps/web/src/app/events/[id]/score-report/[matchId]`
**Last verified:** never
Unauthenticated visitor can view a live team-event tie scoreline.

### Results page
**Files:** `apps/web/src/app/tournaments/[id]/results`
**Last verified:** 2026-07-07 d8dd9eb (render only — no completed categories)
Completed tournament shows final standings/winners for every category type.

## Clubs

### Club analytics / members / settings
**Files:** `apps/web/src/app/clubs/[slug]/analytics`, `apps/web/src/app/clubs/[slug]/members`, `apps/web/src/app/clubs/[slug]/settings`, `apps/web/src/app/c/[slug]`, `apps/web/src/lib/actions/clubs.ts`
**Last verified:** never
Club owner views analytics/members lists and edits club settings; public `/c/[slug]` club page renders.

## Auth / account

### Login, forgot/reset password
**Files:** `apps/web/src/app/(auth)/login`, `apps/web/src/app/(auth)/forgot-password`, `apps/web/src/app/reset-password`, `apps/web/src/lib/actions/auth.ts`
**Last verified:** never
Login with valid/invalid creds, request password reset email, reset via link.

### Account/profile/notifications/social settings
**Files:** `apps/web/src/app/settings/*`, `apps/web/src/lib/actions/profile.ts`, `apps/web/src/lib/actions/social.ts`
**Last verified:** never
User edits account, profile, notification prefs, and social links from settings pages.

### Invite / claim flows
**Files:** `apps/web/src/app/invite/[token]`, `apps/web/src/app/claim/[token]`, `apps/web/src/lib/actions/invites.ts`
**Last verified:** never
Invited/claimed user lands on correct page and can accept.

## Player profile & social

### Public player profile, matches, stats, H2H
**Files:** `apps/web/src/app/p/[username]`, `apps/web/src/app/p/[username]/matches`, `apps/web/src/app/p/[username]/stats`, `apps/web/src/app/p/[username]/h2h/[opponent]`
**Last verified:** never
Public player profile and sub-pages render with match history/stats.

### Feed, follows, partners, practice, rankings
**Files:** `apps/web/src/app/feed`, `apps/web/src/app/partners`, `apps/web/src/app/practice`, `apps/web/src/app/rankings`, `apps/web/src/lib/actions/feed.ts`, `apps/web/src/lib/actions/follows.ts`, `apps/web/src/lib/actions/partners.ts`, `apps/web/src/lib/actions/practice.ts`
**Last verified:** never
Activity feed loads, follow/unfollow works, partner finder and practice logging function, rankings page renders.

## Tournament management extras

### Dashboard, tournament edit, announcements, analytics, display control
**Files:** `apps/web/src/app/(dashboard)/dashboard`, `apps/web/src/app/tournaments/[id]/edit`, `apps/web/src/app/tournaments/[id]/announcements`, `apps/web/src/app/tournaments/[id]/analytics`, `apps/web/src/app/tournaments/[id]/display-control`, `apps/web/src/lib/actions/announcements.ts`, `apps/web/src/lib/actions/tournaments.ts`
**Last verified:** never
Organizer dashboard lists tournaments; edit tournament details; post announcement; analytics render; display-control drives `/display/[code]`.

### AI scheduling assistant
**Files:** `apps/web/src/lib/actions/ai-schedule.ts`
**Last verified:** never
AI-assisted schedule suggestion flow used from tournament wizard/scheduling.

### Event withdrawal
**Files:** `apps/web/src/app/events/[id]/withdraw/[catId]`, `apps/web/src/lib/actions/registration.ts`
**Last verified:** never
Registered player withdraws from a category via the withdraw link.

### Public event/display pages
**Files:** `apps/web/src/app/events/[id]`, `apps/web/src/app/events/[id]/draw/[catId]`, `apps/web/src/app/display/[code]`
**Last verified:** never
Public event page, public draw view, and live display board render for an unauthenticated visitor.

### Badges, digest, push, mode toggle, player reporting
**Files:** `apps/web/src/lib/actions/badges.ts`, `apps/web/src/lib/actions/digest.ts`, `apps/web/src/lib/actions/push.ts`, `apps/web/src/lib/actions/mode.ts`, `apps/web/src/lib/actions/player-reporting.ts`, `apps/web/src/lib/actions/notifications.ts`, `apps/web/src/lib/actions/display.ts`
**Last verified:** never
Badge awarding, email digest, push subscription, organizer/player mode toggle, player reporting, and notifications/display action plumbing.

## Superadmin

### Superadmin console
**Files:** `apps/web/src/app/(superadmin)/superadmin/*`, `apps/web/src/lib/actions/superadmin.ts`
**Last verified:** never
Superadmin reviews audit log, clubs, RBAC roles, referees, tournaments, users, and feature flags.

## Pricing

### Pricing page
**Files:** `apps/web/src/app/pricing`
**Last verified:** never
Public pricing page renders plans correctly.
