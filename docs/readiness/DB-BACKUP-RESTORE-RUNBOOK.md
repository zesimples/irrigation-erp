# DB Backup / Restore Runbook (Irrigation ERP)

Scope: PostgreSQL backup and restore for `irrigation_erp_backend`.

## Prerequisites
- `pg_dump`, `pg_restore`, `psql` installed
- Valid `DATABASE_URL`
- Network access to target DB
- Maintenance window approved for restore operations

## Backup command
From backend directory:

```bash
cd /home/ze_simples/.openclaw/workspace/irrigation_erp_backend
export DATABASE_URL="postgresql://..."
./scripts/db/backup.sh ./backups
```

Artifacts:
- `./backups/irrigation_erp_<timestamp>.dump`
- `./backups/irrigation_erp_<timestamp>.dump.sha256`

## Restore command
> Restore is destructive to existing objects because `pg_restore --clean --if-exists` is used.

```bash
cd /home/ze_simples/.openclaw/workspace/irrigation_erp_backend
export DATABASE_URL="postgresql://...target..."
./scripts/db/restore.sh ./backups/irrigation_erp_<timestamp>.dump
```

## Post-restore checks
1. **Schema and migration state**
   ```bash
   npm run prisma:validate
   ```
2. **App boot check**
   ```bash
   npm run build
   ```
3. **API health + metrics**
   ```bash
   curl -f http://localhost:3000/health
   curl -f http://localhost:3000/metrics
   ```
4. **Auth smoke**
   ```bash
   curl -f -X POST http://localhost:3000/auth/login \
     -H 'content-type: application/json' \
     -d '{"email":"admin@irri-erp.local","password":"ChangeMe123!"}'
   ```

## Restore test checklist (record pass/fail)
- [ ] Backup file checksum verified (`sha256sum --check`)
- [ ] Restore command completed without SQL errors
- [ ] Prisma schema validates
- [ ] Backend starts cleanly
- [ ] `/health` returns 200
- [ ] `/metrics` returns text payload
- [ ] Login endpoint successful with seeded account
- [ ] Critical records sampled (customers, stock balances, work orders)

## Failure handling
- If restore fails midway, rebuild target DB and rerun restore from verified backup
- If app-level checks fail, compare schema (`prisma/schema.prisma`) vs restored objects and inspect migration table
- Escalate with timestamps, DB host, backup filename, and command output
