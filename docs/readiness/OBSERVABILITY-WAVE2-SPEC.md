# Observability Expansion Spec (Wave 2)

Date: 2026-03-26

## Metrics dashboards (Prometheus/Grafana)

### 1) API Reliability Dashboard
- `http_requests_total` by `route`, `method`, `status`
- `http_request_duration_milliseconds_sum/count` derived avg latency by route
- `auth_rate_limiter_mode_total` (local vs redis usage)

Alert suggestions:
- **High error ratio**: 5xx responses > 3% over 5m
- **Latency regression**: p95 (or avg proxy) > 1200ms for 10m on critical routes

### 2) Authentication Security Dashboard
- `auth_login_attempts_total` by result (success/failure/locked/rate_limited/two_factor_required)
- `auth_two_factor_verification_total` by result
- `auth_password_reset_requests_total` by result
- `auth_password_reset_confirm_total` by result

Alert suggestions:
- **Brute-force spike**: login `failure` increases > 100 / 5m
- **2FA failure spike**: 2FA `failure` > 30 / 5m
- **Reset abuse spike**: reset requests `issued + ignored` > 80 / 10m

### 3) Notification Delivery Dashboard
- `notifications_email_delivery_total` by result

Alert suggestions:
- **Email delivery degraded**: failures > 5/min for 5m
- **Email outage**: success count = 0 for 15m during business hours

### 4) Business Ops Baseline Dashboard
- `erp_active_customers`
- `erp_open_stock_alerts`
- `erp_open_work_orders`

Alert suggestions:
- **Work-order queue growth**: `erp_open_work_orders` sustained growth > 30% day-over-day
- **Stock alert accumulation**: `erp_open_stock_alerts` > operational threshold (team-defined)

---

## Structured log field standards

Required fields in every app log envelope:
- `timestamp` (ISO8601)
- `level` (`log|warn|error|debug|verbose`)
- `message`

Strongly recommended (where applicable):
- `requestId`
- `context` (class/module)
- `meta.userId`
- `meta.ipAddress`
- `meta.route`
- `meta.entityId`

Security-event log conventions:
- Login and 2FA events use clear outcomes (`success`, `failure`, `locked`, `expired`)
- Password reset events never log raw reset token
- 2FA backups never log plaintext backup codes

Retention guidance:
- App logs: minimum 30 days hot, 90 days archive
- Security events: minimum 180 days

---

## SLO starter thresholds (Wave 2 baseline)
- API availability target: **99.5% monthly**
- Auth endpoints success ratio target: **>= 99.0%** excluding invalid credential attempts
- Password reset email send success: **>= 99.0%**

These thresholds are initial defaults and should be tuned with real traffic data in Wave 3.
