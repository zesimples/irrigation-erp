# Production Environment Manifest (Wave 3)

Date: 2026-03-26  
Scope: irrigation ERP go-live across backend, frontend, nginx edge, PostgreSQL, Redis.

## Conventions
- **Required** = must be set for production startup.
- **Optional** = has safe default, but recommended to set explicitly in production.
- **Secret** = should come from secret manager (env injection or mounted file provider), never committed.
- Backend supports `SECRETS_PROVIDER=env|file`.
- Rotation cadence is recommendation for steady-state operations.

---

## 1) Backend (`irrigation_erp_backend`)

| Variable | Required | Secret | Production default / expected value | Rotation cadence | Notes |
|---|---|---|---|---|---|
| `NODE_ENV` | Yes | No | `production` | N/A | Enforces production-only validation rules. |
| `PORT` | Optional | No | `3000` | N/A | Internal container port. |
| `DATABASE_URL` | Yes | Yes* | `postgresql://erp_user:${DB_PASSWORD}@prod-db.internal:5432/irrigation_erp?schema=public` | 90 days (password portion) | `DATABASE_URL` itself is sensitive because it embeds credentials. |
| `SECRETS_PROVIDER` | Yes | No | `file` | N/A | `file` preferred for production. |
| `SECRETS_FILE_DIR` | Required if provider=file | No | `/run/secrets` | N/A | Mounted secret directory. |
| `SECRETS_FILE_FALLBACK_TO_ENV` | Yes | No | `false` | N/A | Must stay `false` in hardened production. |
| `JWT_ACCESS_SECRET` | Yes | Yes | 32+ chars, high entropy | 60 days | Required secret (env or file). |
| `JWT_REFRESH_SECRET` | Yes | Yes | 32+ chars, high entropy | 60 days | Required secret (env or file). |
| `APP_ENCRYPTION_KEY` | Yes | Yes | 32+ chars, high entropy | 180 days (with re-enrollment plan) | Used for encrypted 2FA material. |
| `JWT_ACCESS_TTL` | Yes | No | `15m` | N/A | Keep short-lived. |
| `JWT_REFRESH_TTL` | Yes | No | `7d` | N/A | Session policy decision. |
| `AUTH_LOGIN_FAILURE_WINDOW_MINUTES` | Optional | No | `15` | Quarterly | Brute-force lockout window. |
| `AUTH_LOGIN_MAX_FAILED_ATTEMPTS` | Optional | No | `5` | Quarterly | Keep low for internet exposure. |
| `AUTH_LOGIN_LOCKOUT_MINUTES` | Optional | No | `30` | Quarterly | Production recommendation stricter than dev. |
| `AUTH_LOGIN_RATE_LIMIT_WINDOW_SECONDS` | Optional | No | `60` | Quarterly | Pair with nginx auth limit. |
| `AUTH_LOGIN_RATE_LIMIT_MAX_ATTEMPTS` | Optional | No | `8` | Quarterly | Production tuned lower. |
| `AUTH_2FA_CHALLENGE_TTL_MINUTES` | Optional | No | `5` | Quarterly | Short challenge lifetime. |
| `AUTH_2FA_RATE_LIMIT_WINDOW_SECONDS` | Optional | No | `300` | Quarterly | 2FA abuse control. |
| `AUTH_2FA_RATE_LIMIT_MAX_ATTEMPTS` | Optional | No | `6` | Quarterly | Production tuned lower. |
| `PASSWORD_MIN_LENGTH` | Optional | No | `14` | Quarterly | Strong baseline. |
| `PASSWORD_REQUIRE_UPPERCASE` | Optional | No | `true` | Quarterly | |
| `PASSWORD_REQUIRE_LOWERCASE` | Optional | No | `true` | Quarterly | |
| `PASSWORD_REQUIRE_NUMBER` | Optional | No | `true` | Quarterly | |
| `PASSWORD_REQUIRE_SYMBOL` | Optional | No | `true` | Quarterly | |
| `PASSWORD_PREVENT_EMAIL_PART` | Optional | No | `true` | Quarterly | |
| `PASSWORD_RESET_TOKEN_TTL_MINUTES` | Optional | No | `30` | Quarterly | |
| `AUTH_EXPOSE_RESET_TOKEN_IN_RESPONSE` | Yes | No | `false` | N/A | Must never be `true` in production. |
| `PASSWORD_RESET_REQUEST_RATE_LIMIT_WINDOW_SECONDS` | Optional | No | `900` | Quarterly | |
| `PASSWORD_RESET_REQUEST_RATE_LIMIT_MAX_ATTEMPTS` | Optional | No | `5` | Quarterly | |
| `PASSWORD_RESET_REQUEST_ACCOUNT_WINDOW_SECONDS` | Optional | No | `900` | Quarterly | |
| `PASSWORD_RESET_REQUEST_ACCOUNT_MAX_ATTEMPTS` | Optional | No | `2` | Quarterly | |
| `PASSWORD_RESET_CONFIRM_RATE_LIMIT_WINDOW_SECONDS` | Optional | No | `900` | Quarterly | |
| `PASSWORD_RESET_CONFIRM_RATE_LIMIT_MAX_ATTEMPTS` | Optional | No | `8` | Quarterly | |
| `EMAIL_PROVIDER` | Yes | No | `smtp` | N/A | Required in staging/production. |
| `EMAIL_FROM` | Yes | No | `Irrigation ERP <noreply@erp.example.com>` | N/A | Operational identity. |
| `SMTP_HOST` | Yes | No | `smtp.prod.internal` | N/A | |
| `SMTP_PORT` | Optional | No | `587` | N/A | |
| `SMTP_SECURE` | Optional | No | `false` (STARTTLS) | N/A | If using 465 implicit TLS, set true. |
| `SMTP_USER` | Yes | No | `prod-mailer` | 180 days | Coordinate with SMTP_PASSWORD rotation. |
| `SMTP_PASSWORD` | Yes | Yes | 16+ chars | 90 days | Must be provisioned in secret manager. |
| `RATE_LIMIT_STORE` | Yes | No | `redis` | N/A | Required in production by env validator. |
| `RATE_LIMIT_REDIS_URL` | Yes | Yes* | `redis://:<REDIS_PASSWORD>@prod-redis.internal:6379/0` | 90 days (password) | Sensitive due credential segment. |
| `RATE_LIMIT_REDIS_PREFIX` | Optional | No | `irlim` | N/A | Namespace isolation. |
| `RATE_LIMIT_REDIS_FALLBACK_LOCAL` | Yes | No | `false` | N/A | Must stay false in production. |
| `APP_PUBLIC_URL` | Yes | No | `https://erp.example.com` | N/A | Must be HTTPS in production. |
| `CORS_ALLOWED_ORIGINS` | Yes | No | `https://erp.example.com` | Quarterly review | Comma-separated allowlist, no wildcard. |
| `ENABLE_METRICS` | Yes | No | `true` | N/A | Required in production by validator. |
| `LOG_LEVEL` | Optional | No | `warn` | Quarterly | `debug/verbose` blocked in production. |
| `ERROR_REPORTING_WEBHOOK_URL` | Optional | Yes | provider URL | 180 days | Recommended for on-call escalation. |

