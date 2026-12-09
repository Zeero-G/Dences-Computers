import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const script = new URL("../scripts/container-locks.mjs", import.meta.url)
  .pathname;
test("container import preserves overrides and rejects dependency drift", async () => {
  const directory = await mkdtemp(join(tmpdir(), "dences-lock-"));
  try {
    await writeFile(
      join(directory, "package.json"),
      JSON.stringify({ overrides: { "@prisma/config": { effect: "3.22.1" } } }),
    );
    const run = (mode) =>
      spawnSync(process.execPath, [script, mode, directory], {
        encoding: "utf8",
      });
    assert.equal(run("prepare").status, 0);
    assert.equal(
      JSON.parse(await readFile(join(directory, "package.json"), "utf8")).pnpm
        .overrides["@prisma/config>effect"],
      "3.22.1",
    );
    await writeFile(
      join(directory, "package-lock.json"),
      JSON.stringify({
        packages: { "node_modules/effect": { version: "3.22.1" } },
      }),
    );
    assert.notEqual(run("verify").status, 0, "empty installs fail");
    await mkdir(join(directory, "node_modules/effect"), { recursive: true });
    await writeFile(
      join(directory, "node_modules/effect/package.json"),
      JSON.stringify({ name: "effect", version: "3.22.1" }),
    );
    assert.equal(run("verify").status, 0);
    await writeFile(
      join(directory, "node_modules/effect/package.json"),
      JSON.stringify({ name: "effect", version: "3.20.0" }),
    );
    assert.notEqual(
      run("verify").status,
      0,
      "security override regressions fail",
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
