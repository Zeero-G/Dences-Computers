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
