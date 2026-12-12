import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database } from "../src/lib/db.ts";
import { statistics } from "../src/modules/statistics.ts";
import {
  saveProduct,
  receiveStock,
  createSale,
} from "../src/modules/business.ts";
if (
  !process.env.DATABASE_URL ||
  !new URL(process.env.DATABASE_URL).pathname.endsWith("_test")
)
  throw new Error("Statistics tests require a separate _test database");
const db = database();
after(async () => {
  await db.$disconnect();
});
test("admin statistics reconcile paid sales and costs across Colombo day/week/month boundaries", async () => {
  const suffix = randomUUID().slice(0, 8);
  const shopId = `stats-${suffix}`,
    other = `stats-other-${suffix}`;
  const actor = { id: `stats-admin-${suffix}`, role: "admin", shopId: null };
  const now = new Date("2026-12-12T12:00:00Z");
  await db.shop.createMany({
    data: [
      { id: shopId, name: "Statistics test shop", address: "Test" },
      { id: other, name: "Other test shop", address: "Test" },
    ],
  });
  for (const role of ["worker", "owner"])
    await assert.rejects(
      statistics({ ...actor, role }, shopId, "day", now),
      /Admin access/,
    );
  await assert.rejects(statistics(actor, shopId, "all", now), /Choose day/);
  const product = (name: string, overrides = {}) => ({
    shopId,
    name,
    brand: "Test",
    category: "Accessories",
    condition: "New",
    serialized: false,
    sellingPrice: 5000,
    lowStock: 2,
    published: false,
    color: "",
    summary: "",
    ...overrides,
  });
  const phone = await saveProduct(
    actor,
    product("iPhone test", {
      category: "Phones",
      brand: "Apple",
      serialized: true,
      sellingPrice: 0,
    }),
  );
  const accessory = await saveProduct(actor, product("Cable"));
  const idle = await saveProduct(actor, product("Idle stock"));
  const receipt = (productId: string, quantity: number, extra = {}) =>
    receiveStock(actor, {
      productId,
      quantity,
      unitCost: 1000,
      operationId: randomUUID(),
      ...extra,
    });
  const lot = await receipt(phone.id, 2, {
    units: [
      {
        imei: `8${Date.now().toString().slice(-12)}1`,
        unitCost: 8000,
        sellingPrice: 20000,
        color: "Blue",
        storage: "128 GB",
      },
      {
        imei: `8${Date.now().toString().slice(-12)}2`,
        unitCost: 12000,
        sellingPrice: 30000,
        color: "Black",
        storage: "256 GB",
      },
    ].map((unit) => ({ ...unit, imei: unit.imei.padEnd(15, "0") })),
  });
  await receipt(accessory.id, 10);
  await receipt(idle.id, 3);
  const bill = async (
    lines: { barcode: string; quantity: number; unitPrice?: number }[],
    paidAt: string,
    paid = true,
  ) => {
    const sale = await createSale(actor, {
      shopId,
      operationId: randomUUID(),
      customer: "Test customer",
      customerAddress: "Test address",
      phone: "0771234567",
      paid,
      method: "CASH",
      lines: lines.map((line) => ({ ...line, warranty: "No warranty" })),
    });
    if (paid)
      await db.sale.update({
        where: { id: sale.id },
        data: { paidAt: new Date(paidAt) },
      });
    return sale;
  };
  await bill(
    [
      { barcode: lot.units[0].barcode, quantity: 1, unitPrice: 18000 },
      { barcode: accessory.barcode, quantity: 2 },
    ],
    "2026-12-11T18:30:00Z",
  );
  await bill(
    [{ barcode: lot.units[1].barcode, quantity: 1 }],
    "2026-12-06T18:29:59Z",
  );
  await bill(
    [{ barcode: accessory.barcode, quantity: 1 }],
    "2026-12-11T18:29:59Z",
  );
  await bill(
    [{ barcode: accessory.barcode, quantity: 1 }],
    "2026-12-12T12:00:01Z",
  );
  await bill([{ barcode: accessory.barcode, quantity: 2 }], "", false);
  await db.expense.createMany({
    data: [
      {
        shopId,
        title: "Daily",
        amount: 1500,
        method: "CASH",
        actorId: actor.id,
        operationId: randomUUID(),
        createdAt: new Date("2026-12-11T18:30:00Z"),
      },
      {
        shopId,
        title: "Previous day",
        amount: 500,
        method: "CASH",
        actorId: actor.id,
        operationId: randomUUID(),
        createdAt: new Date("2026-12-11T18:29:59Z"),
      },
      {
        shopId,
        title: "Future",
        amount: 999,
        method: "CASH",
        actorId: actor.id,
        operationId: randomUUID(),
        createdAt: new Date("2026-12-12T12:00:01Z"),
      },
      {
        shopId: other,
        title: "Other shop",
        amount: 99000,
        method: "CASH",
        actorId: actor.id,
        operationId: randomUUID(),
        createdAt: now,
      },
    ],
  });
  const employee = await db.employee.create({
    data: { shopId, name: "Test salary", monthlySalary: 2000 },
  });
  await db.salaryPayment.create({
    data: {
      employeeId: employee.id,
      period: "2026-12",
      amount: 2000,
      method: "CASH",
      actorId: actor.id,
      operationId: randomUUID(),
      createdAt: now,
    },
  });
  const daily = await statistics(actor, shopId, "day", now);
  assert.deepEqual(daily.totals, {
    income: 28000,
    stockCost: 10000,
    expenses: 1500,
    salaries: 2000,
    phoneMargin: 18000,
    exchangeCollected: 0,
    cashCollected: 28000,
    grossProfit: 18000,
    profit: 14500,
    paidBills: 1,
    units: 3,
    discount: 2000,
    averageBill: 28000,
  });
  assert.equal(daily.start, "2026-12-11T18:30:00.000Z");
  assert.equal(daily.items[0].productId, accessory.id);
  assert.equal(daily.items[0].quantity, 2);
  assert.equal(daily.trend.length, 18);
  assert.equal(
    daily.trend.reduce((sum, row) => sum + row.income, 0),
    28000,
  );
  assert.equal(
    daily.trend.reduce((sum, row) => sum + row.expenses, 0),
    3500,
  );
  assert.equal(daily.trend[0].expenses, 1500);
  assert.ok(
    daily.restock.some(
      (item) => item.productId === phone.id && item.available === 0,
    ),
  );
  assert.ok(
    daily.noSales.some(
      (item) => item.productId === idle.id && item.available === 3,
    ),
  );
  assert.equal(
    daily.categories.reduce((sum, row) => sum + row.quantity, 0),
    daily.totals.units,
  );
  const weekly = await statistics(actor, shopId, "week", now);
  assert.equal(weekly.start, "2026-12-06T18:30:00.000Z");
  assert.equal(weekly.totals.income, 33000);
  assert.equal(weekly.totals.profit, 18000);
  assert.equal(weekly.totals.units, 4);
  const monthly = await statistics(actor, shopId, "month", now);
  assert.equal(monthly.totals.income, 63000);
  assert.equal(monthly.totals.stockCost, 23000);
  assert.equal(monthly.totals.profit, 36000);
  assert.equal(monthly.totals.units, 5);
  const empty = await statistics(actor, other, "day", now);
  assert.equal(empty.totals.income, 0);
  assert.equal(empty.totals.expenses, 99000);
  assert.equal(empty.totals.profit, -99000);
  assert.deepEqual(empty.items, []);
});
