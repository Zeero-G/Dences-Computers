import { readFile, writeFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
const [mode, directory] = process.argv.slice(2);
const root = resolve(directory);
const manifest = JSON.parse(
  await readFile(resolve(root, "package.json"), "utf8"),
);
if (mode === "prepare") {
  const overrides = {};
  for (const [parent, value] of Object.entries(manifest.overrides ?? {})) {
    if (typeof value === "string") overrides[parent] = value;
    else
      for (const [child, version] of Object.entries(value)) {
        if (typeof version !== "string")
          throw new Error("Unsupported nested npm override");
        overrides[child === "." ? parent : `${parent}>${child}`] = version;
      }
  }
  manifest.pnpm = {
    ...manifest.pnpm,
    overrides: { ...manifest.pnpm?.overrides, ...overrides },
  };
  await writeFile(
    resolve(root, "package.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
} else if (mode === "verify") {
  const lock = JSON.parse(
    await readFile(resolve(root, "package-lock.json"), "utf8"),
  );
  const allowed = new Set(
    Object.entries(lock.packages)
      .filter(([path]) => path)
      .map(
        ([path, entry]) =>
          `${entry.name ?? path.split("node_modules/").at(-1)}@${entry.version}`,
      ),
  );
  let checked = 0;
  async function walk(modules) {
    let entries;
    try {
      entries = await readdir(modules, { withFileTypes: true });
    } catch (e) {
      if (e.code === "ENOENT") return;
      throw e;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const path = resolve(modules, entry.name);
      if (entry.name.startsWith("@")) {
        await walk(path);
        continue;
      }
      let p;
      try {
        p = JSON.parse(await readFile(resolve(path, "package.json"), "utf8"));
      } catch (e) {
        if (e.code === "ENOENT") continue;
        throw e;
      }
      if (!allowed.has(`${p.name}@${p.version}`))
        throw new Error(
          `Container dependency not present in npm lockfile: ${p.name}@${p.version}`,
        );
      checked++;
      await walk(resolve(path, "node_modules"));
    }
  }
  await walk(resolve(root, "node_modules"));
  if (!checked) throw new Error("Empty container dependency installation");
  console.log(`Verified ${checked} installed packages against npm lockfile`);
} else throw new Error("Use prepare or verify and a project directory");
