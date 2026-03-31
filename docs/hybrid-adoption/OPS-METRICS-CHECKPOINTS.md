# Operational Metrics Checkpoints (Hybrid Adoption)

## Objective
Monitor release health and detect regressions early while rolling out hybrid admin capabilities.

## Checkpoint Windows
- T+0h (deployment complete)
- T+2h
- T+24h
- Daily for first 7 days

## Core Metrics

### 1) Platform Stability
- API 5xx rate (global and `/admin/scaffold/*`, `/interoperability/*`)
- p95 latency by endpoint group
- Frontend error boundary incidents

### 2) Critical Workflow Safety
- CI regression suite pass/fail trend
- Serial location history write success rate
- Installed asset history event volume continuity
- Work-order close report submission success (photos/signature payloads)

### 3) Office Productivity (Adoption Signals)
- Quote fast-track usage count
- Average time from quotation draft to conversion
- Customer+starter-site one-submit usage count
- Admin scaffold page interaction completion rate

### 4) Data Integrity
- Interoperability dry-run validation error rates
- Duplicate rejection rates per dataset
- Post-import audit-log consistency checks

## Alert Threshold Examples
- 5xx rate > 1% for 10m on new endpoints -> investigate immediately.
- Any serial replacement-chain mismatch -> rollback decision gate.
- Regression suite failure in main branch -> block release.
