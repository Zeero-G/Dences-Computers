# Dences project instructions

## Read first

Read PRODUCT.md, DESIGN.md, docs/architecture/README.md and the relevant child AGENTS.md. Preserve user work. This checkout now has existing Git history and an origin; preserve them. Do not claim new commits, pushes or hosted CI results without execution evidence.

## Layout and scope

- `frontend/` is the implemented Next.js customer site, with its own package.json and package-lock.json. Run dependency installs/audits in that folder. Root package.json contains command aliases only, no independent dependency tree.
- `backend/` now implements the authorized business/auth/validation modules, Prisma/PostgreSQL schema, reviewed SQL migrations and real integration tests. Next.js route handlers call these modules; do not introduce Express or a second authentication system. It owns a separate package-lock.json.
- `packages/contracts/` reserves shared API/domain contracts for the connected phase.
- `infra/` documents container and hosting operation; root Compose runs the Next.js application, private PostgreSQL and a migration job.
- `docs/architecture/` and `docs/diagrams/` describe current versus planned systems. Distinguish diagrams of proposed modules from implemented services.
- Root `scripts/` contains repository/security/network helpers; `frontend/scripts/` contains frontend runtime helpers.

## Commands from root

Use Node 24. `npm run setup` installs both lockfiles and generates Prisma Client. `npm run dev`, `npm start`, `npm run build`, `npm run typecheck`, `npm run format:check`, `npm test`, `npm run audit:security`, `npm run security:secrets`, and `npm run network` are root shortcuts. Build before `npm run test:backend`, which runs a real Next server. Supply a separate DATABASE_URL whose name ends in _test, migrate it, and never test against business data. There is intentionally no root dependency lockfile; do not use root `npm ci` as an app installation.

`docker compose config --quiet` validates production config; `docker compose -f compose.yaml -f compose.dev.yaml config --quiet` validates development config. `docker compose up -d --build --wait frontend` starts the static site. These checks require a usable Docker daemon for builds/runs. Do not change host Docker-group membership or request secrets to bypass permissions.

## Networking

The user explicitly wants same-Wi-Fi phone access. Frontend listeners default to 0.0.0.0 and print local IPv4 links. A phone must use the computer's current LAN address, not localhost or 0.0.0.0. Keep the existing anti-framing, nosniff and referrer headers. Do not disable the firewall or router isolation; any firewall exception should be restricted to the intended local subnet and frontend TCP port. Do not expose future backend/database/admin ports as part of this preview.

## Product and data boundaries

The user authorized the connected backend phase. No sample products are seeded. Owner/admin alone add/edit products, receive stock, generate labels and see acquisition costs/profit/salaries. Workers see selling prices and may bill/discount in their assigned shop. Admin is Malan; owner has business controls, admin additionally controls owner/admin accounts and system activity. Requests and private receipts now persist in PostgreSQL; payment requires human verification. Never invent contact/bank/policy details or persist private fields in browser storage. Unpaid bills do not allocate stock. Cloud synchronization is not implemented; outbox presence is not proof of replication. Never run independent stock writers for the same physical inventory.

## Design

Follow root DESIGN.md and the approved Dences/Figma reference. Use the existing logo, General Sans, neutral palette and component patterns. Respect reduced motion, accessible semantics and mobile layouts. Do not duplicate or replace the design system to reorganize folders. Changes to the reference direction require user direction.

## Security and verification

Apply Secure Dependencies for app/tool changes and Secure Project CI for workflows/containers. Keep full verified Action SHAs and image digests; never invent pins. Scan runtime and build/development dependencies; scan builder and runtime containers separately. Do not omit unfixed vulnerabilities or hide scanner/advisory failures. Run relevant tests, type/build/format checks, clean installs when dependency inputs change, and update actual commands in docs.

Root `.github/` workflows validate the actual frontend root and container targets. No production secrets in PR jobs, no automatic publication, no claims of enforced branch rules until verified remotely. Preserve the stable required aggregate check. Future publishing needs exact-revision/artifact validation and the user's actual authorization.

## Local database and migrations

`.local/` contains private persistent development data and credentials, not build cache. Never print credential contents or remove it as cleanup. `npm run local:setup` provisions/restarts local PostgreSQL and bootstrap. SQL migrations run with `npm run db:migrate` via the checksum-checked PostgreSQL advisory-lock runner; do not modify applied files or mix migration frameworks. Update schema plus a new SQL migration together. `npm run db:generate` generates the ignored ORM client. No real product, staff password or business record may be invented as production data.
