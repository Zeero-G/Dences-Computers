# Dences business backend

Backend modules run through Next.js route handlers in `frontend/src/app/api/`. There is no separate Express process. This folder owns its npm dependencies and lockfile: Prisma 7.10.1/PostgreSQL, Better Auth 1.7.30, Zod and bwip-js.

Use Node 24. Root `npm run setup` installs both lockfiles and generates the ORM client. Schema: `prisma/schema.prisma`; reviewed SQL: `prisma/migrations/`; server modules: `src/modules/`.

## Configuration and migrations

Set `DATABASE_URL` to an existing PostgreSQL database. `npm run db:migrate` from root executes each versioned SQL file transactionally under a PostgreSQL advisory lock and records its SHA256 in `DencesMigration`. Changed applied migrations fail closed. Do not edit an applied file or mix this runner with `prisma migrate deploy`; add a new SQL migration and update the Prisma schema, then regenerate the client. The initial schema includes nonnegative stock/cost/quantity constraints as well as unique barcodes/device identifiers/operation IDs.

For runtime, set a strong `BETTER_AUTH_SECRET` and exact `BETTER_AUTH_URL`. Extra trusted LAN origins may be supplied explicitly in `APP_ALLOWED_ORIGINS` (comma separated); no wildcard is accepted. Only enable `TRUST_PROXY=true` behind a proxy that overwrites forwarded headers. Default public request rate limiting is shared across the local installation when no trusted client IP is available.

Supply `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ characters), optionally `ADMIN_NAME`, and run `npm run db:bootstrap`. Bootstrap creates both empty shops and the first admin, with a correctly hashed Better Auth credential. It refuses to overwrite an existing admin. Sign-up through the public auth API is disabled. Owners can create worker accounts; only admin can create owner/admin accounts. Session access is rechecked against current roles/disabled state on every business request.

For this machine, `npm run local:setup` provisions a separate project-local development PostgreSQL instance. Its files live under `.local/`, not in system PostgreSQL. Production must supply its own managed credentials and backups.

## Business guarantees

- Selling prices are public/worker-visible. Unit acquisition costs, stock valuation, salaries, expenses and profit require owner/admin authorization; they are removed from worker/public DTOs.
- Receive stock with immutable supplier/cost details. Quantity stock is consumed FIFO; serialized devices preserve exact identifiers and acquisition cost.
- Sale, stock deduction, payments, document snapshot, audit and outbox records commit atomically. Serializable transactions retry serialization conflicts. No negative quantities, paid partial bills or duplicate retry effects.
- Unpaid bills do not allocate/deduct stock. Confirm payment before goods leave. Acceptance checks a linked paid bill covering the request items.
- Money is stored in integer LKR minor units. Issued bills snapshot names, prices, discounts, conditions, warranties, address and phone. Later edits do not rewrite old bills.
- Monthly salary payments are unique per employee/period and retry-safe; expenses are retry-safe. Reports use Colombo date boundaries and Monday weeks.
- Evidence is private byte storage in PostgreSQL with bounded upload and magic-signature checks; download is authorized, audited and forced attachment. No malware scanner or external object store is configured yet.

Run integration tests with a separate database whose name ends in `_test`: migrate it, build frontend, then `npm run test:backend`. The guard prevents accidental use of the normal app database. Fixtures are synthetic and remain in that disposable test database.

See [implementation scope](../docs/backend-implementation.md), [current architecture](../docs/architecture/current-system.md) and [Docker operation](../infra/docker/README.md).
