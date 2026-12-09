# Backend instructions

Read root AGENTS.md and docs/backend-implementation.md. Backend implementation is now authorized. Use the existing modular TypeScript, Next.js route boundary, PostgreSQL/Prisma and Better Auth. This folder owns package.json/package-lock.json. Run clean installs/audits here; root shortcuts cover both dependency roots.

Use versioned reviewed SQL migrations with scripts/migrate.ts, advisory locking and SHA256 drift detection; never edit an applied migration or run tests against the real app database. Update schema.prisma with SQL changes and regenerate the ignored client. Use DATABASE_URL ending in _test for the real integration/HTTP suite, after frontend build and test migration.

Enforce role/shop policies in services and APIs. Workers see selling prices only. Owner/admin control products, costs, receiving, labels, salaries and expenses; admin additionally creates owner/admin accounts and views system activity. Server session identity is authoritative. No public registration, secrets in logs, unvalidated money, client-supplied cost authority or private receipt access without checks.

Preserve stock/money transactionality, unique retry keys, request equality checks, immutable bill snapshots, audited actions and outbox events. Do not count unpaid bills or receipt uploads as verified revenue. Do not claim cloud sync until a sender/receiver/recovery path is implemented and tested. Preserve existing concurrent-allocation and rollback tests.
