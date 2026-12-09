import { networkInterfaces } from "node:os";
// A local development database and private admin-access file, never production credentials.
import { mkdir, readFile, writeFile, access, chmod } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const local = root + ".local/";
await mkdir(local, { recursive: true, mode: 0o700 });
await chmod(local, 0o700);
const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: "inherit",
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} failed`);
};
let config;
try {
  config = JSON.parse(await readFile(local + "runtime.json", "utf8"));
} catch {}
const bindir = process.env.PG_BIN ?? "/usr/lib/postgresql/18/bin";
if (!config) {
  const password = randomBytes(24).toString("hex");
  await writeFile(local + "pg-password", password, { mode: 0o600 });
  await mkdir(local + "socket", { mode: 0o700 });
  run(bindir + "/initdb", [
    "-D",
    local + "postgres",
    "-U",
    "dences",
    "--pwfile",
    local + "pg-password",
    "--auth-local=scram-sha-256",
    "--auth-host=scram-sha-256",
    "--encoding=UTF8",
    "--no-locale",
  ]);
  config = {
    DATABASE_URL: `postgresql://dences:${password}@127.0.0.1:55433/dences`,
    BETTER_AUTH_SECRET: randomBytes(40).toString("hex"),
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  };
  await writeFile(local + "runtime.json", JSON.stringify(config, null, 2), {
    mode: 0o600,
  });
  run(bindir + "/pg_ctl", [
    "-D",
    local + "postgres",
    "-l",
    local + "postgres.log",
    "-o",
    `-h 127.0.0.1 -p 55433 -k ${local}socket`,
    "start",
  ]);
  run(
    bindir + "/createdb",
    ["-h", "127.0.0.1", "-p", "55433", "-U", "dences", "dences"],
    { PGPASSWORD: password },
  );
  const credentials = {
    email: process.env.ADMIN_EMAIL ?? "admin@dences.local",
    password:
      process.env.ADMIN_PASSWORD ?? randomBytes(18).toString("base64url"),
  };
  await writeFile(local + "initial-admin.json", JSON.stringify(credentials), {
    mode: 0o600,
  });
} else {
  const status = spawnSync(
    bindir + "/pg_ctl",
    ["-D", local + "postgres", "status"],
    { stdio: "ignore" },
  );
  if (status.status !== 0)
    run(bindir + "/pg_ctl", [
      "-D",
      local + "postgres",
      "-l",
      local + "postgres.log",
      "-o",
      `-h 127.0.0.1 -p 55433 -k ${local}socket`,
      "start",
    ]);
}
// Explicit LAN origins for this local preview; production uses a configured HTTPS origin.
const origins = new Set([config.BETTER_AUTH_URL]);
for (const [name, addresses] of Object.entries(networkInterfaces())) {
  if (/^(docker|veth|br-|virbr|lo)/.test(name)) continue;
  for (const address of addresses ?? [])
    if (address.family === "IPv4" && !address.internal)
      origins.add(`http://${address.address}:3000`);
}
config.APP_ALLOWED_ORIGINS = [...origins].join(",");
await writeFile(local + "runtime.json", JSON.stringify(config, null, 2), {
  mode: 0o600,
});
run(
  process.execPath,
  [
    root + "backend/node_modules/tsx/dist/cli.mjs",
    root + "backend/scripts/migrate.ts",
  ],
  config,
);
try {
  const credentials = JSON.parse(
    await readFile(local + "initial-admin.json", "utf8"),
  );
  run(
    process.execPath,
    [
      root + "backend/node_modules/tsx/dist/cli.mjs",
      root + "backend/scripts/bootstrap.ts",
    ],
    {
      ...config,
      ADMIN_EMAIL: credentials.email,
      ADMIN_PASSWORD: credentials.password,
    },
  );
  await writeFile(
    local + "admin-access.txt",
    `Local development account only\nURL: ${config.BETTER_AUTH_URL}/staff\nEmail: ${credentials.email}\nPassword: ${credentials.password}\nKeep this file private. Set your own password in the workspace before real use.\n`,
    { mode: 0o600 },
  );
  const { unlink } = await import("node:fs/promises");
  await unlink(local + "initial-admin.json");
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
console.log(
  "Local development database is ready. Private sign-in details: .local/admin-access.txt. Run npm run dev.",
);
