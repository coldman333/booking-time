# Claude Code - Booking Plugin

This project implements a Payload CMS plugin for slot booking.
Payload CMS skill: `.claude/skills/payload/`. Reference: `.claude/skills/payload/reference/PLUGIN-DEVELOPMENT.md`.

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
