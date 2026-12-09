import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
let local = {};
try {
  local = JSON.parse(
    await readFile(new URL("../.local/runtime.json", import.meta.url), "utf8"),
  );
} catch {}
const mode = process.argv[2] ?? "dev";
if (!["dev", "start"].includes(mode)) throw new Error("Use dev or start");
const env = { ...local, ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
if (!env.DATABASE_URL || !env.BETTER_AUTH_SECRET || !env.BETTER_AUTH_URL) {
  console.error(
    "Configure DATABASE_URL, BETTER_AUTH_SECRET and BETTER_AUTH_URL, or run npm run local:setup first.",
  );
  process.exit(1);
}
const command =
  mode === "dev"
    ? [
        root + "frontend/node_modules/next/dist/bin/next",
        "dev",
        "--hostname",
        env.HOST ?? "0.0.0.0",
        "--port",
        env.PORT ?? "3000",
      ]
    : [root + "frontend/.next/standalone/frontend/server.js"];
const child = spawn(process.execPath, command, {
  cwd: root + "frontend",
  env: { ...env, HOSTNAME: env.HOST ?? "0.0.0.0" },
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 1));
