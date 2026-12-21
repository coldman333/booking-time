# Codex - Booking Plugin

This project implements a Payload CMS plugin for slot booking.
Payload CMS skill: `.agents/skills/payload/`. Reference: `.agents/skills/payload/reference/PLUGIN-DEVELOPMENT.md`.

## Project Goals
- Slot booking for multiple resources.
- Public booking flow (pending status, auto-expire).
- Admin booking flow (confirmed status).
- Customer portal via access codes/tokens.
- Resource tier enforcement (free/pro/enterprise).

## Technical Constraints
- Composite index on `(resource, startTime)` in Bookings to prevent race conditions.
- Server-side determination of `createdBy` and `status` based on `req.user`.
- Hashed storage for access tokens.
- `calculateExpiresAt` utility with unit tests.

## Code Quality
- Verify `useEffect` dependencies to prevent infinite loops.
- Dry-run check of CSS layout shifts before UI completion.


## Multi-agent implementation

For multi-agent tasks, Astra owns scope, architecture, and acceptance. Assign Sol a backend slice with explicit file ownership and interfaces. Assign Terra independent test coverage and review against the issue. Add a frontend Sol when the task has a separate UI slice. Agents work on the same checkout, so coordinate shared interfaces and leave integration to Astra.

Before accepting a task, Astra checks each issue criterion against the actual diff and test results. Return failures to the responsible agent with the failing case, integrate the fix, and repeat the affected checks. For tenant isolation, demonstrate both allowed operations and denied cross-tenant operations on two organizations.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
