# Pattern 04 — Chatter / Timeline Model

## Implemented
- `ChatterEntry` model for typed notes/attachments.
- Timeline service aggregates:
  - chatter notes
  - state transitions
  - activities
  - audit logs
  - asset history events (installed assets)
- Backend module: `src/timeline/*`.

## API
- `GET /timeline/:entityType/:entityId`
- `POST /timeline/:entityType/:entityId/notes`

## Frontend
- `src/components/engagement/timeline-panel.tsx`
- Embedded in same detail screens as activity widget.

## Permissions
- `timeline.read`
- `timeline.write`
