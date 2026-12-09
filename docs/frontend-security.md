# Application security and CI

Updated 9 December 2026 for the connected frontend/backend increment.

## Runtime controls

Better Auth handles password hashing and HTTP-only sessions. Public signup is disabled. Staff are created through an authorized service or one-time bootstrap. Business APIs re-read current roles/disabled state rather than trusting UI flags. Workers are shop-scoped; product/stock/cost/label/finance operations require owner/admin; admin alone may create owner/admin accounts or read technical audit activity. Disabled users lose sessions. Password changes can revoke other sessions.

Business mutations require an explicit allowed Origin, bounded bodies and validated inputs. Authentication has database rate limits; public enquiries have a shared per-installation limit unless a trusted proxy supplies client identity. Never trust arbitrary forwarded headers. Production needs HTTPS and configured canonical/extra origins; development LAN access is explicitly enumerated. Next responses retain anti-framing, nosniff and referrer headers.

Only cart/saved IDs and quantities persist in browser storage. Customer/evidence data is server-side. Public/worker responses exclude acquisition costs/profit; tests call the real HTTP endpoints to verify that. Evidence is size/type/signature checked, protected by role/shop checks, audited on download and forced to attachment with nosniff. It is not a payment verification service. Add malware scanning, retention/access review and HTTPS before external launch. Database backups include private evidence and must be encrypted/restricted.

Transactions use serializable isolation, conditional stock decrements, unique operation IDs and retry comparison. Unpaid invoices do not allocate stock; payment updates bill/stock/movements/audit/outbox atomically. SQL checks reject negative stock/cost and invalid quantities. Tests cover overselling and rollback rather than just successful requests.

## Dependencies

Both `frontend/package-lock.json` and `backend/package-lock.json` are independent audit roots. Root setup performs real clean installs and generates the ORM client. Both runtime and dev/build tools are scanned. No forced audit fixes or advisory suppressions are supplied.

Prisma 7.10.1 is intentionally used with the supported Better Auth adapter. Its config tree required a narrow Effect 3.22.1 override for [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw), retaining the same major API family. Remove this override after the parent resolves a compatible patched Effect. tsx 4.23.15 resolves a patched esbuild above the affected range in [GHSA-g7r4-m6w7-qqqr](https://github.com/advisories/GHSA-g7r4-m6w7-qqqr). Generate/build/migration/tests exercise these tools. No Prisma 8 release candidate was installed.

## CI configuration

- Stable `Required frontend checks` aggregates quality, both-root dependency audits and redacted secret scanning, rejecting all prerequisite outcomes except success.
- Quality uses isolated PostgreSQL 18, both lockfiles, type/format/build checks, frontend tests, migrations and actual PostgreSQL/HTTP backend tests. CI credentials are disposable fixtures, never production secrets.
- Stable `Required container checks` rejects unsuccessful container validation, including builder/runtime/development/migrator/database scans. No unfixed High/Critical findings are suppressed.
- PR, push, merge queue, manual and scheduled validation are prepared. Tokens are read-only; checkout does not persist credentials. No deployment or publication job exists.
- Actions retain verified full SHAs for checkout v7.0.1 and setup-node v7.1.0. Node 24 and PostgreSQL 18 official image digests were checked on 9 December 2026. Dependabot covers both npm roots, Actions and Dockerfiles. Scanner script pins require manual upstream checksum review.
- Gitleaks archive is checksum pinned and scans history/current files with redacted output. Generated dependency/build/ORM files, screenshots and private `.local/` development database files are excluded; application source/config/docs remain in scope. The current checkout now has one existing commit; the final scan checked that local history and current files without leaks. Remote-only history was not fetched or verified.
- Trivy uses a fresh per-run database and validates schema/nonempty data, <=48-hour age, no future timestamp and unexpired NextUpdate. Missing/download/advisory/scan errors fail. Fixture tests exercise invalid advisory conditions.

## Enforcement and rollout

Prepared workflows are not hosted results or branch rules. Run the actual revision in the intended repository and require both stable aggregate checks. Keep merge/queue policy and bypass controls appropriate to that repository. Protected releases must validate exact revision/artifact/freshness before using deployment credentials; no release is performed here.

Docker build/run/image audits remain unverified locally because this account cannot access the daemon. See [container instructions](../infra/docker/README.md) and the [current verification record](backend-verification.md). Local tests and npm audits do not substitute for image scans, restore/recovery drills, physical printing or production deployment.

## Consolidated dependency PR

`.github/dependabot.yml` now assigns frontend npm, backend npm, GitHub Actions, frontend Dockerfiles and root Docker Compose to the single `all-dependencies` multi-ecosystem group, using `patterns: ["*"]` and the existing weekly cadence. Scheduled version updates can share one PR across these roots, including major-version proposals for manual review. Nothing is automatically merged and no CI/security gate is removed.

Dependabot scheduling is independent of application workflow runs: it proposes changes, then the PR triggers CI. This configuration must reach the default branch before GitHub uses it. It has been parsed/checked locally; no hosted Dependabot run or PR is claimed. Existing open PRs are not automatically consolidated by this local edit. Security-update PRs use GitHub's separate security-update handling/limits, so an absolute one-PR ceiling is not promised. Script-embedded scanner checksums remain manually maintained.

Sources: [GitHub multi-ecosystem configuration](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/configuring-multi-ecosystem-updates), [options and security limits](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference), [supported ecosystems including Compose](https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories).

## Device sticker dependency check — 9 December 2026

Added backend-only `pdf-lib` 1.17.1, verified against npm release metadata and [official usage documentation](https://pdf-lib.js.org/), for authenticated A4 sticker generation. Retained bwip-js 4.11.4 for local QR generation; no public QR service receives identifiers. Full frontend/backend npm audits, including development dependencies, reported zero known advisories. A real clean `npm ci` from the backend manifest/lockfile completed in a disposable directory (188 audited packages). Release checks show unrelated newer frontend packages; none were changed for this feature. Existing Prisma/Effect overrides are retained. No workflow, container, hosting, GitHub publication or branch enforcement was changed or newly verified.

## Billing and print tracking — 9 December 2026

No dependency inputs changed. Full frontend/backend npm audits including development dependencies reported zero known advisories. Bill PDFs use the existing pdf-lib package and local logo, with authenticated shop-scoped access; no invoice data goes to an external renderer. Print marking is a same-origin authenticated mutation restricted to owner/admin and audited. Default batches omit printed records and explicit reprints require an opt-in. New tests cover cashier sale warranty snapshots, cash/card versus transfer references, IMEI-only phone entry, employee/payroll linkage and authenticated PDF generation. Serializable transactions now retry adapter-level PostgreSQL 40001/40P01 conflicts as well as Prisma P2034, still bounded to four attempts.
