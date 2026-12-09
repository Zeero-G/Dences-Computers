#!/usr/bin/env bash
set -euo pipefail
# Official Node 24 security release; Docker's versioned tag is not published yet.
node_version=24.24.0
case "$(node -p process.arch)" in
  x64) node_arch=x64; node_sha=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17 ;;
  arm64) node_arch=arm64; node_sha=1d72b6c0f94bed300f455af7a57c373b1b899cf6768c51176b336a200db5de31 ;;
  *) printf '%s\n' 'Supported container architectures: amd64 and arm64.' >&2; exit 1 ;;
esac
apt-get update
apt-get install -y --no-install-recommends ca-certificates curl xz-utils
apt-get upgrade -y
rm -rf /var/lib/apt/lists/*
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
curl --fail --location --retry 3 --max-time 120 "https://nodejs.org/dist/v${node_version}/node-v${node_version}-linux-${node_arch}.tar.xz" --output "$work/node.tar.xz"
printf '%s  %s\n' "$node_sha" "$work/node.tar.xz" | sha256sum --check --status
tar -xJf "$work/node.tar.xz" --strip-components=1 -C /usr/local
# The installer is self-contained. Its optional node-gyp fallback is unsupported:
# app dependencies must use the locked prebuilt packages, never native compilation.
# This also removes the fallback's vulnerable tar 7 dependency, rather than ignoring it.
pnpm_version=10.34.9
curl --fail --location --retry 3 --max-time 120 "https://registry.npmjs.org/pnpm/-/pnpm-${pnpm_version}.tgz" --output "$work/pnpm.tgz"
node -e 'const fs=require("fs"),c=require("crypto");if(c.createHash("sha512").update(fs.readFileSync(process.argv[1])).digest("base64")!=="9JtajqD97bRLs8DB1ldQkqU8KVDZW3rRXfEfF5dId6LeOgHAfpNOmyjOcW5RwJqUlixzBtCb4uHksYqMh2L9Mg==")process.exit(1)' "$work/pnpm.tgz"
mkdir -p /usr/local/lib/node_modules/pnpm
tar -xzf "$work/pnpm.tgz" --strip-components=1 -C /usr/local/lib/node_modules/pnpm
rm -rf /usr/local/lib/node_modules/pnpm/dist/node_modules /usr/local/lib/node_modules/pnpm/dist/node-gyp-bin
ln -sf /usr/local/lib/node_modules/pnpm/bin/pnpm.cjs /usr/local/bin/pnpm
# Container tasks use pnpm or node directly; npm/npx/yarn are not supported here.
rm -rf /usr/local/lib/node_modules/npm /opt/yarn-*
rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn /usr/local/bin/yarnpkg
node --version
pnpm --version
test ! -e /usr/local/lib/node_modules/pnpm/dist/node_modules/tar
