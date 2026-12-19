# Dences business backend

Backend modules run through Next.js route handlers in `frontend/src/app/api/`. There is no separate Express process. This folder owns its npm dependencies and lockfile: Prisma 7.10.1/PostgreSQL, Better Auth 1.7.30, Zod and bwip-js.

Use Node 24. Root `npm run setup` installs both lockfiles and generates the ORM client. Schema: `prisma/schema.prisma`; reviewed SQL: `prisma/migrations/`; server modules: `src/modules/`.

`npm run test:backend` runs test files sequentially against the required separate
`_test` database so unrelated fixtures do not contend during serializable writes.
The explicit concurrent-sale, allocation and correction tests still run their
parallel transactions. Build first for the real HTTP server suite.

## Configuration and migrations

The battery-warranty migration adds `SaleLine.batteryWarranty` with an empty legacy
default and applies the owner's supplied terms to future invoices in existing shops.
It records prior shop terms in System activity and leaves issued `termsSnapshot`
values unchanged. Battery coverage is optional, phone-only billing metadata,
separate from general warranty; corrections preserve it when older clients omit
the field. Both warranties appear on HTML/PDF receipts and revision snapshots.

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

## Opening accessory stock

`data/stock-import.json` is the reviewed extraction of the owner's `Stock.xlsx`: names include model codes, and back covers are separate model/material combinations. `stockGroup` keeps spreadsheet groups separate from the public Accessories category. Sheet quantities are suggestions in product specs, not stock lots. No prices, acquisition costs or warranties are guessed.

The local-only operator command `node --import ./backend/node_modules/tsx/dist/loader.mjs backend/scripts/import-stock.ts` lists shop IDs. With explicit authorization, `--clear-only` creates a private PostgreSQL custom-format backup in `.local/backups/` and calls the existing audited business reset; accounts, shop settings, receipt sequences and audit history remain. `--shop=mobile` or `--shop=computer` imports names only into an empty shop. Repeat `--shop` to choose both. `--clear-business-data` together with shop arguments backs up, resets all shops, then imports. Never run a reset simply to repeat an import; restore a backup through a separately reviewed recovery procedure if needed.

In Inventory, Quick accessory stock entry receives up to 50 selected quantity-tracked accessories through `POST /api/business/quick-stock`. The batch and each stock receipt have retry IDs. Costs, prices, quantity, warranty, movement history, audit and outbox save in one serializable transaction. Workers cannot call it. Item warranties prefill accessory billing and appear in the public catalogue when published.

Sticker batches now include stocked quantity products as well as unsold devices. Filter by `category`, `group`, and `status=unprinted|printed|all`; `copies` repeats each selected label for PDF/Word exports, with a 500-page limit. Print status is per accessory item type, not per physical unit. Receiving more quantity stock resets that type to unprinted. Confirm successful prints manually. Accessory paper is 30 × 20 mm (name + QR + SYS), other labels remain 40 × 45 mm; choose a category before printing a roll to avoid mixed paper sizes.
