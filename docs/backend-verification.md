# Backend verification — 9 December 2026

## Evidence

- Real PostgreSQL 18 test cluster on loopback, separate database ending `_test`. Reviewed SQL migrations applied successfully with checksum tracking. Persistent local development DB is separate and contains two empty shops, one admin and no sample stock.
- Production Next.js build and both TypeScript roots compiled. Web server now uses standalone-capable dynamic routes, not static export.
- The initial 12 business integration cases passed. Full rerun added production HTTP coverage and exposed a fixed test IMEI reused across runs; fixture identifiers were changed to fresh values. Final results are recorded after the last run below.
- HTTP coverage exercises real Better Auth login, disabled signup, worker denials, role-filtered JSON, photo upload/public photo reads, protected barcode SVG, paid bills, authenticated evidence attachment download, disabled-session rejection and database health.
- Browser admin sign-in and inventory page worked and rendered the real empty-stock state. The available viewport showed the intended neutral staff UI; explicit responsive viewport screenshot capture failed. No fresh 390/1440 capture or physical scanner/printer success is claimed.
- Both package roots initially audited; the new Prisma config tree included Effect <=3.22.0 (GHSA-7589-6fvf-x4pw). A narrow `@prisma/config → effect 3.22.1` override applies the vendor patch while keeping Prisma 7.10.1. Remove it when the supported Prisma config parent selects a patched compatible Effect. Prisma 8 is a release candidate and not supported by the current Better Auth Prisma adapter, so no major migration was forced.
- tsx was selected at verified stable 4.23.15, resolving its esbuild dependency above the affected <0.28.1 range (GHSA-g7r4-m6w7-qqqr). Subsequent installation audit reported zero known findings. Runtime/build dependencies are included.

## Not verified or not implemented

Hosted GitHub jobs/branch rules, container build/run/hardening/image scans, public deployment, HTTPS and real printer/scanner output remain unverified. Docker daemon access is unavailable to this account. The checkout now has an existing commit (`fba5b18`) and an origin. Redacted Gitleaks scans of that local history and current files passed; no remote history fetch, new commit or push was performed.

Cloud/shop synchronization is not implemented. Transactional outbox persistence is not a completed sync loop. No gateway/bank verification, malware scanner, payroll calculation, refund/consignment engine or full accounting is implied. See [scope and limits](backend-implementation.md).

## Final executed checks

- Clean `npm ci` succeeded separately in backend and frontend; Prisma generation succeeded.
- TypeScript checks, formatting and production build passed.
- 14 real PostgreSQL/HTTP cases, five named frontend cases and one advisory-data case passed (20 tests total).
- Both resolved npm audits reported zero known vulnerabilities. Available newer Node-types major/Prisma 8 RC were not adopted.
- Redacted current-file and existing local-history secret scans passed.
- Both Compose configurations parsed with synthetic values. Workflow YAML, SHA shape, read-only permissions and aggregate failure/skip/cancel/missing rejection checked.
- The production startup helper runs the standalone artifact with copied assets. Artifact-based HTTP verification replaces the earlier next-start test.

The final standalone artifact also passed all 14 backend/HTTP cases. It is running on port 3000 with a database-backed healthy response and an empty live catalogue. Current LAN address is `172.16.21.115`; this is a development address and may change. A final browser inventory capture showed the live admin workspace and empty-stock state at the available 1280-pixel viewport. Explicit mobile/1440 viewport override capture remains unverified.

## Agreed-price and product-option follow-up

The unfinished scan/quantity modifications were rolled back at the user's request. The existing scan/quantity functions and serialized-device rules were restored; only agreed-price clarity and the requested colour/storage grouping were retained/added. An additive migration adds storage/group metadata and a conditional unique option index; it does not relabel or merge existing inventory.

Type checks, formatting and production build passed. All 16 backend/HTTP, eight frontend and one advisory case passed (25 total). New cases cover negotiated-price persistence without catalogue mutation, isolated option stock/cost, duplicate-option rejection, grouping by shop and selection of available options. Both dependency audits reported zero known vulnerabilities; no dependency versions changed.

A loopback-only preview against the isolated test database showed the option selector. Switching from Black / 256 GB to Blue / 128 GB updated displayed price, stock and quotation ID; the cart retained Blue / 128 GB with its exact variant ID and price after navigation. Test products were not added to the real catalogue. The main local app was restarted with the new artifact.

## Per-device metadata, inventory tree and QR stickers — 9 December 2026

The additive `202612090004_device_details` migration was applied through the checksum runner to the separate test database and local application database. No screenshot rows or sample products were imported into the application database. Type checking, frontend/advisory tests, production build and formatting passed. All 18 backend/HTTP cases passed, including unchanged receiving retries after device edits, metadata validation, sold-device edit rejection, per-device warranty snapshots, worker restrictions, private catalogue boundaries, QR SVG output, authenticated PDF download and two-page A4 pagination for 16 devices.

