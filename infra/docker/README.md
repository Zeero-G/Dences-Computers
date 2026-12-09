# Connected application containers

The repository root is the build context for both Dockerfiles. The Node 24 digest and PostgreSQL 18 digest were verified against Docker Hub on 9 December 2026. The app now requires a live server and database; the earlier static-image instructions are historical.

## Configure and start

Copy root `.env.example` to an ignored `.env`, then supply a random hexadecimal `POSTGRES_PASSWORD`, a random 32+ character `BETTER_AUTH_SECRET` and the actual HTTPS `BETTER_AUTH_URL`. Generate secrets locally, never in chat. Extra LAN origins must be explicit in `APP_ALLOWED_ORIGINS`. Do not use CI fixture values for business data.

```sh
docker compose config --quiet
docker compose build database frontend migrate
docker compose up -d --wait frontend
```

Database has a persistent volume and no published port. The migration service waits for PostgreSQL, applies checksum-validated transactional migrations, then exits. The app starts after migrations succeed. It runs as node with dropped capabilities, no-new-privileges, read-only root and limited writable cache/tmp. Its health check validates a real database-backed `/api/business/health` response. Set FRONTEND_PORT=3001 if port 3000 is occupied.

Create the first admin once, with ADMIN_EMAIL and ADMIN_PASSWORD supplied privately to your shell/environment:

```sh
docker compose --profile maintenance run --rm bootstrap
```

Bootstrap builds the existing builder target and uses the same auth hashing and database. It refuses to overwrite an admin. No sample products are seeded. Do not keep bootstrap passwords in a committed Compose file.

```sh
docker compose logs --tail=50 frontend
docker compose down
```

`down` preserves business data. Do not use `down --volumes` unless explicitly intending to destroy the database; back up and verify recovery first. Production needs an HTTPS reverse proxy, restricted database roles, off-server encrypted backups, restore tests and secret rotation.

## Development override

```sh
docker compose -f compose.yaml -f compose.dev.yaml config --quiet
docker compose -f compose.yaml -f compose.dev.yaml up --build
```

The dev image installs both lockfiles and generates Prisma. Source mounts include only web source/public assets and backend business/lib files; dependency/generated files remain from the image. Rebuild after manifest/schema changes. It runs as node. Linux source mounts must be readable/writable by UID 1000 where development needs it. Keep schema migrations explicit rather than having hot reload change a live database.

## Image audit

```sh
docker compose build database frontend migrate
docker build -f frontend/Dockerfile --target builder -t dences-builder:local .
docker build -f frontend/Dockerfile.dev -t dences-development:local .
npm run security:containers
```

The checksum-pinned scanner audits the runtime, builder, development, migrator and PostgreSQL images, including unfixed High/Critical issues. It fetches fresh temporary advisory data, requires a supported nonempty schema, rejects future/old/expired data and fails on missing image/download/scan errors. It checks Docker access and 2 GiB free temporary space before downloads. No credentials or shared advisory cache are required.

Dockerfile and Compose configuration validation was completed locally with synthetic values. This account cannot access the local daemon. Hosted execution evidence is recorded below; a successful build does not imply a clean vulnerability scan.

## Container CI security repair — 9 December 2026

The failing run [48263379716](https://github.com/Zeero-G/Dences-Computers/actions/runs/48263379716) reported 25 high/critical Debian findings and 22 high npm-bundled tar findings in the runtime image. The build and hardened route checks passed; the security gate correctly rejected that image.

Node and PostgreSQL keep major versions 24 and 18, with digest-verified official Debian Trixie bases and signed apt security upgrades. Node 24.24.0 official release archives are SHA256-pinned for amd64/arm64 because its versioned Docker tag is not yet published. The helper checks those bytes before replacing the base Node binary. Verify/update these pins from official Node SHASUMS before changing them.

Containers use the SHA512-verified pnpm 10.34.9 self-contained installer. Its optional node-gyp fallback and private dependencies are removed before application installation. Supported container builds use locked prebuilt platform packages and explicit Prisma generation, with dependency install scripts disabled. Native-addon compilation and Prisma Studio are not supported container tasks. npm/npx/Yarn are not container commands. The application still runs on Node; local development and host CI retain their npm manifests, lockfiles and commands. No tar 8 override is forced into npm's incompatible tar 7 API.

`container-locks.mjs` translates existing npm overrides before importing each lockfile, then rejects any installed package version absent from that source npm lockfile. This specifically preserves the Prisma/Effect security override. Container installs do not automatically install optional peers. Builder, runtime, development, migrator and the actual upgraded database image remain scanned with fresh advisories, HIGH/CRITICAL failures and no ignore-unfixed/ignore-list exceptions. Rootless/local Docker validation is unavailable in this environment; hosted Container CI is the container execution evidence.

Sources: [Node security release](https://nodejs.org/ja/blog/release/v24.24.0), [official Node image definitions](https://github.com/nodejs/docker-node), [pnpm import behavior](https://pnpm.io/cli/import), [pnpm release](https://github.com/pnpm/pnpm/releases/tag/v10.34.9), [Debian zlib tracking](https://security-tracker.debian.org/tracker/CVE-2023-45853). Apt/advisory data are deliberately moving security inputs, not byte-reproducible pins. For an existing PostgreSQL container volume, validate backups/restore and collation compatibility before switching its OS image; this change does not operate on live databases.

Hosted verification at revision `7957ee42ff7d85578ee424a79dc79a2d6c926043`: [Frontend CI passed](https://github.com/Zeero-G/Dences-Computers/actions/runs/48327546680). [Container CI](https://github.com/Zeero-G/Dences-Computers/actions/runs/48327546673) built all images and passed startup/hardening/routes. The runtime scan reported zero Node package findings, but **50 HIGH Debian 13.8 OS findings**, with no fixed versions listed (including util-linux, ncurses, curl and perl). Container CI therefore remains blocked; no clean-container or release-ready claim is made. The scan loop now continues across all images and returns failure if any scan fails, so a runtime finding cannot hide builder/development/migrator/database results. Upstream OS remediation or a separately validated base-image migration is still required.
