# AWS Migration Guide

This guide covers migrating the platform from the Azure MVP setup to a production-grade AWS architecture. It follows a lift-and-migrate approach: move data first, switch storage drivers, update DNS, then decommission Azure resources.

---

## Target AWS Architecture

```
Internet
  │
  ▼
Route 53 (wildcard A/ALIAS record *.yourdomain.com)
  │
  ▼
Application Load Balancer (ACM wildcard cert)
  ├── /api/*  → ECS Service: API (Fastify)
  └── /*      → ECS Service: Storefront (Nuxt 3 SSR)
        │
        ├── RDS PostgreSQL (Multi-AZ for production)
        ├── ElastiCache Redis (single-node for MVP, cluster mode for scale)
        ├── S3 bucket (uploads) + CloudFront distribution (ASSET_BASE_URL)
        └── ECR (private container image registry)
              │
        Secrets Manager (all env vars injected at task launch)
```

**Static admin SPAs:**

- `apps/admin` and `apps/superadmin` deploy to **S3 + CloudFront** (static hosting) or **AWS Amplify Hosting** as an alternative to Azure Static Web Apps.

---

## Component Responsibilities

- **ECS Fargate** runs API and Storefront containers without managing EC2 instances. Use EC2 launch type if you need persistent Redis on the same host or require more cost control.
- **Application Load Balancer (ALB)** routes traffic by path prefix. A single HTTPS listener (port 443) with two target groups handles both services.
- **ACM** provides the wildcard TLS certificate (`*.yourdomain.com`). DNS validation via Route 53 is fully automated.
- **RDS PostgreSQL** is a managed, Multi-AZ database. Enable automated backups and point-in-time restore.
- **ElastiCache Redis** replaces the Redis container on the VM. Use the `cache.t3.micro` node for MVP.
- **S3** stores all uploaded assets. **CloudFront** serves assets globally and provides the `ASSET_BASE_URL`.
- **Secrets Manager** stores all environment variables as a single JSON secret. The ECS task definition references the secret ARN; values are injected as environment variables at launch.
- **ECR** stores Docker images. CI/CD pipelines push tagged images here; ECS pulls from ECR.

---

## Step-by-Step Migration

### Step 1: Migrate PostgreSQL Data (Azure → RDS)

**1a. Take a logical dump from Azure PostgreSQL:**

```bash
# On your local machine or the Azure VM
pg_dump \
  --no-owner \
  --no-acl \
  --format=custom \
  --file=platform_$(date +%Y%m%d).dump \
  "$DATABASE_URL"
```

**1b. Create the RDS instance:**

1. Create a PostgreSQL 15 RDS instance in your chosen VPC and subnet group.
2. Enable Multi-AZ for production. Single-AZ is acceptable for initial migration testing.
3. Set the initial database name (e.g. `platform`).
4. Note the endpoint hostname.

**1c. Restore the dump to RDS:**

```bash
pg_restore \
  --no-owner \
  --no-acl \
  --dbname="postgresql://adminuser:password@your-rds-endpoint:5432/platform" \
  platform_$(date +%Y%m%d).dump
```

**1d. Verify row counts:**

```bash
psql "postgresql://adminuser:password@your-rds-endpoint:5432/platform" \
  -c "SELECT schemaname, tablename, n_live_tup FROM pg_stat_user_tables ORDER BY n_live_tup DESC;"
```

Compare totals against the Azure source.

---

### Step 2: Copy Blobs from Azure Blob Storage to S3

Use `rclone` for a straightforward cross-cloud copy. It handles large files, retries, and checksum verification.

**Install and configure rclone:**

```bash
# Install rclone
curl https://rclone.org/install.sh | sudo bash

# Configure Azure Blob remote
rclone config create azure-src azureblob \
  account "yourazureaccount" \
  key "your-azure-storage-key"

# Configure S3 remote
rclone config create aws-dst s3 \
  provider AWS \
  access_key_id "YOUR_AWS_ACCESS_KEY_ID" \
  secret_access_key "YOUR_AWS_SECRET_ACCESS_KEY" \
  region "us-east-1"
```

**Copy all blobs:**

```bash
rclone sync \
  azure-src:uploads \
  aws-dst:your-s3-bucket-name/uploads \
  --progress \
  --checksum \
  --transfers 32
```

Run this command twice: once well before cutover to do the bulk copy, and once immediately before switching DNS to pick up any files uploaded in the interim.

Alternatively, use `azcopy` with an S3 destination if you prefer a Microsoft-supported tool:

```bash
azcopy copy \
  "https://youraccount.blob.core.windows.net/uploads?<SAS_TOKEN>" \
  "https://s3.amazonaws.com/your-s3-bucket/uploads" \
  --recursive
```

---

### Step 3: Switch the Storage Driver

Update the following environment variables in Secrets Manager (create a new version of the secret):

```json
{
  "STORAGE_DRIVER": "s3",
  "S3_BUCKET": "your-s3-bucket-name",
  "S3_REGION": "us-east-1",
  "S3_ACCESS_KEY_ID": "YOUR_AWS_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY": "YOUR_AWS_SECRET_ACCESS_KEY",
  "ASSET_BASE_URL": "https://your-cloudfront-distribution.cloudfront.net"
}
```

