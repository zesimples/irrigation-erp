# Pattern 08 — Queue / Job Pattern

## Implemented
- `Job` model with status lifecycle, retries, payload/result/error fields.
- Jobs module (`src/jobs/*`) with in-process polling worker.
- Job APIs:
  - `POST /jobs`
  - `GET /jobs`
  - `GET /jobs/:jobId`
  - `POST /jobs/:jobId/retry`

## Real Job Use
- `GENERATE_SALES_ORDER_SUMMARY` enqueued from quotation-to-order conversion.
  - Produces a summary `.txt` in `tmp/job-output/`.
- `REFRESH_KPI_SNAPSHOT` processor included for maintenance tasks.

## Frontend
- Dashboard shows recent jobs (status and type).

## Permissions
- `jobs.read`
- `jobs.write`
