import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomInt } from "node:crypto";
import { database } from "../src/lib/db.ts";
import {
  createSale,
  saveProduct,
  receiveStock,
  inventory,
  getSale,
  finances,
} from "../src/modules/business.ts";
import { exchanges } from "../src/modules/exchanges.ts";
import { statistics } from "../src/modules/statistics.ts";
import { correctBill } from "../src/modules/corrections.ts";
if (
  !process.env.DATABASE_URL ||
  !new URL(process.env.DATABASE_URL).pathname.endsWith("_test")
)
  throw new Error("Exchanges require a separate _test database");
const db = database();
after(async () => {
  await db.$disconnect();
});
const imei = () =>
  `7${String(randomInt(0, 100000000000000)).padStart(14, "0")}`;
async function fixture() {
  const shopId = `exchange-${randomUUID().slice(0, 8)}`;
  const admin = { id: `admin-${shopId}`, role: "admin", shopId: null };
  const worker = { id: `worker-${shopId}`, role: "worker", shopId };
  await db.shop.create({
    data: { id: shopId, name: "Exchange test shop", address: "Test address" },
  });
  const product = await saveProduct(admin, {
    shopId,
    name: "Shop phone",
    brand: "Apple",
    category: "Phones",
    condition: "Used",
    serialized: true,
    lowStock: 1,
    published: false,
    summary: "",
    color: "",
    storage: "",
  });
  const lot = await receiveStock(admin, {
    productId: product.id,
    quantity: 1,
    unitCost: 12000000,
    sellingPrice: 15000000,
    operationId: randomUUID(),
    units: [{ imei: imei(), color: "Black", storage: "128 GB" }],
  });
  const request = {
    shopId,
    operationId: randomUUID(),
    customer: "Test customer",
    customerAddress: "Test address",
    phone: "0771234567",
    paid: true,
    method: "CASH",
    lines: [
      { barcode: lot.units[0].barcode, quantity: 1, warranty: "No warranty" },
    ],
    exchange: {
      name: "iPhone 14",
      brand: "Apple",
      imei: imei(),
      value: 10000000,
      color: "Purple",
      storage: "256 GB",
      grade: "B",
      osVersion: "27.1",
      batteryHealth: 84,
      importCountry: "Test country",
      notes: "Screen inspected",
      verified: true,
    },
  };
  return { admin, worker, shopId, product, lot, request };
}
test("exchange bills customer phone details without incoming stock and allocates the scanned shop phone exactly once", async () => {
  const { worker, admin, shopId, product, lot, request } = await fixture();
  const sale = await createSale(worker, {
    ...request,
    exchange: { ...request.exchange, unitCost: 1, sellingPrice: 1 },
  });
  const phone = sale.exchange as {
    kind: string;
    name: string;
    balance: number;
    osVersion: string;
    batteryHealth: number;
  };
  assert.equal(phone.kind, "BILL_ONLY");
  assert.equal(phone.name, "iPhone 14");
  assert.equal(phone.balance, 5000000);
  assert.equal(phone.osVersion, "iOS 27.1");
  assert.equal(phone.batteryHealth, 84);
  assert.equal("unitCost" in phone, false);
  assert.equal("sellingPrice" in phone, false);
  assert.equal("unitId" in phone, false);
  assert.equal(sale.status, "PAID");
  assert.equal(sale.total, 15000000);
  assert.equal(sale.lines[0].barcode, lot.units[0].barcode);
  assert.equal("cost" in sale, false);
  assert.equal("profit" in sale, false);
  assert.equal("phoneMargin" in sale, false);
  assert.equal(sale.canEdit, false);
  assert.equal(
    (await db.stockUnit.findUniqueOrThrow({ where: { id: lot.units[0].id } }))
      .sold,
    true,
  );
  assert.equal(
    await db.stockUnit.count({ where: { imei: request.exchange.imei } }),
    0,
  );
  assert.equal(
    await db.stockLot.count({ where: { productId: product.id } }),
    1,
  );
  assert.equal(await db.product.count({ where: { shopId } }), 1);
  assert.equal((await inventory(worker, shopId))[0].available, 0);
  const managed = await getSale(admin, sale.id);
  assert.equal(managed.phoneMargin, 3000000);
  assert.equal(managed.exchangeCollected, 5000000);
  assert.equal(managed.profit, 8000000);
  assert.equal((await createSale(worker, request)).id, sale.id);
  assert.equal(
    await db.stockMovement.count({
      where: { productId: product.id, reason: "EXCHANGE_RECEIVED" },
    }),
    0,
  );
  assert.equal(
    await db.stockAllocation.count({ where: { saleId: sale.id } }),
    1,
  );
  await assert.rejects(
    createSale(worker, {
      ...request,
      exchange: { ...request.exchange, value: 11000000 },
    }),
    /reused/,
  );
  await assert.rejects(
    correctBill(admin, sale.id, {
      ...request,
      version: 0,
      operationId: randomUUID(),
      reason: "Attempt correction",
      lines: [{ ...request.lines[0], unitPrice: 15000000 }],
    }),
    /Exchange bills/,
  );
  assert.equal(
    await db.auditEvent.count({
      where: { entityId: sale.id, action: "PHONE_EXCHANGED" },
    }),
    1,
  );
  assert.equal(
    await db.outboxEvent.count({
      where: { entityId: sale.id, kind: "PHONE_EXCHANGED" },
    }),
    1,
  );
});
test("invalid customer details, unverified payments and cross-shop access fail; allocation failure rolls back the bill", async () => {
  const { worker, product, request, lot } = await fixture();
  await assert.rejects(
    createSale({ ...worker, shopId: "other" }, request),
    /outside/,
  );
  await assert.rejects(
    createSale(worker, { ...request, paid: false }),
    /verified settlement/,
  );
  for (const patch of [
    { verified: false },
    { name: "" },
    { brand: "" },
    { imei: "123" },
    { color: "" },
    { storage: "" },
  ])
    await assert.rejects(
      createSale(worker, {
        ...request,
        exchange: { ...request.exchange, ...patch },
      }),
    );
  await assert.rejects(
    createSale(worker, {
      ...request,
      exchange: { ...request.exchange, imei2: request.exchange.imei },
    }),
    /different/,
  );
  await assert.rejects(
    createSale(worker, {
      ...request,
      exchange: { ...request.exchange, imei: lot.units[0].imei },
    }),
    /already available/,
  );
  await assert.rejects(
    createSale(worker, { ...request, method: "TRANSFER", reference: "" }),
    /reference/,
  );
  await db.stockLot.update({ where: { id: lot.id }, data: { remaining: 0 } });
  await assert.rejects(createSale(worker, request));
  assert.equal(await db.sale.count({ where: { shopId: request.shopId } }), 0);
  assert.equal(
    (await db.stockUnit.findUniqueOrThrow({ where: { id: lot.units[0].id } }))
      .sold,
    false,
  );
  assert.equal(
    await db.stockLot.count({ where: { productId: product.id } }),
    1,
  );
});
test("concurrent exchanges cannot bill the same shop phone twice", async () => {
  const { worker, request, product } = await fixture();
  const results = await Promise.allSettled([
    createSale(worker, request),
    createSale(worker, {
      ...request,
      operationId: randomUUID(),
      exchange: { ...request.exchange, imei: imei() },
    }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    await db.stockLot.count({ where: { productId: product.id } }),
    1,
  );
  assert.equal(await db.sale.count({ where: { shopId: request.shopId } }), 1);
});
test("Money and Statistics use confirmed balance-plus-margin profit without doubling repeated exchanges", async () => {
  const { admin, worker, request, shopId } = await fixture();
  await createSale(worker, request);
  await createSale(worker, request);
  await db.expense.create({
    data: {
      shopId,
      title: "Test expense",
      amount: 100000,
      method: "CASH",
      actorId: admin.id,
      operationId: randomUUID(),
    },
  });
  const employee = await db.employee.create({
    data: { shopId, name: "Test employee", monthlySalary: 200000 },
  });
  await db.salaryPayment.create({
    data: {
      employeeId: employee.id,
      period: "2026-12",
      amount: 200000,
      method: "CASH",
      actorId: admin.id,
      operationId: randomUUID(),
    },
  });
  const money = await finances(admin, shopId);
  assert.equal(money.revenue, 15000000);
  assert.equal(money.cost, 12000000);
  assert.equal(money.cashCollected, 5000000);
  assert.equal(money.phoneMargin, 3000000);
  assert.equal(money.exchangeCollected, 5000000);
  assert.equal(money.grossProfit, 8000000);
  assert.equal(money.netProfit, 7700000);
  assert.equal(money.paidBills, 1);
  await assert.rejects(finances(worker, shopId), /Owner or admin/);
  for (const period of ["day", "week", "month"]) {
    const stats = await statistics(
      admin,
      shopId,
      period,
      new Date(Date.now() + 1000),
    );
    assert.equal(stats.totals.income, 15000000);
    assert.equal(stats.totals.cashCollected, 5000000);
    assert.equal(stats.totals.phoneMargin, 3000000);
    assert.equal(stats.totals.exchangeCollected, 5000000);
    assert.equal(stats.totals.grossProfit, 8000000);
    assert.equal(stats.totals.profit, 7700000);
    assert.equal(stats.totals.units, 1);
    assert.equal(
      stats.trend.reduce((sum, r) => sum + r.exchangeCollected, 0),
      5000000,
    );
  }
});
test("exchange history is searchable, paginated and shop-scoped; workers never receive costs or profit", async () => {
  const { admin, worker, request, shopId } = await fixture();
  const sale = await createSale(worker, request);
  for (const search of [
    "iphone 14",
    request.exchange.imei,
    "Test customer",
    sale.number,
    request.lines[0].barcode,
  ]) {
    const history = await exchanges(admin, shopId, "all", search);
    assert.equal(history.items.length, 1);
    assert.equal(history.items[0].profit, 8000000);
  }
  const safe = await exchanges(worker, shopId);
  assert.equal(safe.canViewProfit, false);
  assert.equal(safe.items[0].id, sale.id);
  for (const field of ["cost", "profit", "phoneMargin", "exchangeCollected"])
    assert.equal(field in safe.items[0], false);
  assert.equal(
    (await exchanges(admin, shopId, "all", "missing")).items.length,
    0,
  );
  assert.equal((await exchanges(admin, shopId, "all", "", 25)).items.length, 0);
  await assert.rejects(exchanges(worker, "other"), /outside/);
  await assert.rejects(exchanges(admin, shopId, "all", "", -1), /page/);
  await assert.rejects(exchanges(admin, shopId, "invalid"), /valid report/);
  // A normal paid bill is not returned as an exchange.
  await db.sale.update({
    where: { id: sale.id },
    data: {
      exchange: (await import("../src/generated/prisma/client.ts")).Prisma
        .DbNull,
    },
  });
  assert.equal((await exchanges(admin, shopId)).items.length, 0);
});
test("refunds remain signed and legacy stock exchanges keep their original financial treatment", async () => {
  for (const value of [15000000, 17000000]) {
    const { admin, request, shopId } = await fixture();
    const sale = await createSale(admin, {
      ...request,
      exchange: { ...request.exchange, value },
    });
    assert.equal(sale.exchangeCollected, 15000000 - value);
    assert.equal(sale.profit, 3000000 + 15000000 - value);
    assert.equal(
      (await finances(admin, shopId)).cashCollected,
      15000000 - value,
    );
  }
  const { admin, request, shopId } = await fixture();
  const sale = await createSale(admin, request);
  await db.sale.update({
    where: { id: sale.id },
    data: {
      exchange: {
        name: "Legacy phone",
        imei: request.exchange.imei,
        unitId: "original-received-unit",
        value: 10000000,
        balance: 5000000,
      },
    },
  });
  const legacy = await finances(admin, shopId);
  assert.equal(legacy.grossProfit, 3000000);
  assert.equal(legacy.exchangeCollected, 0);
  assert.equal((await exchanges(admin, shopId)).items[0].profit, 3000000);
});
