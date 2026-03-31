# Hybrid Adoption Go / No-Go Checklist

## Go Criteria (All must be true)
- [ ] Backend `typecheck`, `build`, `test`, `test:regression` all green.
- [ ] Frontend `lint` and `build` green.
- [ ] CI workflow `irrigation-erp-ci` successful.
- [ ] Regression coverage for 6 critical workflows confirmed.
- [ ] No pending high-severity defects in hybrid adoption scope.
- [ ] Rollout and rollback runbooks reviewed by Ops + Support.
- [ ] Monitoring dashboard checkpoints configured.
- [ ] Product sign-off for CRM/Sales UX accelerators.

## No-Go Conditions (Any one is enough)
- [ ] Regression suite failure in workflow 1..6.
- [ ] Serial traceability inconsistency.
- [ ] Installed asset history or technician close-report data missing.
- [ ] Unresolved P1/P2 defect in rollout scope.
- [ ] Missing rollback path or stale backups.

## Approval Matrix
- Engineering Lead: ______
- QA Lead: ______
- Product Owner: ______
- Ops Lead: ______
- Final Decision (GO / NO-GO): ______
