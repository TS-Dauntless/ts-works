# Database Schema — ts-works

> Canonical reference for all database schemas (PostgreSQL + DynamoDB).

---

## Document Version Control

| Version | Date       | Author | Summary                              |
|---------|------------|--------|--------------------------------------|
| 1.3.0   | 2026-05-31 | System | Switch all PKs from UUIDv4 to UUIDv7 (time-sortable) via pg_uuidv7 |
| 1.2.0   | 2026-05-31 | System | Multi-source migrations (baseline, mothership, ships, lab-rats) |
| 1.1.0   | 2026-05-31 | System | Add website origin tracking, user_website_activity table, audit archival script |
| 1.0.0   | 2026-05-31 | System | Initial schema — Users, Auth, Sessions, Tokens, Rate Limiting, Audit |

---

## Conventions

- **Naming**: `snake_case` for all tables, columns, and indexes.
- **Primary Keys**: UUIDv7 stored as `UUID` type. Column named `id`. Generated via `uuid_generate_v7()` (time-sortable, monotonic).
- **Timestamps**: All tables include `created_at` and `updated_at` (`TIMESTAMPTZ`, default `NOW()`).
- **Soft Deletes**: All tables include `deleted_at` (`TIMESTAMPTZ`, nullable). `NULL` = active.
- **Indexes**: Prefixed with `idx_{table}_{column(s)}`.
- **Constraints**: Prefixed with `fk_{table}_{ref_table}`, `uq_{table}_{column}`, `chk_{table}_{rule}`.
- **Migrations**: Sequential numbered files `VXXX__description.sql` (up) / `VXXX__description.down.sql` (down).
- **Enums**: Stored as PostgreSQL `ENUM` types, prefixed with `enum_`.

---

## Architecture Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Primary DB | PostgreSQL 16.x | ACID, relations, complex queries |
| UUID Version | v7 (pg_uuidv7) | Time-sortable, natural ordering, index-friendly |
| Offload DB | DynamoDB | High-freq lookups, TTL auto-cleanup |
| Soft Deletes | Everywhere | No data loss, audit compliance |
| OAuth Tokens | PostgreSQL (encrypted) | Infrequent access, needs relations |
| Audit Retention | 7 days in PG → S3 archive | Cost + compliance |
| Session Limit | 10 max per user | Security + resource control |
| Rate Limiting | All endpoints, generous | DDoS protection without UX harm |
| Multi-tenancy | Single tenant | Current scope |

---

## PostgreSQL Schema

### 1. User Management

#### `users`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK, DEFAULT uuid_generate_v7() | |
| email | VARCHAR(320) | NOT NULL, UNIQUE | RFC 5321 max |
| username | VARCHAR(64) | NOT NULL, UNIQUE | |
| status | enum_user_status | NOT NULL, DEFAULT 'pending' | pending/active/suspended/deactivated |
| origin_website | enum_website | NOT NULL, DEFAULT 'mothership' | Which website user signed up from |
| email_verified_at | TIMESTAMPTZ | NULL | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | |
| deleted_at | TIMESTAMPTZ | NULL | Soft delete |

#### `user_profiles`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id, UNIQUE | 1:1 |
| display_name | VARCHAR(128) | NULL | |
| avatar_url | TEXT | NULL | |
| bio | TEXT | NULL | |
| timezone | VARCHAR(64) | DEFAULT 'UTC' | |
| locale | VARCHAR(16) | DEFAULT 'en' | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

#### `roles`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| name | VARCHAR(64) | NOT NULL, UNIQUE | |
| description | TEXT | NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

#### `permissions`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| resource | VARCHAR(128) | NOT NULL | e.g. 'users', 'posts' |
| action | VARCHAR(64) | NOT NULL | e.g. 'read', 'write', 'delete' |
| description | TEXT | NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

#### `user_roles`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id | |
| role_id | UUID | FK → roles.id | |
| assigned_by | UUID | FK → users.id, NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

#### `role_permissions`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| role_id | UUID | FK → roles.id | |
| permission_id | UUID | FK → permissions.id | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

---

### 2. Auth Management

#### `user_credentials`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id, UNIQUE | 1:1 |
| password_hash | TEXT | NOT NULL | argon2id |
| algorithm | VARCHAR(32) | NOT NULL, DEFAULT 'argon2id' | |
| last_changed_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

#### `oauth_connections`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id | |
| provider | VARCHAR(64) | NOT NULL | google, github, etc. |
| provider_user_id | VARCHAR(256) | NOT NULL | |
| access_token_enc | TEXT | NULL | Encrypted at rest |
| refresh_token_enc | TEXT | NULL | Encrypted at rest |
| token_expires_at | TIMESTAMPTZ | NULL | |
| scopes | TEXT | NULL | Comma-separated |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

