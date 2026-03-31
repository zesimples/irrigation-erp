# Hybrid Adoption Rollback Runbook

## Rollback Triggers
- Critical workflow regression failure post-release.
- Any traceability inconsistency (serial chain or installed asset history mismatch).
- Sustained elevated 5xx rate on admin endpoints (>2x baseline for 15m).
- Data integrity validation faults from interoperability flows.

## Rollback Strategy

### Step 1 — Contain
- Disable hybrid admin UI entry points (feature flag / nav gating).
- Suspend non-dry-run interoperability imports.

### Step 2 — Revert Application
- Redeploy last known good backend/frontend artifacts.
- Verify endpoint and UI availability baseline.

### Step 3 — Data Safety Verification
- Validate no partial writes remain from failed operation windows.
- Re-run regression suite + smoke checks.
- Compare audit logs and serial history for affected window.

### Step 4 — Decide
- If data is consistent: keep rollback and schedule hotfix.
- If data drift exists: execute targeted recovery scripts and, if needed, restore from backup snapshot.

## Required Evidence After Rollback
- Incident summary with timeline.
- Scope of impact and affected entities.
- Regression suite output proving restored stability.
- Corrective action backlog item.
