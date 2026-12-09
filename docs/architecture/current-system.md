# Current connected application

As of 9 December 2026, the customer storefront and staff workspace share one Next.js Node server. The old static export server has been replaced. Client pages request public or authenticated JSON through `/api/business/`; Better Auth is mounted at `/api/auth/`.

`backend/src/modules/` owns inventory, billing, salaries/expenses, orders, evidence and label generation. `backend/src/lib/` owns Prisma database access, auth, validation and policy. Both folders have independent frontend/backend lockfiles, installed by root `npm run setup`.

PostgreSQL stores users/sessions, two shops, products, costed stock lots, individual devices, movements, bills/lines, private customer requests/evidence, employees/payments, expenses, audits and pending outbox events. No real or sample catalogue is seeded. Public catalogue DTOs exclude cost/profit/device records; worker inventory DTOs exclude acquisition lots and valuation. Owner/admin policy is enforced on APIs and services.

Receiving and paid-sale stock movements use serializable database transactions. Receipt retry IDs are unique and validated against original details. Bills snapshot issued prices, warranty and shop details. Unpaid bills do not allocate stock; payment performs the allocation atomically. Private receipt retrieval requires authorized staff, forces download and creates an audit record.

The browser retains only cart/saved-product data. Customer details are submitted to the backend, not saved in browser storage. The workspace is an authenticated client interface; its server still checks authorization even if somebody calls an endpoint directly.

Local development uses a project-private PostgreSQL instance and config under `.local/`. Production Docker runs the Next.js standalone output plus PostgreSQL and an explicit migration job. The database has no published port. Actual Docker build/run scans remain unverified due to daemon permissions.

There is no implemented cross-installation cloud synchronization. Outbox records preserve future delivery intent but no sender/receiver runs. See [implementation limits](../backend-implementation.md) and [current diagram](../diagrams/README.md).
