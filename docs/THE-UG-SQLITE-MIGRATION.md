# THE UG — SQLite migration plan

This branch is the isolated working branch for converting the Testify fork into THE UG.

## Current baseline (inspected)

- Node.js >= 24.11.0; TypeScript; Discord.js 14.
- Bot and dashboard are separate workspaces; the production build compiles shared, bot, and dashboard packages.
- Mongoose is a production dependency.
- mongodb-memory-server-core is a development dependency.
- CI currently provisions MongoDB for bot tests and sets REQUIRE_DB_TESTS=1.
- The database migration is cross-cutting: schemas, repositories, startup/connection lifecycle, tests, and dashboard-facing data access must move together.

## Migration guardrails

1. Do not remove Mongoose or MongoDB test tooling until all runtime imports and tests have been migrated.
2. Keep command, event, dashboard, and shared-package behavior stable. Database changes must not silently drop existing settings or user data.
3. Use a single SQLite connection with explicit lifecycle management, parameterized SQL, foreign keys enabled, and indexed lookup columns.
4. Prefer transactions for multi-record operations and migrations. Make schema migrations versioned and repeatable.
5. Store timestamps consistently (UTC epoch milliseconds or ISO-8601, selected once and documented).
6. Never commit tokens, .env files, production databases, or private credentials.
7. Preserve the existing CI quality gates; replace the MongoDB service/cache with SQLite-specific tests only after database tests are ported.

## Required implementation sequence

### Phase 1 — inventory and contract mapping
- Enumerate every Mongoose schema/model, repository, direct query, aggregation, hook, and transaction.
- Record each model's fields, defaults, indexes, references, uniqueness rules, and deletion behavior.
- Map each model to SQLite tables and identify JSON fields that need normalized child tables or validated JSON storage.
- Identify dashboard and bot call sites that depend on Mongoose document methods.

### Phase 2 — database foundation
- Select a Node 24-compatible SQLite driver and add it with a lockfile update.
- Add connection/configuration, typed query helpers, transaction support, migration runner, and graceful shutdown.
- Enable PRAGMA foreign_keys and choose a safe journal/busy-timeout policy.
- Add a migration metadata table and an initial schema migration.

### Phase 3 — repository-by-repository port
- Port one repository/model group at a time behind stable service interfaces.
- Preserve sorting, pagination, defaults, uniqueness, upsert, and cascade semantics.
- Add tests for each repository, including empty state, duplicate keys, concurrent writes, and rollback.
- Avoid a mixed MongoDB/SQLite runtime unless a deliberate temporary adapter is documented.

### Phase 4 — tests, CI, and cleanup
- Replace MongoDB-memory-server test setup with isolated temporary SQLite databases.
- Update CI to run database migrations and all DB tests on supported runners.
- Remove Mongoose, MongoDB imports, environment variables, caches, and scripts only when searches show no remaining references.
- Run typecheck, lint, formatting, bot tests, dashboard tests, and full production build.

### Phase 5 — THE UG branding and release
- Update package metadata, docs, dashboard branding, embeds, and default bot identity consistently.
- Keep upstream license and attribution notices.
- Verify fresh install, restart persistence, database upgrade from an earlier schema, and production startup.

## Exit criteria

- No runtime MongoDB/Mongoose dependency or connection path remains.
- Every former model has a documented SQLite schema and tested repository implementation.
- Existing bot and dashboard features pass tests and production build.
- CI is green and a clean deployment can start using only the documented SQLite configuration.

## Current status

Planning and baseline inspection only. No database runtime code has been replaced yet; this branch deliberately avoids a partial migration that could break the bot.