---

## 2) Frontend (`irrigation_erp_frontend`)

| Variable | Required | Secret | Production default / expected value | Rotation cadence | Notes |
|---|---|---|---|---|---|
| `BACKEND_URL` | Yes | No | `https://erp-api.example.com` | N/A | Build/start fails if missing or invalid URL. |
| `NEXT_PUBLIC_APP_ENV` | Yes | No | `production` | N/A | Must be one of development/test/staging/production. |
| `NEXT_PUBLIC_AUTH_EXPOSE_RESET_TOKEN` | Yes | No | `false` | N/A | Must remain false outside development. |

---

## 3) Nginx edge (`deployment/staging/nginx/nginx.conf` as production template)

Nginx is currently file-config driven (no mandatory env vars). For production hardening, manage these settings via IaC/config-as-code and review quarterly:

| Setting | Required | Secret | Production value | Rotation cadence | Notes |
|---|---|---|---|---|---|
| `X-Frame-Options` header | Yes | No | `DENY` | Quarterly review | Clickjacking protection. |
| `X-Content-Type-Options` header | Yes | No | `nosniff` | Quarterly review | MIME sniffing protection. |
| `Referrer-Policy` header | Yes | No | `strict-origin-when-cross-origin` | Quarterly review | Privacy baseline. |
| `Permissions-Policy` header | Yes | No | `camera=(), microphone=(), geolocation=()` | Quarterly review | Restrict browser capabilities. |
| `limit_req_zone` auth limit | Yes | No | `30r/m`, burst `20` | Quarterly review | Edge throttling for auth routes in addition to backend limiter. |
| Access log format | Yes | No | JSON with `request_id`, upstream timing | N/A | Required for on-call correlation. |

---

## 4) PostgreSQL

| Variable | Required | Secret | Production default / expected value | Rotation cadence | Notes |
|---|---|---|---|---|---|
| `POSTGRES_DB` | Yes | No | `irrigation_erp` | N/A | Database name. |
| `POSTGRES_USER` | Yes | No | `erp_user` | N/A | Application DB user. |
| `POSTGRES_PASSWORD` | Yes | Yes | 16+ chars from secret manager | 90 days | Rotate with staged connection update. |
| `PGDATA` | Optional | No | image default | N/A | Explicit only if custom volume layout is required. |

---

## 5) Redis

| Variable | Required | Secret | Production default / expected value | Rotation cadence | Notes |
|---|---|---|---|---|---|
| `REDIS_PASSWORD` | Strongly recommended | Yes | 16+ chars (ACL user/password) | 90 days | Use authenticated Redis for rate-limit store. |
| `REDIS_APPENDONLY` | Optional | No | `yes` | N/A | Persistence preference (for managed service, provider-specific). |
| `REDIS_MAXMEMORY_POLICY` | Optional | No | `allkeys-lru` (or provider policy) | Quarterly review | Avoid hard evictions of critical keys where possible. |

---

## Secret rotation cadence summary

| Secret | Recommended cadence | Triggered early rotation events |
|---|---|---|
| JWT access/refresh secrets | Every 60 days | suspected token leak, auth anomaly spike |
| SMTP password | Every 90 days | provider compromise, repeated auth failures |
| PostgreSQL password | Every 90 days | DB access incident, credential sharing event |
| Redis password | Every 90 days | unauthorized access signals |
| App encryption key | Every 180 days (planned) | cryptographic incident, key custody concern |

> Note: App encryption key rotation is operationally sensitive because encrypted 2FA secrets are tied to the active key. Execute only with dedicated maintenance procedure and re-enrollment plan.
