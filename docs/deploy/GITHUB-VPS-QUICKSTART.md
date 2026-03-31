# GitHub + VPS Quickstart (Remote Testing)

This package prepares a clean VPS deployment with Docker Compose and HTTPS via Caddy.

## 1) Create VPS
- Ubuntu 24.04
- 2 vCPU / 4 GB RAM / 80 GB disk
- Open ports: 22, 80, 443

## 2) Bootstrap server
SSH to server and run:

```bash
sudo bash /opt/irrigation-erp/scripts/deploy/bootstrap_vps.sh
```

If repo not cloned yet:

```bash
sudo mkdir -p /opt
sudo chown -R $USER:$USER /opt
git clone <YOUR_GITHUB_REPO_URL> /opt/irrigation-erp
sudo bash /opt/irrigation-erp/scripts/deploy/bootstrap_vps.sh
```

## 3) Production env file

```bash
cd /opt/irrigation-erp/deployment/production
cp .env.production.template .env.production
nano .env.production
```

Set required values:
- `APP_DOMAIN`
- DB password
- JWT secrets
- `APP_ENCRYPTION_KEY` (64 hex chars)
- SMTP settings

Generate secure values:

```bash
openssl rand -hex 32   # APP_ENCRYPTION_KEY
openssl rand -hex 48   # JWT_ACCESS_SECRET / JWT_REFRESH_SECRET
```

## 4) First deploy (manual)

```bash
cd /opt/irrigation-erp
bash scripts/deploy/deploy_prod.sh
```

Expected URL:
- `https://<APP_DOMAIN>`

## 5) GitHub Actions deploy setup
Add repository secrets:
- `VPS_HOST`
- `VPS_USER`
- `VPS_PORT` (optional, default 22)
- `VPS_SSH_KEY` (private key content)

Workflow file:
- `.github/workflows/irrigation-erp-deploy.yml`

After that, each push to `main` affecting app/deploy files can auto-deploy.

## 6) Smoke check

```bash
curl -I https://<APP_DOMAIN>/api/health
curl -I https://<APP_DOMAIN>/health/ready
```

## Notes
- Compose file: `deployment/production/docker-compose.prod.yml`
- Reverse proxy/TLS: `deployment/production/Caddyfile`
- Keep secrets out of git.
- For rollback: `git reset --hard <known-good-commit>` on VPS and rerun deploy script.