Remove the `AZURE_*` variables. Force a new ECS task deployment to pick up the updated secret:

```bash
aws ecs update-service \
  --cluster your-cluster \
  --service api \
  --force-new-deployment

aws ecs update-service \
  --cluster your-cluster \
  --service storefront \
  --force-new-deployment
```

---

### Step 4: Update ASSET_BASE_URL to CloudFront

After creating the CloudFront distribution with your S3 bucket as the origin:

1. Set `ASSET_BASE_URL` to the CloudFront distribution domain: `https://dXXXXXXXXXXXX.cloudfront.net`.
2. Optionally configure a CNAME: `assets.yourdomain.com` → CloudFront domain. Update `ASSET_BASE_URL` to use the CNAME.
3. Ensure the CloudFront origin access control (OAC) policy grants CloudFront read access to the S3 bucket. The bucket itself should remain private.

---

### Step 5: Update DNS

Before switching DNS, verify the new stack is healthy by testing against the ALB DNS name directly (using `curl -H "Host: yourdomain.com" http://your-alb-dns.elb.amazonaws.com/api/health`).

When ready:

1. In Route 53, create an A record (ALIAS) for `yourdomain.com` and `*.yourdomain.com` pointing to the ALB.
2. Lower the TTL to 60 seconds at least 24 hours before the cutover to minimize propagation delay.
3. After confirming traffic is flowing through AWS, delete the Azure DNS A records pointing to the VM.

---

### Step 6: Update CORS_ORIGINS

The admin and superadmin SPAs now have new hostnames (AWS Amplify or S3+CloudFront domains, or custom domains). Update `CORS_ORIGINS` in Secrets Manager to include the new origins:

```
CORS_ORIGINS=https://admin.yourdomain.com,https://superadmin.yourdomain.com
```

Force a new ECS deployment to apply the change.

---

### Step 7: Smoke Test

Run the following checks after DNS propagation:

- `curl https://yourdomain.com/api/health` returns `200 OK`.
- A known tenant storefront (`https://{slug}.yourdomain.com`) loads correctly.
- Upload an image in the admin panel; confirm it appears at the CloudFront `ASSET_BASE_URL`.
- Log in to the superadmin panel; confirm tenant list is intact.
- Place a test order end-to-end.
- Check CloudWatch metrics for ECS task health and ALB 5xx error rates.

---

## Tenant URL Schemes on AWS

### Option A: Subdomains with Wildcard DNS

**Route 53 configuration:**

1. Create a wildcard ALIAS record: `*.yourdomain.com` → ALB DNS name.
2. Create an ALIAS record: `yourdomain.com` → ALB DNS name.

**ACM wildcard certificate:**

1. Request a certificate in ACM for `*.yourdomain.com` and `yourdomain.com` (both SANs in a single cert).
2. Use DNS validation; ACM creates CNAME records in Route 53 automatically.
3. Attach the certificate to the ALB HTTPS listener.

**TenantResolver configuration:**
Set `PLATFORM_BASE_DOMAIN=yourdomain.com`. `TenantResolver` extracts the slug by stripping the base domain from the `Host` header. No additional configuration is required.

### Option B: Custom Domains via TenantDomain Table

For tenants who bring their own domain:

**ALB configuration:**
The ALB accepts all HTTPS traffic regardless of hostname (the wildcard certificate covers `*.yourdomain.com`; custom domains require additional certificates or SNI-based routing).

For custom domains, two options exist:

1. **ACM + ALB SNI:** Request an ACM certificate for each custom domain (or use wildcard certs per tenant's domain). Add a new ALB listener rule or use the default rule with SNI-based certificate selection. ACM supports up to 25 certificates per ALB listener.

2. **CloudFront in front of ALB:** Use a CloudFront distribution per tenant domain. CloudFront handles SNI and ACM certificates. Origin is the ALB.

**TenantResolver configuration:**
Same as the Azure Option B: check the `TenantDomain` table first, fall back to subdomain extraction, and honor the `X-Tenant-Slug` header override.

---

## Zero-Downtime Migration Notes

- **Database cutover window:** Schedule the final `pg_dump` and `pg_restore` during the lowest-traffic window. For a true zero-downtime migration, consider using AWS Database Migration Service (DMS) with ongoing replication, then cut over when replication lag is near zero.
- **Storage:** Run `rclone sync` twice. The second run (immediately before DNS cutover) only copies the delta. New uploads during the window will land on Azure; they will be synced in the final run.
- **DNS TTL:** Lower TTL to 60 seconds well in advance. After cutover, some clients will still hit the Azure VM for up to the old TTL duration. Keep the Azure VM running for at least 24 hours post-cutover.
- **ECS rolling deployments:** ECS Fargate uses rolling updates by default. Set `minimumHealthyPercent: 100` and `maximumPercent: 200` to ensure old tasks stay up until new tasks pass health checks.
- **Feature flags:** If the application supports feature flags, disable any feature that writes to storage during the migration window to simplify the delta sync.
- **Rollback plan:** Keep the Azure VM and PostgreSQL instance running until the smoke test passes and you have monitored AWS for at least 48 hours. Rollback is a DNS revert (TTL-dependent).