An isolated browser preview verified model search, iPhone-specific colour selection, two receiving-device sections, model/storage/colour totals, device OS/battery/warranty details and the PDF download control. Desktop and 390-pixel mobile captures were inspected; the temporary viewport was reset. The generated synthetic A4 PDF was rendered; all 15 unique QR codes on its first page decoded to their expected stock IDs. Actual adhesive paper alignment and a physical 2D scanner/printer remain untested. The usage guide records dimensions, batch limits, unknown values and manual entry. Full npm audit results reported zero known advisories in both dependency roots; the new backend lockfile passed a real clean install. No hosted CI or publication is claimed.

## Recoverable inventory deletion — 9 December 2026

Added the additive `202612090005_product_deletion` migration, owner/admin DELETE/restore endpoints, audited deletion state, Deleted items listing and controls in both inventory views. Full production build, frontend/advisory tests, type/format checks and all 19 backend/HTTP tests passed. New cases verify worker and untrusted-origin rejection, active/public exclusion, stock valuation and paid-bill preservation, blocking stock edits/new sales/unpaid-bill payment, idempotent deletion, restore without automatic publication and subsequent payment. Both dependency roots reported zero known npm advisories; no dependencies or CI settings changed.

The local migration runner applied the deletion migration successfully. Browser inspection in the isolated test shop confirmed Delete item controls and the Deleted items panel; no business inventory was deleted during verification.

## Employee, sale-warranty and print refinement — 9 December 2026

Migration `202612090006_billing_and_labels` adds worker/payroll linkage, shop warranty defaults and terms, immutable sale terms snapshots and print timestamps. Legacy business records are retained. All 22 backend/HTTP cases passed, including sale-selected warranties, IMEI-only receiving, cash/card without trace, required transfer references, automatic employee profiles, earlier-profile linking without lost payments, printed-label exclusion, explicit reprint, guarded print marks, clean bill PDF authentication/logo generation and compact accessory pagination. Frontend/advisory tests, type checking, build, formatting and diff checks passed. Both dependency audits reported zero known advisories.

Synthetic phone/accessory/bill PDFs were rendered and checked for field removal, A4 layout and bottom signatures. Extracted sticker text contains no warranty, serial, visible ID or System fields; the bill PDF contains no localhost URL. Browser checks in the isolated test shop verified sale-only warranty entry, transfer-reference appearance and cash-reference removal, clean bill header/terms, reduced stickers and explicit print controls. A 390-pixel mobile bill capture was inspected and its measured width did not overflow; the viewport was reset. No physical print or hosted CI result is claimed.

The final exact build passed all 22 backend/HTTP cases again. The local migration runner applied the billing refinement successfully, and the updated LAN preview was restarted. No synthetic fixtures were added to the application database.

## Phone exchanges — 12 December 2026

- Added five real PostgreSQL exchange tests covering worker/admin settlement, signed refund/even balances, exact outgoing allocation, received stock costs, retry equality, IMEI rejection, shop restrictions, rollback, concurrent allocation and unpriced resale/catalogue behavior.
- Node 24.24.0: production build, typecheck, formatting and frontend/root tests passed. All 36 backend tests passed with `tsx --test --test-concurrency=1 tests/*.test.ts` against a separate `dences_exchange_test` database. The initial parallel run hit the existing serializable retry limit in the statistics test while the reset suite ran; sequential execution passed without changing transaction protections.
- Headless Chrome checked the built worker Exchange navigation, form, live settlement amount, submission payload and receipt link at 1440 px and 390 px using mocked UI data. No horizontal mobile overflow. These are browser checks, not physical phone or printer validation.
- The additive `202612120005_phone_exchanges` migration applied to the isolated test database and local development database. No business records were seeded. Both npm dependency audits reported zero known vulnerabilities. No dependency versions changed; no hosted CI or deployment was performed.

## Revised bill-only exchange flow — 12 December 2026

- Supersedes incoming stock creation for new exchanges. Customer phone details/value are immutable bill snapshots; only the outgoing shop phone is allocated. Existing legacy exchange inventory and financial snapshots remain untouched. No additional migration was needed.
- Six exchange integration tests cover no incoming product/lot/unit/movement, exact outgoing allocation, validation/rollback/concurrency/retry behavior, worker cost/profit privacy, searchable/paginated shop-scoped history, signed refunds, legacy treatment, and the confirmed LKR 150,000 sale / 120,000 cost / 100,000 accepted value example: LKR 50,000 payment, LKR 30,000 margin and LKR 80,000 combined profit. Money and Statistics reconcile that rule and expense/salary deductions across day/week/month periods.
- All 37 backend tests passed sequentially against the separate `dences_exchange_test` database, including the real HTTP/auth suite. Node 24.24.0 production build, typecheck, formatting, seven frontend test files and two root test files passed. Both dependency roots' npm audits reported zero known vulnerabilities; secret history/current-file scans found no leaks. No dependencies changed.
- Headless Chrome verified admin/worker scanning by IMEI, auto-filled outgoing details/price, phone model/colour/storage entry without a resale price, customer balance, saved payload, receipt content, exchange history permissions and Money/Statistics totals. Desktop 1440 px and mobile 390 px screenshots were inspected using mocked UI data; financial/stock behavior was tested against real PostgreSQL. Physical phone/scanner/printer testing and hosted CI were not performed.
