# Azure MVP Deployment Guide

This guide walks through deploying the platform on a minimal Azure footprint suitable for early-stage production: a single Linux VM running the application containers, managed PostgreSQL, Blob Storage, and Static Web Apps for the two admin SPAs.

---

## Architecture Overview

```
Internet
  │
  ▼
Azure DNS (wildcard A record *.yourdomain.com → VM public IP)
  │
  ▼
Linux VM (B2s — 2 vCPU, 4 GB RAM)
  ├── Caddy container          (ports 80/443, HTTPS termination, reverse proxy)
  ├── API container            (Fastify, internal port 3001)
  ├── Storefront container     (Nuxt 3 SSR, internal port 3000)
  └── Redis container          (internal port 6379, AOF persistence)
  │
  ├── Azure Database for PostgreSQL Flexible Server (external, managed)
  ├── Azure Blob Storage        (file/image uploads via StorageService)
  └── Azure Static Web Apps     (admin SPA on port 3002, superadmin SPA on port 3003)
```

**Component responsibilities:**

- **Caddy** handles TLS (Let's Encrypt via DNS-01 or HTTP-01 challenge), terminates HTTPS, and proxies `/api/*` → API container and `/*` → Storefront container.
- **API (Fastify)** serves all REST endpoints on `/api`. It resolves tenants via subdomain or `X-Tenant-Slug` header through `TenantResolver`.
- **Storefront (Nuxt 3 SSR)** renders tenant storefronts server-side, talks to the API internally.
- **Redis** provides session caching, job queues, and rate-limiting. Runs on the same VM with AOF persistence for durability.
- **PostgreSQL Flexible Server** is managed by Azure: automated backups, point-in-time restore, no VM patching required.
- **Azure Blob Storage** stores all tenant-uploaded assets. `StorageService` selects the Azure driver when `STORAGE_DRIVER=azure`.
- **Azure Static Web Apps** hosts the pre-built `dist/` output of the admin and superadmin Vue 3 SPAs with global CDN and free managed TLS.

---

## Step-by-Step Deployment

### 1. Provision Azure Resources

**PostgreSQL Flexible Server**

1. Create a Flexible Server instance (Burstable B1ms is sufficient for MVP).
2. Enable the `uuid-ossp` extension under Server Parameters → `azure.extensions`.
3. Note the host, port (5432), admin username, and password.
4. Under Networking, allow the VM's public IP (or use a VNet peering for private access).

**Azure Blob Storage**

1. Create a Storage Account (Standard LRS for MVP; upgrade to GRS before launch).
2. Create a container named `uploads` (or your preferred name). Set access to Private.
3. Note the account name, container name, and generate a SAS token or use a Managed Identity.

**Linux VM**

1. Create an Ubuntu 22.04 LTS VM (B2s: 2 vCPU, 4 GB RAM is the minimum; B2ms: 2 vCPU, 8 GB RAM is recommended).
2. Open inbound ports 80 and 443 in the Network Security Group.
3. Assign a static public IP.

**Azure Static Web Apps (admin and superadmin)**

1. Create two Static Web App resources (the Free tier is sufficient).
2. Connect each to your GitHub repository or deploy manually using the Azure Static Web Apps CLI.
3. For the admin SPA, set the app location to `apps/admin` and output location to `dist`.
4. For the superadmin SPA, set the app location to `apps/superadmin` and output location to `dist`.
5. Note the auto-generated hostnames (e.g. `blue-river-123.azurestaticapps.net`) or configure custom domains.

---

### 2. Install Docker on the VM

```bash
ssh azureuser@<VM_PUBLIC_IP>

sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg

sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

sudo usermod -aG docker azureuser
# Log out and back in for the group change to take effect
```

---

### 3. Copy Files to the VM

From your local machine:

```bash
scp docker-compose.prod.yml azureuser@<VM_PUBLIC_IP>:~/app/
scp infra/Caddyfile azureuser@<VM_PUBLIC_IP>:~/app/
```

Or clone the repository directly on the VM:

```bash
git clone https://github.com/your-org/storefront.git ~/app
```

---

### 4. Configure Environment Variables

Create `/home/azureuser/app/.env` on the VM. See the full variable reference in the [Environment Variables](#environment-variables) section below.

Restrict file permissions:

```bash
chmod 600 ~/app/.env
```

---

### 5. Run Database Migrations

```bash
cd ~/app

# Run migrations against Azure PostgreSQL
docker compose -f docker-compose.prod.yml run --rm api npx prisma migrate deploy
```

---

### 6. Seed Initial Data

```bash
# Create the superadmin account
docker compose -f docker-compose.prod.yml run --rm api node dist/scripts/seed-superadmin.js

# Create subscription plans
docker compose -f docker-compose.prod.yml run --rm api node dist/scripts/seed-plans.js
```

---

### 7. Start All Services

```bash
cd ~/app
docker compose -f docker-compose.prod.yml up -d

# Verify all containers are running
docker compose -f docker-compose.prod.yml ps

# Tail logs
docker compose -f docker-compose.prod.yml logs -f
```

---

### 8. Deploy the Admin SPAs

Build locally and push, or build in CI:

```bash
# Admin SPA
cd apps/admin
npm ci
VITE_API_BASE_URL=https://api.yourdomain.com npm run build
# Deploy dist/ to Azure Static Web Apps

# Superadmin SPA
cd apps/superadmin
npm ci
VITE_API_BASE_URL=https://api.yourdomain.com npm run build
# Deploy dist/ to Azure Static Web Apps
```

---

## Environment Variables

| Variable                  | Required    | Description                                                                                                                 |
| ------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                | Yes         | Set to `production`.                                                                                                        |
| `DATABASE_URL`            | Yes         | PostgreSQL connection string. Format: `postgresql://user:pass@host:5432/dbname?sslmode=require`                             |
| `REDIS_URL`               | Yes         | Redis connection string. Format: `redis://redis:6379` (service name within compose network).                                |
| `JWT_SECRET`              | Yes         | Secret used to sign JWT access tokens. Use at least 64 random bytes.                                                        |
| `APP_ENCRYPTION_KEY`      | Yes         | AES encryption key for sensitive fields at rest. Use exactly 32 bytes (hex-encoded: 64 chars).                              |
| `PLATFORM_BASE_DOMAIN`    | Yes         | Root domain. E.g. `yourdomain.com`. Tenant subdomains resolve as `{slug}.yourdomain.com`.                                   |
| `STORAGE_DRIVER`          | Yes         | Set to `azure` to use Azure Blob Storage.                                                                                   |
| `ASSET_BASE_URL`          | Yes         | Public base URL for uploaded assets. E.g. `https://youraccount.blob.core.windows.net/uploads`.                              |
| `AZURE_STORAGE_ACCOUNT`   | Yes (azure) | Azure Storage account name.                                                                                                 |
| `AZURE_STORAGE_KEY`       | Yes (azure) | Azure Storage account key or SAS token secret.                                                                              |
| `AZURE_STORAGE_CONTAINER` | Yes (azure) | Blob container name (e.g. `uploads`).                                                                                       |
| `SMTP_HOST`               | Yes         | SMTP server hostname for transactional email.                                                                               |
| `SMTP_PORT`               | Yes         | SMTP port (typically 587 for STARTTLS or 465 for SSL).                                                                      |
| `SMTP_USER`               | Yes         | SMTP authentication username.                                                                                               |
| `SMTP_PASS`               | Yes         | SMTP authentication password.                                                                                               |
| `SMTP_FROM`               | Yes         | From address for outgoing emails. E.g. `noreply@yourdomain.com`.                                                            |
| `CORS_ORIGINS`            | Yes         | Comma-separated list of allowed CORS origins. E.g. `https://admin.yourdomain.com,https://superadmin.yourdomain.com`.        |
| `VITE_API_BASE_URL`       | Build-time  | API base URL injected at SPA build time. E.g. `https://yourdomain.com/api`.                                                 |
| `API_BASE_URL`            | Yes (Nuxt)  | API base URL used by Nuxt SSR server-side fetch. Can be the internal Docker service URL for performance: `http://api:3001`. |
| `S3_BUCKET`               | No          | Only required if `STORAGE_DRIVER=s3`.                                                                                       |
| `S3_REGION`               | No          | Only required if `STORAGE_DRIVER=s3`.                                                                                       |
| `S3_ACCESS_KEY_ID`        | No          | Only required if `STORAGE_DRIVER=s3`.                                                                                       |
| `S3_SECRET_ACCESS_KEY`    | No          | Only required if `STORAGE_DRIVER=s3`.                                                                                       |
| `S3_ENDPOINT`             | No          | Only required for S3-compatible non-AWS endpoints.                                                                          |

---

## Tenant URL Schemes

### Option A: Subdomains with Wildcard DNS (Recommended for MVP)

Each tenant is accessible at `{slug}.yourdomain.com`.

**DNS setup:**

1. Create an A record: `*.yourdomain.com` → VM public IP.
2. Create an A record: `yourdomain.com` → VM public IP.

**Caddy wildcard TLS (DNS-01 challenge):**

Caddy must use the DNS-01 challenge to obtain a wildcard certificate because HTTP-01 cannot validate wildcard domains. Configure the Caddy DNS plugin for your DNS provider (e.g. `caddy-dns/azure` for Azure DNS):

```
*.yourdomain.com {
    tls {
        dns azure {
            tenant_id {env.AZURE_DNS_TENANT_ID}
            client_id {env.AZURE_DNS_CLIENT_ID}
            client_secret {env.AZURE_DNS_CLIENT_SECRET}
            subscription_id {env.AZURE_DNS_SUBSCRIPTION_ID}
            resource_group_name {env.AZURE_DNS_RESOURCE_GROUP}
        }
    }
    reverse_proxy storefront:3000
}

*.yourdomain.com/api/* {
    reverse_proxy api:3001
}
```

**TenantResolver configuration:**

Set `PLATFORM_BASE_DOMAIN=yourdomain.com`. `TenantResolver` extracts the subdomain from the `Host` header by stripping the base domain suffix. No additional configuration is required for this mode.

---

### Option B: Custom Domains via TenantDomain Table

Tenants bring their own domain (e.g. `shop.acmecorp.com`). The `TenantDomain` table maps arbitrary hostnames to tenant slugs.

**DNS setup (tenant's responsibility):**
The tenant creates a CNAME record: `shop.acmecorp.com` → `yourdomain.com`.

**Caddy on-demand TLS:**

Caddy can provision certificates for arbitrary domains on first request using on-demand TLS:

```
{
    on_demand_tls {
        ask http://api:3001/internal/validate-domain
        interval 2m
        burst 5
    }
}

:443 {
    tls {
        on_demand
    }
    reverse_proxy storefront:3000
}
```

The `ask` endpoint must return HTTP 200 if the hostname is a registered `TenantDomain`, and HTTP 4xx otherwise. This prevents Caddy from requesting certificates for arbitrary hostnames.

**TenantResolver configuration:**

`TenantResolver` must check the full `Host` header against the `TenantDomain` table first. If no match is found, it falls back to subdomain extraction. The resolver also accepts the `X-Tenant-Slug` header as an override (useful for server-side Nuxt fetches and internal service calls).

---

## Budget Alert Setup

1. In the Azure Portal, navigate to **Cost Management + Billing** → **Budgets**.
2. Create a budget scoped to the resource group containing all platform resources.
3. Set the monthly amount (e.g. $150 USD for a B2s VM + Flexible Server + storage).
4. Add alert conditions at 80% (warning) and 100% (critical).
5. Configure action groups to send email alerts to the operations team.

Recommended: also enable **Cost anomaly alerts** under **Cost Management** → **Anomaly detection** to catch unexpected spikes.

---

## Backup Procedures

### PostgreSQL

Azure Database for PostgreSQL Flexible Server provides automated backups with point-in-time restore (default retention: 7 days). For additional protection, schedule a daily logical dump:

```bash
# /etc/cron.d/pg-backup
0 2 * * * azureuser pg_dump "$DATABASE_URL" | gzip > /backups/pg/$(date +\%Y-\%m-\%d).sql.gz
```

Upload to Blob Storage and retain for 30 days:

```bash
az storage blob upload \
  --account-name youraccount \
  --container-name backups \
  --name "pg/$(date +%Y-%m-%d).sql.gz" \
  --file "/backups/pg/$(date +%Y-%m-%d).sql.gz"
```

### Redis

Enable AOF (Append-Only File) persistence in `redis.conf` or via the Docker Compose command override:

```yaml
redis:
  image: redis:7-alpine
  command: redis-server --appendonly yes --appendfsync everysec
  volumes:
    - redis_data:/data
```

This ensures that at most one second of writes are lost on an unclean shutdown. For daily snapshots, copy the AOF file to Blob Storage.

### Azure Blob Storage

Enable **Blob versioning** and **Soft delete** on the storage account:

- Blob versioning: automatically retains previous versions on overwrite or delete.
- Soft delete: retains deleted blobs for a configurable number of days (recommended: 14 days).

Both options are available under the Storage Account → **Data protection** blade.

---

## Container Memory Footprint

Approximate RSS at idle under light load. Tune `deploy.resources.limits.memory` in `docker-compose.prod.yml` accordingly.

| Container                 | Approximate Idle Memory | Notes                                                                  |
| ------------------------- | ----------------------- | ---------------------------------------------------------------------- |
| `api` (Fastify)           | 120–180 MB              | Increases with active connections and plugin overhead.                 |
| `storefront` (Nuxt 3 SSR) | 200–350 MB              | Vue SSR renderer and module cache. The largest consumer.               |
| `redis`                   | 20–40 MB                | Grows with cached key count; set `maxmemory` and an eviction policy.   |
| `caddy`                   | 30–60 MB                | Includes TLS session cache.                                            |
| **Total**                 | **~370–630 MB**         | Fits comfortably on a B2s (4 GB RAM) with headroom for traffic spikes. |

A B2s (2 vCPU, 4 GB RAM) is the recommended minimum. Upgrade to a B2ms (2 vCPU, 8 GB RAM) if you observe memory pressure under sustained load or when running multiple workers.
