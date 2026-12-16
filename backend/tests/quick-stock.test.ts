import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database } from "../src/lib/db.ts";
import { saveProduct, inventory } from "../src/modules/business.ts";
import { quickStock } from "../src/modules/quick-stock.ts";
import { labelBatch, markLabelsPrinted } from "../src/modules/labels.ts";
if (
  !process.env.DATABASE_URL ||
  !new URL(process.env.DATABASE_URL).pathname.endsWith("_test")
)
  throw new Error("Separate _test database required");
const db = database();
after(async () => {
  await db.$disconnect();
});
test("quick accessory receiving is atomic, retry safe, scoped and selectable by group/print status", async () => {
  const shopId = `quick-${randomUUID()}`;
  await db.shop.create({
    data: { id: shopId, name: "Quick stock test", address: "Test" },
  });
  const actor = { id: `test-${randomUUID()}`, role: "admin", shopId: null };
  const product = await saveProduct(actor, {
    shopId,
    name: "Test cable",
    brand: "",
    category: "Accessories",
    stockGroup: "Cables",
    condition: "New",
    serialized: false,
    lowStock: 3,
    published: false,
    summary: "",
    color: "",
  });
  const second = await saveProduct(actor, {
    shopId,
    name: "Test dock",
    brand: "",
    category: "Accessories",
    stockGroup: "Docks",
    condition: "New",
    serialized: false,
    lowStock: 3,
    published: false,
    summary: "",
    color: "",
  });
  const row = {
    productId: product.id,
    operationId: randomUUID(),
    quantity: 5,
    unitCost: 10000,
    sellingPrice: 20000,
    warranty: "6 months",
  };
  const payload = { shopId, operationId: randomUUID(), rows: [row] };
  await assert.rejects(
    quickStock({ ...actor, role: "worker", shopId }, payload),
    /Owner or admin/,
  );
  await quickStock(actor, payload);
  await quickStock(actor, payload);
  assert.equal(
    (await inventory(actor, shopId)).find((p) => p.id === product.id)
      ?.available,
    5,
  );
  assert.equal(
    (await db.product.findUniqueOrThrow({ where: { id: product.id } }))
      .warranty,
    "6 months",
  );
  await assert.rejects(
    quickStock(actor, { ...payload, rows: [{ ...row, quantity: 6 }] }),
    /different details/,
  );
  const invalid = {
    shopId,
    operationId: randomUUID(),
    rows: [
      { ...row, operationId: randomUUID() },
      { ...row, productId: "missing", operationId: randomUUID() },
    ],
  };
  await assert.rejects(quickStock(actor, invalid), /active quantity/);
  assert.equal(
    (await db.stockLot.findMany({ where: { productId: product.id } })).length,
    1,
    "failed batch must roll back earlier rows",
  );
  const batch = await labelBatch(actor, {
    shopId,
    category: "Accessories",
    stockGroup: "Cables",
    printStatus: "unprinted",
  });
  assert.equal(batch.total, 1);
  assert.equal(batch.labels[0].compact, true);
  assert.equal(
    (await labelBatch(actor, { shopId, stockGroup: "Docks" })).total,
    0,
    "names without stock must not print",
  );
  await markLabelsPrinted(actor, { barcodes: [product.barcode] });
  assert.equal(
    (await labelBatch(actor, { shopId, printStatus: "unprinted" })).total,
    0,
  );
  assert.equal(
    (await labelBatch(actor, { shopId, printStatus: "printed" })).total,
    1,
  );
  assert.equal(
    (
      await labelBatch(actor, {
        shopId,
        category: "Phones",
        printStatus: "all",
      })
    ).total,
    0,
  );
  await quickStock(actor, {
    shopId,
    operationId: randomUUID(),
    rows: [{ ...row, operationId: randomUUID(), quantity: 2 }],
  });
  assert.equal(
    (await labelBatch(actor, { shopId, printStatus: "unprinted" })).total,
    1,
    "new receipt needs stickers again",
  );
  assert.equal(
    (await db.product.findUniqueOrThrow({ where: { id: second.id } }))
      .sellingPrice,
    0,
  );
});
