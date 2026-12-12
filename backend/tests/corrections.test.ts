import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomInt } from "node:crypto";
import { database } from "../src/lib/db.ts";
import {
  saveProduct,
  receiveStock,
  createSale,
  addExpense,
  paySalary,
  finances,
  getSale,
} from "../src/modules/business.ts";
import {
  correctBill,
  correctExpense,
  correctSalary,
} from "../src/modules/corrections.ts";
if (
  !process.env.DATABASE_URL ||
  !new URL(process.env.DATABASE_URL).pathname.endsWith("_test")
)
  throw new Error("Correction tests require a separate _test database");
const db = database();
after(async () => {
  await db.$disconnect();
});
async function setup() {
  const suffix = randomUUID().slice(0, 8),
    shopId = `correction-${suffix}`,
    admin = { id: `correct-admin-${suffix}`, role: "admin", shopId: null };
  await db.shop.create({
    data: { id: shopId, name: "Correction test shop", address: "Test address" },
  });
  return { shopId, admin, suffix };
}
const correction = (version = 0) => ({
  version,
  operationId: randomUUID(),
  reason: "Corrected an entry mistake",
});
test("expense and salary corrections retain originals, reject stale/duplicate changes and update reports", async () => {
  const { shopId, admin, suffix } = await setup();
  const expense = await addExpense(admin, {
    shopId,
    title: "Utilities",
    description: "Original",
    amount: 10000,
    method: "CASH",
    operationId: randomUUID(),
  });
  const patch = {
    ...correction(),
    title: "Electricity",
    description: "Corrected description",
    amount: 12000,
    method: "CARD",
    reference: "",
  };
  await assert.rejects(
    correctExpense({ ...admin, role: "worker", shopId }, expense.id, patch),
    /Owner or admin/,
  );
  const edited = await correctExpense(admin, expense.id, patch);
  assert.equal(edited.version, 1);
  assert.equal(edited.createdAt.toISOString(), expense.createdAt.toISOString());
  assert.equal((await correctExpense(admin, expense.id, patch)).version, 1);
  await assert.rejects(
    correctExpense(admin, expense.id, { ...patch, amount: 13000 }),
    /reused/,
  );
  await assert.rejects(
    correctExpense(admin, expense.id, { ...patch, operationId: randomUUID() }),
    /changed/,
  );
  const audit = await db.auditEvent.findUniqueOrThrow({
    where: { id: `correction:${patch.operationId}` },
  });
  const details = audit.details as {
    before: { amount: number };
    after: { amount: number };
    reason: string;
  };
  assert.equal(details.before.amount, 10000);
  assert.equal(details.after.amount, 12000);
  assert.equal(details.reason, patch.reason);
  const user = await db.user.create({
    data: {
      id: `salary-worker-${suffix}`,
      name: "Test employee",
      email: `correct-${suffix}@example.test`,
      role: "worker",
      shopId,
    },
  });
  const employee = await db.employee.create({
    data: { shopId, userId: user.id, name: user.name, monthlySalary: 100000 },
  });
  const salary = await paySalary(admin, {
    employeeId: employee.id,
    period: "2026-12",
    amount: 100000,
    method: "CASH",
    operationId: randomUUID(),
  });
  const salaryPatch = {
    ...correction(),
    employeeId: employee.id,
    period: "2026-12",
    amount: 90000,
    method: "TRANSFER",
    reference: "verified-test",
  };
  const changed = await correctSalary(admin, salary.id, salaryPatch);
  assert.equal(changed.amount, 90000);
  assert.equal(changed.createdAt.toISOString(), salary.createdAt.toISOString());
  assert.equal((await correctSalary(admin, salary.id, salaryPatch)).version, 1);
  await assert.rejects(
    correctSalary(admin, salary.id, {
      ...salaryPatch,
      ...correction(1),
      reference: "",
    }),
    /reference/,
  );
  const competing = await Promise.allSettled([
    correctExpense(admin, expense.id, {
      ...patch,
      ...correction(1),
      amount: 14000,
    }),
    correctExpense(admin, expense.id, {
      ...patch,
      ...correction(1),
      amount: 15000,
    }),
  ]);
  assert.equal(
    competing.filter((result) => result.status === "fulfilled").length,
    1,
  );
  assert.equal(
    (await db.expense.findUniqueOrThrow({ where: { id: expense.id } })).version,
    2,
  );
  const report = await finances(admin, shopId);
  assert.equal(report.salaryTotal, 90000);
  assert.ok([14000, 15000].includes(report.expenseTotal));
  const duplicate = await paySalary(admin, {
    employeeId: employee.id,
    period: "2026-11",
    amount: 100,
    method: "CASH",
    operationId: randomUUID(),
  });
  await assert.rejects(
    correctSalary(admin, salary.id, {
      ...salaryPatch,
      ...correction(1),
      period: duplicate.period,
    }),
  );
  assert.equal(
    (await db.salaryPayment.findUniqueOrThrow({ where: { id: salary.id } }))
      .version,
    1,
  );
});
test("paid bill revisions swap exact devices and quantities atomically, preserve costs and prevent overselling", async () => {
  const { shopId, admin } = await setup();
  const product = (name: string, extra = {}) =>
    saveProduct(admin, {
      shopId,
      name,
      brand: "Test",
      category: "Accessories",
      condition: "New",
      serialized: false,
      sellingPrice: 1000,
      lowStock: 2,
      published: false,
      color: "",
      summary: "",
      ...extra,
    });
  const quantity = await product("Quantity item");
  const phone = await product("iPhone test", {
    category: "Phones",
    brand: "Apple",
    serialized: true,
    sellingPrice: 0,
  });
  const receive = (
    productId: string,
    count: number,
    unitCost: number,
    extra = {},
  ) =>
    receiveStock(admin, {
      productId,
      quantity: count,
      unitCost,
      operationId: randomUUID(),
      ...extra,
    });
  const lotA = await receive(quantity.id, 2, 100);
  const lotB = await receive(quantity.id, 4, 300);
  const imei = () =>
    `9${String(randomInt(1000000000, 9999999999)).padEnd(14, "0")}`;
  const devices = await receive(phone.id, 2, 0, {
    units: [
      {
        imei: imei(),
        unitCost: 8000,
        sellingPrice: 20000,
        color: "Blue",
        storage: "128 GB",
      },
      {
        imei: imei(),
        unitCost: 12000,
        sellingPrice: 25000,
        color: "Black",
        storage: "256 GB",
      },
    ],
  });
  const sale = (
    lines: { barcode: string; quantity: number; unitPrice?: number }[],
    paid = true,
  ) =>
    createSale(admin, {
      shopId,
      operationId: randomUUID(),
      customer: "Test customer",
      customerAddress: "Test address",
      phone: "0771234567",
      paid,
      method: "CASH",
      lines: lines.map((line) => ({ ...line, warranty: "1 month" })),
    });
  const bill = await sale([
    { barcode: quantity.barcode, quantity: 3 },
    { barcode: devices.units[0].barcode, quantity: 1 },
  ]);
  assert.equal(bill.cost, 8500);
  assert.equal(bill.allocationVerified, true);
  const buyer = await sale([{ barcode: quantity.barcode, quantity: 1 }]);
  const oldLot = await receive(quantity.id, 1, 50);
  await db.stockLot.update({
    where: { id: oldLot.id },
    data: { createdAt: new Date(0) },
  });
  const originalQuantity = bill.lines.find(
    (line) => line.productId === quantity.id,
  )!;
  const originalPhone = bill.lines.find((line) => line.productId === phone.id)!;
  const patch = {
    ...correction(),
    customer: "Corrected customer",
    customerAddress: "Corrected address",
    phone: "0771234567",
    method: "CARD",
    reference: "",
    paymentVerified: true,
    lines: [
      {
        originalId: originalQuantity.id,
        barcode: quantity.barcode,
        quantity: 2,
        unitPrice: 1000,
        warranty: "2 months",
      },
      {
        originalId: originalPhone.id,
        barcode: devices.units[1].barcode,
        quantity: 1,
        unitPrice: 25000,
        warranty: "3 months",
      },
    ],
  };
  await assert.rejects(
    correctBill({ ...admin, role: "worker", shopId }, bill.id, patch),
    /Owner or admin/,
  );
  await assert.rejects(
    correctBill(admin, bill.id, { ...patch, paymentVerified: false }),
    /Verify/,
  );
  const updated = await correctBill(admin, bill.id, patch);
  assert.equal(updated.version, 1);
  assert.equal(updated.total, 27000);
  assert.equal(updated.cost, 12200);
  assert.equal(updated.paidAt!.toISOString(), bill.paidAt!.toISOString());
  assert.equal(updated.number, bill.number);
  assert.equal(
    (
      await db.stockUnit.findUniqueOrThrow({
        where: { id: devices.units[0].id },
      })
    ).sold,
    false,
  );
  assert.equal(
    (
      await db.stockUnit.findUniqueOrThrow({
        where: { id: devices.units[1].id },
      })
    ).saleId,
    bill.id,
  );
  assert.equal(
    (await db.stockLot.findUniqueOrThrow({ where: { id: lotA.id } })).remaining,
    0,
  );
  assert.equal(
    (await db.stockLot.findUniqueOrThrow({ where: { id: lotB.id } })).remaining,
    3,
  );
  assert.equal(
    (await db.stockLot.findUniqueOrThrow({ where: { id: oldLot.id } }))
      .remaining,
    1,
  );
  const revision = await db.saleRevision.findUniqueOrThrow({
    where: { saleId_version: { saleId: bill.id, version: 0 } },
  });
  assert.equal((revision.snapshot as { total: number }).total, bill.total);
  assert.equal((revision.snapshot as { cost: number }).cost, 8500);
  const moves = await db.stockMovement.count({ where: { reference: bill.id } });
  assert.equal((await correctBill(admin, bill.id, patch)).version, 1);
  assert.equal(
    await db.stockMovement.count({ where: { reference: bill.id } }),
    moves,
  );
  await assert.rejects(
    correctBill(admin, bill.id, { ...patch, operationId: randomUUID() }),
    /changed/,
  );
  const huge = {
    ...patch,
    ...correction(1),
    lines: patch.lines.map((line) =>
      line.barcode === quantity.barcode ? { ...line, quantity: 1000 } : line,
    ),
  };
  await assert.rejects(
    correctBill(admin, bill.id, huge),
    /insufficient|enough/,
  );
  assert.equal((await getSale(admin, bill.id)).version, 1);
  assert.equal(await db.saleRevision.count({ where: { saleId: bill.id } }), 1);
  assert.equal(
    (
      await db.stockUnit.findUniqueOrThrow({
        where: { id: devices.units[1].id },
      })
    ).sold,
    true,
  );
  assert.equal((await getSale(admin, buyer.id)).cost, 300);
  const currentLines = updated.lines.map((line) => ({
    originalId: line.id,
    barcode: line.barcode,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    warranty: line.warranty,
  }));
  const concurrent = await Promise.allSettled([
    correctBill(admin, bill.id, {
      ...patch,
      ...correction(1),
      lines: currentLines,
      customer: "First correction",
    }),
    correctBill(admin, bill.id, {
      ...patch,
      ...correction(1),
      lines: currentLines,
      customer: "Second correction",
    }),
  ]);
  assert.equal(concurrent.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    await db.stockMovement.count({ where: { reference: bill.id } }),
    moves,
  );
  const latest = await getSale(admin, bill.id);
  const target = await sale([{ barcode: quantity.barcode, quantity: 1 }]);
  const toDevice = (version: number) => ({
    ...correction(version),
    customer: "Test customer",
    customerAddress: "Test address",
    phone: "0771234567",
    method: "CASH",
    reference: "",
    paymentVerified: true,
    lines: [
      {
        barcode: devices.units[0].barcode,
        quantity: 1,
        unitPrice: 20000,
        warranty: "1 month",
      },
    ],
  });
  const race = await Promise.allSettled([
    correctBill(admin, bill.id, toDevice(latest.version)),
    correctBill(admin, target.id, toDevice(target.version)),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    await db.stockAllocation.count({ where: { unitId: devices.units[0].id } }),
    1,
  );
  const balances = await db.stockLot.findMany({
    where: { product: { shopId } },
  });
  assert.ok(
    balances.every(
      (lot) => lot.remaining >= 0 && lot.remaining <= lot.quantity,
    ),
  );
});
test("unpaid revisions do not allocate stock, and unverifiable legacy allocations cannot be guessed", async () => {
  const { shopId, admin } = await setup();
  const product = await saveProduct(admin, {
    shopId,
    name: "Legacy quantity test",
    brand: "Test",
    category: "Accessories",
    condition: "New",
    serialized: false,
    sellingPrice: 1000,
    lowStock: 2,
    published: false,
    color: "",
    summary: "",
  });
  await receiveStock(admin, {
    productId: product.id,
    quantity: 5,
    unitCost: 100,
    operationId: randomUUID(),
  });
  const make = (paid: boolean) =>
    createSale(admin, {
      shopId,
      operationId: randomUUID(),
      customer: "Test",
      customerAddress: "Test address",
      phone: "0771234567",
      paid,
      method: "CASH",
      lines: [
        { barcode: product.barcode, quantity: 1, warranty: "No warranty" },
      ],
    });
  const unpaid = await make(false);
  const fields = {
    customer: "Changed",
    customerAddress: "Test address",
    phone: "0771234567",
    method: "CASH",
    reference: "",
    paymentVerified: false,
  };
  const changed = await correctBill(admin, unpaid.id, {
    ...fields,
    ...correction(),
    lines: [
      {
        originalId: unpaid.lines[0].id,
        barcode: product.barcode,
        quantity: 2,
        unitPrice: 900,
        warranty: "No warranty",
      },
    ],
  });
  assert.equal(changed.status, "UNPAID");
  assert.equal(
    await db.stockAllocation.count({ where: { saleId: unpaid.id } }),
    0,
  );
  assert.equal(
    (await db.stockLot.findFirstOrThrow({ where: { productId: product.id } }))
      .remaining,
    5,
  );
  const paid = await make(true);
  await db.stockAllocation.deleteMany({ where: { saleId: paid.id } });
  await db.sale.update({
    where: { id: paid.id },
    data: { allocationVerified: false },
  });
  const same = {
    ...fields,
    ...correction(),
    lines: [
      {
        originalId: paid.lines[0].id,
        barcode: product.barcode,
        quantity: 1,
        unitPrice: 1000,
        warranty: "No warranty",
      },
    ],
  };
  assert.equal((await correctBill(admin, paid.id, same)).version, 1);
  await assert.rejects(
    correctBill(admin, paid.id, {
      ...same,
      ...correction(1),
      paymentVerified: true,
      lines: [{ ...same.lines[0], quantity: 2 }],
    }),
    /allocations need review/,
  );
  assert.equal(
    (await db.stockLot.findFirstOrThrow({ where: { productId: product.id } }))
      .remaining,
    4,
  );
});
