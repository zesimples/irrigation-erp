# Pattern 03 — Activity Engine

## Implemented
- `Activity` model with polymorphic entity links (`entityType`, `entityId`).
- Activity lifecycle fields:
  - owner, due date, status, type, completion metadata.
- Backend module: `src/activities/*`.

## API
- `POST /activities`
- `GET /activities`
- `POST /activities/:activityId/complete`
- `POST /activities/:activityId/follow-up`

## Frontend
- `src/components/engagement/activity-widget.tsx`
- Embedded in:
  - Sales Order detail
  - Work Order detail
  - Customer detail
  - Installed Asset detail

## Permissions
- `activities.read`
- `activities.write`
