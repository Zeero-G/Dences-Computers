// Local operator tool: never runs during setup, migration or application startup.
import { readFile, mkdir, chmod, access, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { z } from "zod";
const root = fileURLToPath(new URL("../../", import.meta.url));
const config = JSON.parse(await readFile(root + ".local/runtime.json", "utf8"));
Object.assign(process.env, config);
const { database } = await import("../src/lib/db.ts");
const { atomic, freshBarcode } = await import("../src/modules/business.ts");
const { clearBusinessData } = await import("../src/modules/maintenance.ts");
const db = database();
try {
  const shopIds = process.argv
    .filter((a) => a.startsWith("--shop="))
    .map((a) => a.slice(7));
  const shops = await db.shop.findMany({
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const clearOnly = process.argv.includes("--clear-only");
  const clear = clearOnly || process.argv.includes("--clear-business-data");
  if (!shopIds.length && !clearOnly) {
    console.log(JSON.stringify({ shops }, null, 2));
    process.exitCode = 0;
  } else {
    if (
      !clear &&
      (await db.product.count({ where: { shopId: { in: shopIds } } }))
    )
      throw new Error(
        "Import only into empty shops; existing products were not changed",
      );
    if (shopIds.some((id) => !shops.some((s) => s.id === id)))
      throw new Error("Unknown shop");
    const source = z
      .object({
        source: z.literal("Stock.xlsx"),
        rows: z
          .array(
            z.object({
              name: z.string().min(1).max(200),
              stockGroup: z.string().min(1).max(100),
              quantity: z.number().int().positive().max(10000),
              sourceRow: z.number().int().positive(),
            }),
          )
          .min(1),
      })
      .parse(
        JSON.parse(await readFile(root + "data/stock-import.json", "utf8")),
      );
    const actor = await db.user.findFirst({
      where: { role: "admin", disabled: false },
      select: { id: true, role: true, shopId: true },
    });
    if (!actor) throw new Error("An existing active admin is required");
    const operationId = randomUUID();
    let backup: string | null = null;
    if (clear) {
      const backupDir = root + ".local/backups";
      await mkdir(backupDir, { recursive: true, mode: 0o700 });
      backup = `${backupDir}/before-stock-import-${new Date().toISOString().replace(/[:.]/g, "-")}.dump`;
      const dump = spawnSync(
        "/usr/lib/postgresql/18/bin/pg_dump",
        ["--dbname", config.DATABASE_URL, "--format=custom", "--file", backup],
        {
          env: { ...process.env, PGDATABASE: config.DATABASE_URL },
          encoding: "utf8",
        },
      );
      if (dump.status !== 0)
        throw new Error("Backup failed; database was not cleared");
      await chmod(backup, 0o600);
      await access(backup);
      console.log(`Private backup saved: ${backup}`);
      await clearBusinessData(actor, {
        confirmation: "CLEAR BUSINESS DATA",
        operationId,
      });
    }
    await atomic(async (tx) => {
      for (const shopId of [...new Set(shopIds)]) {
        for (const row of source.rows)
          await tx.product.create({
            data: {
              shopId,
              name: row.name,
              brand: "",
              category: "Accessories",
              stockGroup: row.stockGroup,
              condition: "New",
              serialized: false,
              barcode: freshBarcode(),
              published: false,
              sellingPrice: 0,
              warranty: "No warranty",
              specs: [
                ["Stock.xlsx quantity", String(row.quantity)],
                ["Stock.xlsx row", String(row.sourceRow)],
              ],
            },
          });
        await tx.auditEvent.create({
          data: {
            actorId: actor.id,
            action: "STOCK_NAMES_IMPORTED",
            entityId: operationId,
            details: {
              shopId,
              source: source.source,
              products: source.rows.length,
              sourceHash: createHash("sha256")
                .update(JSON.stringify(source))
                .digest("hex"),
            },
          },
        });
        await tx.outboxEvent.create({
          data: {
            shopId,
            kind: "STOCK_NAMES_IMPORTED",
            entityId: operationId,
            payload: { products: source.rows.length },
          },
        });
      }
    });
    await writeFile(
      root + ".local/last-stock-import.json",
      JSON.stringify({
        operationId,
        backup,
        shopIds,
        productsPerShop: source.rows.length,
      }),
      { mode: 0o600 },
    );
    console.log(
      clearOnly
        ? "Business data cleared. Accounts, shop settings, receipt numbering and audit history retained."
        : `Imported ${source.rows.length} accessory names per selected shop. No stock, prices or costs were invented.`,
    );
  }
} finally {
  await db.$disconnect();
}
