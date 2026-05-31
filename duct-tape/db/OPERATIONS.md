# Database Setup & Operations Log

> Every action taken to provision the ts-works database infrastructure.

---

## Environment

| Item | Value |
|------|-------|
| PostgreSQL Version | 16.13 |
| Host | localhost |
| Port | 5432 |
| Database | `ts_works` |
| Application User | `ts_works_admin` |
| Schema | `public` |
| Encoding | UTF-8 |

---

## Steps Performed (2026-05-31)

### Step 1: Create PostgreSQL User

```sql
CREATE USER ts_works_admin WITH PASSWORD 'ts_works_secure_pwd_2026' CREATEDB;
```

- User created with `CREATEDB` privilege (for test DB creation if needed).
- Password should be rotated and stored in a secrets manager for production.

### Step 2: Create Database

```sql
CREATE DATABASE ts_works
  OWNER ts_works_admin
  ENCODING 'UTF8'
  LC_COLLATE 'en_US.UTF-8'
  LC_CTYPE 'en_US.UTF-8'
  TEMPLATE template0;
```

### Step 3: Grant Privileges

```sql
GRANT ALL PRIVILEGES ON DATABASE ts_works TO ts_works_admin;
GRANT ALL ON SCHEMA public TO ts_works_admin;
```

### Step 4: Install Migrator Dependencies

```bash
cd duct-tape/db && npm install
```

Installs: `pg` (PostgreSQL client), `@aws-sdk/client-dynamodb`.

### Step 5: Run Migrations

```bash
DB_PASSWORD='ts_works_secure_pwd_2026' node migrator.js up
```

**Result**: 8 migrations applied successfully:

| Version | Name | Time |
|---------|------|------|
| V001 | create enum types | 6ms |
| V002 | create users | 35ms |
| V003 | create user profiles | 13ms |
| V004 | create rbac | 44ms |
| V005 | create auth tables | 60ms |
| V006 | create supporting tables | 51ms |
| V007 | create audit versioning | 51ms |
| V008 | seed default roles | 6ms |

### Step 6: Verification

**Tables created (16):**
- `audit_logs`, `email_verifications`, `entity_versions`, `login_attempts`
- `mfa_settings`, `oauth_connections`, `password_reset_requests`, `permissions`
- `role_permissions`, `roles`, `schema_migrations`, `user_credentials`
- `user_profiles`, `user_roles`, `user_settings`, `users`

**Seed data confirmed:**
- 3 roles: admin, moderator, member
- 9 permissions: users (read/write/delete), roles (read/write/assign), audit (read), settings (read/write)
- Role-permission mappings applied

---

## Migrator Usage

```bash
cd duct-tape/db

# Apply all pending migrations
DB_PASSWORD='...' node migrator.js up

# Apply up to a specific version
DB_PASSWORD='...' node migrator.js up --target=5

# Rollback last migration
DB_PASSWORD='...' node migrator.js down

# Rollback to a specific version
DB_PASSWORD='...' node migrator.js down --target=3

# Check status
DB_PASSWORD='...' node migrator.js status

# Create new migration
node migrator.js create "add_notifications_table"
```

---

## DynamoDB Tables (Provisioned Separately)

Tables defined in `migrations/dynamodb/schema.json`. Run when AWS credentials are configured:

```bash
node migrations/dynamodb/create-tables.js
```

Tables: `ts_works_sessions`, `ts_works_tokens`, `ts_works_rate_limits`

---

## Security Notes

- The password `ts_works_secure_pwd_2026` is for local development only.
- For production: use IAM/secrets manager, rotate credentials, restrict network access.
- OAuth tokens (`access_token_enc`, `refresh_token_enc`) must be encrypted at the application layer before storage.
- MFA secrets (`secret_enc`, `backup_codes_enc`) must be encrypted at the application layer.

---

## Maintenance

### Audit Log Archival (Daily)
Rows older than 7 days should be archived to S3:
```
s3://{bucket}/audit-logs/YYYY/MM/DD/audit_YYYY-MM-DD_{partition}.jsonl.gz
```
After archival, set `archived_at = NOW()` on those rows.

### Index Maintenance
```sql
-- Analyze tables periodically
ANALYZE;

-- Check bloat
SELECT schemaname, tablename, n_dead_tup, n_live_tup
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC;
```