#### `mfa_settings`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id | |
| method | enum_mfa_method | NOT NULL | totp/webauthn/sms |
| secret_enc | TEXT | NULL | Encrypted TOTP secret |
| backup_codes_enc | TEXT | NULL | Encrypted JSON array |
| is_enabled | BOOLEAN | NOT NULL, DEFAULT false | |
| verified_at | TIMESTAMPTZ | NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

#### `login_attempts`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id, NULL | NULL if unknown user |
| email | VARCHAR(320) | NULL | Attempted email |
| website | enum_website | NOT NULL, DEFAULT 'mothership' | Which website the attempt was from |
| ip_address | INET | NOT NULL | |
| user_agent | TEXT | NULL | |
| success | BOOLEAN | NOT NULL | |
| failure_reason | VARCHAR(128) | NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

---

### 3. Website Activity Tracking

#### `user_website_activity`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id | |
| website | enum_website | NOT NULL | Which website |
| first_login_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | First time user logged in to this site |
| last_login_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Most recent login |
| last_visited_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Most recent page visit |
| visit_count | INTEGER | NOT NULL, DEFAULT 1 | Total visits |
| login_count | INTEGER | NOT NULL, DEFAULT 1 | Total logins |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

> **Unique constraint**: One row per (user_id, website) where deleted_at IS NULL. On each login/visit, `UPDATE` the existing row rather than inserting a new one.

---

### 4. Supporting Tables

#### `email_verifications`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id | |
| token_hash | VARCHAR(128) | NOT NULL, UNIQUE | SHA-256 of token |
| expires_at | TIMESTAMPTZ | NOT NULL | |
| verified_at | TIMESTAMPTZ | NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

#### `password_reset_requests`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id | |
| token_hash | VARCHAR(128) | NOT NULL, UNIQUE | SHA-256 of token |
| expires_at | TIMESTAMPTZ | NOT NULL | |
| used_at | TIMESTAMPTZ | NULL | |
| ip_address | INET | NOT NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

#### `user_settings`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id | |
| settings | JSONB | NOT NULL, DEFAULT '{}' | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

---

### 5. Audit & Version Control

#### `audit_logs`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| user_id | UUID | NULL | NULL for system actions |
| action | VARCHAR(128) | NOT NULL | e.g. 'user.created', 'role.assigned' |
| entity_type | VARCHAR(128) | NOT NULL | |
| entity_id | UUID | NULL | |
| old_values | JSONB | NULL | Before state |
| new_values | JSONB | NULL | After state |
| ip_address | INET | NULL | |
| user_agent | TEXT | NULL | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | |
| archived_at | TIMESTAMPTZ | NULL | Set when moved to S3 |
| deleted_at | TIMESTAMPTZ | NULL | |

> **Retention**: Rows older than 7 days are archived to S3 as daily partitioned JSON files (`s3://bucket/audit-logs/YYYY/MM/DD/logs.jsonl`), then `archived_at` is set.

#### `entity_versions`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | UUID | PK | |
| entity_type | VARCHAR(128) | NOT NULL | |
| entity_id | UUID | NOT NULL | |
| version | INTEGER | NOT NULL | Auto-increment per entity |
| data | JSONB | NOT NULL | Full snapshot |
| changed_by | UUID | FK → users.id, NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | |
| deleted_at | TIMESTAMPTZ | NULL | |

---

### 6. Migration Tracking

#### `schema_migrations`
| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| source | VARCHAR(32) | PK, NOT NULL | Migration source: baseline, mothership, ships, lab-rats |
| source_name | VARCHAR(128) | PK, NOT NULL | Source identifier: core, mothership, {ship-name}, {rat-name} |
| version | INTEGER | PK, NOT NULL | Migration version number (scoped per source+name) |
| name | VARCHAR(256) | NOT NULL | Migration description |
| applied_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | |
| checksum | VARCHAR(64) | NOT NULL | SHA-256 of migration file |
| execution_time_ms | INTEGER | NULL | |

- **Primary Key**: `(source, source_name, version)` — composite, allowing independent version sequences per source.
- **Index**: `idx_schema_migrations_source` on `(source, source_name)` for fast lookups.

**Migration Sources & Directories**:
| Source | source_name | Directory |
|--------|-------------|-----------|
| baseline | core | `duct-tape/db/migrations/postgres/` |
| mothership | mothership | `mothership/db/migrations/postgres/` |
| ships | {ship-name} | `ships/{name}/db/migrations/postgres/` |
| lab-rats | {rat-name} | `lab-rats/{name}/db/migrations/postgres/` |

**Execution Order**: baseline/core → mothership → ships (alphabetical) → lab-rats (alphabetical)

