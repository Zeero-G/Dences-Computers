# Dences Computers & Mobile

Connected customer catalogue and shop-management application, using Next.js/React/TypeScript, PostgreSQL, Prisma and Better Auth. The customer site and protected staff workspace share the Dences branding. No sample products or stock are seeded.

## Start on this computer

Use Node 24. This machine has PostgreSQL 18 binaries; `PG_BIN` can point to another supported local PostgreSQL installation.

```sh
npm run setup
npm run local:setup
npm run dev
```

Open [the storefront](http://localhost:3000) or [staff sign-in](http://localhost:3000/staff). The local setup creates a persistent development database under `.local/postgres/`, two empty shops and one admin. Its randomly generated sign-in details are in `.local/admin-access.txt` (private, ignored, mode 600). Nothing is printed with a password. Change the initial password in **My account** before real use. No owner/worker password is predefined.

`npm run local:setup` also restarts that local database after a reboot. It never resets existing stock or overwrites an admin. Keep `.local/` private; it contains credentials and business data. Do not delete it as a build cache. This convenience installation is for local development, not a production hosting setup.

For another database, supply `DATABASE_URL`, `BETTER_AUTH_SECRET` (32+ random characters), and `BETTER_AUTH_URL` through your terminal or secret manager; see [backend setup](backend/README.md). Run `npm run db:migrate`, then one-time `npm run db:bootstrap` with `ADMIN_EMAIL` and `ADMIN_PASSWORD` supplied privately. Runtime environment variables override the local development configuration.

```sh
npm run build
npm start
```

The connected app requires a running Node server and PostgreSQL; static `out/` hosting and the old export server are no longer used.

## First-use workflow

1. Sign in as admin. Add the shop phone number in **Shop settings**; the supplied Ratnapura address and Dences logo are already configured.
2. Create owner/employee accounts in **Team**. Employee accounts use the worker permission role and must be assigned to one shop; their linked salary profile is created automatically. Admin sees both shops and technical activity; owner sees business costs, profit and operations; worker sees selling prices and permitted sales only.
3. Choose a shop, then **Inventory → Add product**. Select quantity or serial/IMEI tracking. Upload a product photo using **Photo**, and publish the item when ready.
4. **Receive** quantities with unit purchase cost and supplier bill reference. Serialized stock has one row per device: IMEI for phones (serial for other serialized devices), OS version and optional battery health. Warranty is selected only when selling.
5. Open **QR stickers** for a variant or **All available device stickers**, then print or download the A4 PDF. Use a keyboard-style **2D QR scanner**; scanning followed by Enter adds the exact device in **Billing**. See [device entry and sticker guide](docs/device-stickers.md).
6. Save a paid bill only after checking the actual cash/card/transfer. Only bank transfers require a trace reference. An unpaid invoice does not deduct stock or authorize releasing goods; its bill page can record full payment later.
7. Use **Download clean PDF** for a bill without browser URLs, or disable browser Headers and footers before printing. It includes logo, address/phone, item quantities/prices, identifiers, warranty snapshots, payment status and signature spaces.
8. Customer website requests appear in **Orders**. Receipt files are private downloads. Create/link the correct paid bill before acceptance, preparation or delivery.
9. **Money & salaries** records employees, monthly salary payments and expenses, with daily/weekly/monthly/yearly/all-time summaries in Asia/Colombo. Salary records are payment tracking, not a payroll/tax engine.

## Phone access

Run `npm run network` for the computer's current Wi-Fi address. Both devices must reach the same network and the web server must stay running. `npm run local:setup` explicitly allows current LAN origins for local forms/sign-in; rerun it and restart the web server if the address changes. Production uses configured HTTPS origins, not wildcard origins. Database ports are not exposed to the LAN.

## Layout

| Folder | Contents |
| --- | --- |
| `frontend/` | Next.js UI, route handlers, public assets and frontend lockfile |
| `backend/` | Business services, auth, Prisma schema, reviewed SQL migrations, tests and backend lockfile |
| `packages/contracts/` | Reserved cross-client contract boundary |
| `infra/docker/` | Container run/migrate/bootstrap instructions |
| `docs/architecture/` | Current architecture and future distributed-shop design |
| `docs/diagrams/` | Current system and order/offline-flow sources |
| `.github/` | Quality, database integration, dependency, secret and image gates |

There is no root dependency lockfile; root commands invoke both application roots. Do not run root `npm ci`.

## Checks

```sh
npm run typecheck
npm run format:check
npm run build
npm test
# Separate disposable PostgreSQL database; name must end in _test:
# supply DATABASE_URL privately before these commands
npm run db:migrate
npm run test:backend
npm run audit:security
npm run security:secrets
```

The backend suite uses real PostgreSQL and a production Next.js server. It covers concurrent stock claims, transactional rollback, retries, costs, roles, actual authentication, private evidence, photo upload, barcodes, billing and salaries. Docker image execution/scans remain unverified locally because this account cannot access the daemon; see [Docker guide](infra/docker/README.md).

## Scope and rollout

This implements the inventory/billing/customer-request/owner-management increment. It does not implement automatic cloud synchronization between independent shop servers, payroll calculations, repairs, full accounting, refunds/exchanges, consignment settlement or delivery-carrier integration. Durable outbox events are saved transactionally, but no cloud sender/receiver is configured. Run one authoritative database per deployment; do not run disconnected clones against the same physical stock. A local server can bill over its LAN without internet, but cloud-only hosting cannot provide outage billing by itself.

Before live business use, supply the phone number, verify actual products and policies, test the real scanner/printer, enable HTTPS, arrange encrypted backups and restore drills, and complete the offline-authority pilot if distributed installation is required. Receipt content is type/size/signature checked and served as an attachment; malware scanning is a remaining launch requirement. Private receipts are currently stored in PostgreSQL and covered by database backups; S3 storage remains a future migration.

Read [backend implementation and limits](docs/backend-implementation.md), [architecture](docs/architecture/README.md), [verification](docs/backend-verification.md) and [security](docs/frontend-security.md). The existing local Git history and current files were secret-scanned. No deployment, new commits, pushes, hosted CI results or branch-rule enforcement is claimed.

## Agreed sale prices and product options

In Billing, change **Agreed unit price (LKR)** on the bill line to the amount agreed with that customer. The discount is shown against the catalogue price and printed on the receipt. Saving the bill does not change the product's normal selling price. Scan and quantity controls retain their previous behaviour.

To offer one model in several colours/storage sizes:

1. Add or edit the first product in Inventory. Set **Model / product group** to, for example, iPhone 14, then enter its **Colour** and **Storage**, e.g. Blue / 128 GB. Save it.
2. Use **Add option** on that grouped row for another colour/storage combination. The model details are prefilled; colour and storage are blank for the new option. Each option has its own selling price, barcode, costed receiving and quantities.
3. Receive stock and publish each available option. The website shows one card per model per shop and a colour/storage picker on its product page. Selecting an option changes its price, stock, photo and cart ID.
4. Existing ungrouped items are preserved. To combine existing listings, edit them to use the same model group and their respective colour/storage values. Duplicate combinations in the same shop/condition are rejected.

Workers use the same `/staff` sign-in page. Owner/admin creates an account in **Team**, selects role **Worker**, assigns its shop and supplies the initial password privately. The worker then signs in using that account; billing and permitted order operations appear automatically, while acquisition costs and management controls stay protected.

## Phone model suggestions

**Inventory → Add product** now includes Apple, Samsung and Xiaomi/Redmi model suggestions with model-specific storage choices. Select a model to fill name/brand/group/category, then enter its real storage, colour, price and stock yourself. Missing models or capacities can always be typed manually. See the [phone suggestions guide and manufacturer references](docs/phone-presets.md).