**Ships Graduation**: When migrating a ship, the migrator checks if a lab-rat with the same name exists (graduated from lab-rats → ships). If neither a lab-rat folder nor applied lab-rat migrations exist, an orphan warning is shown.

---

## DynamoDB Schema

### 6. Sessions Table (`ts_works_sessions`)

| Attribute | Type | Key | Notes |
|-----------|------|-----|-------|
| session_id | S | PK | UUIDv4 |
| user_id | S | GSI1-PK | |
| created_at | N | GSI1-SK | Epoch ms |
| device_info | S | | JSON: browser, os, device |
| ip_address | S | | |
| last_active_at | N | | Epoch ms |
| is_revoked | BOOL | | Default false |
| ttl | N | | TTL attribute — epoch seconds |

- **GSI1**: `user_id` (PK) + `created_at` (SK) — lookup all sessions for a user.
- **Max sessions**: App enforces 10 max. On new login, oldest revoked via GSI1.

### 7. Tokens Table (`ts_works_tokens`)

| Attribute | Type | Key | Notes |
|-----------|------|-----|-------|
| token_hash | S | PK | SHA-256 of actual token |
| user_id | S | GSI1-PK | |
| token_type | S | GSI1-SK | refresh/verify/reset/access |
| is_revoked | BOOL | | Default false |
| metadata | S | | JSON |
| created_at | N | | Epoch ms |
| ttl | N | | TTL attribute — epoch seconds |

- **GSI1**: `user_id` (PK) + `token_type` (SK) — revoke all tokens by type.

### 8. Rate Limiting Table (`ts_works_rate_limits`)

| Attribute | Type | Key | Notes |
|-----------|------|-----|-------|
| identifier | S | PK | Pattern: `{type}#{value}#{endpoint}` |
| window_start | N | SK | Epoch seconds of window start |
| count | N | | Atomic counter |
| window_size_seconds | N | | Window duration |
| limit_max | N | | Max allowed in window |
| ttl | N | | TTL = window_start + window_size + buffer |

**Rate limit defaults (generous):**
| Endpoint Category | Window | Max Requests |
|-------------------|--------|--------------|
| General API | 60s | 120 |
| Auth (login/register) | 60s | 10 |
| Password Reset | 3600s | 5 |
| Email Verification | 3600s | 5 |
| File Upload | 60s | 20 |

---

## S3 Audit Archive Structure

```
s3://{bucket}/audit-logs/tsworks/
  └── {YYYY}/
      └── {MM}/
          └── {DD}/
              ├── postgres_audit_{YYYY-MM-DD}_{part}_{timestamp}.jsonl.gz
              └── server_audit_{YYYY-MM-DD}_{timestamp}.log.gz
```

- **postgres_audit_***: DB audit logs from `audit_logs` table (archived once the day completes, deleted from PG after 7 days)
- **server_audit_***: API server request/application logs (archived daily, local files removed after 7 days)

**DB Archival**: `duct-tape/db/scripts/archive-audit-logs.js`
```bash
S3_BUCKET=my-bucket DB_PASSWORD=... node duct-tape/db/scripts/archive-audit-logs.js
```

**Server Log Archival**: `duct-tape/server/scripts/archive-server-logs.js`
```bash
S3_BUCKET=my-bucket node duct-tape/server/scripts/archive-server-logs.js
```

---

## Entity Relationship Summary

```
users ─────┬──── user_profiles (1:1)
            ├──── user_credentials (1:1)
            ├──── user_roles (M:N via roles)
            ├──── oauth_connections (1:N)
            ├──── mfa_settings (1:N)
            ├──── user_settings (1:1)
            ├──── user_website_activity (1:N, one per website)
            ├──── login_attempts (1:N)
            ├──── email_verifications (1:N)
            ├──── password_reset_requests (1:N)
            ├──── audit_logs (1:N)
            └──── entity_versions (via changed_by)

roles ──────┬──── role_permissions (M:N via permissions)
             └──── user_roles
```

---

## Change Log

### v1.1.0 (2026-05-31)
- Added `enum_website` type (values: 'mothership')
- Added `origin_website` column to `users` table
- Added `website` column to `login_attempts` table
- New table: `user_website_activity` — tracks per-user per-website login/visit history
- Added audit log archival script (`scripts/archive-audit-logs.js`)
- S3 path: `s3://{bucket}/audit-logs/tsworks/YYYY/MM/DD/`

### v1.0.0 (2026-05-31)
- Initial schema creation
- PostgreSQL: 15 tables covering users, auth, RBAC, audit, versioning
- DynamoDB: 3 tables for sessions, tokens, rate limiting
- S3 audit archive structure defined
- Migration system with up/down support
