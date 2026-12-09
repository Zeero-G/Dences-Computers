import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { database } from "../src/lib/db.ts";
import {
  reportStart,
  createSale,
  saveProduct,
  receiveStock,
  inventory,
  catalogue,
  paySale,
  getSale,
  finances,
  addEmployee,
  paySalary,
  addExpense,
  createStaff,
  saveShop,
} from "../src/modules/business.ts";
import {
  submitRequest,
  updateRequest,
  requestEvidence,
  validateEvidence,
} from "../src/modules/requests.ts";
import { barcodeSvg } from "../src/modules/labels.ts";
import { minorUnits, type Actor } from "../src/lib/policy.ts";
if (
  !process.env.DATABASE_URL ||
  !new URL(process.env.DATABASE_URL).pathname.endsWith("_test")
)
  throw new Error("Tests require a separate DATABASE_URL ending in _test");
const db = database();
const suffix = randomUUID().slice(0, 8);
const imei1 = String(
  (BigInt("0x" + randomBytes(8).toString("hex")) % 900000000000000n) +
    100000000000000n,
);
const imei2 = String(
  (BigInt("0x" + randomBytes(8).toString("hex")) % 900000000000000n) +
    100000000000000n,
);
const shopId = `test-${suffix}`,
  other = `other-${suffix}`;
const admin: Actor = { id: `admin-${suffix}`, role: "admin", shopId: null };
const owner: Actor = { id: `owner-${suffix}`, role: "owner", shopId: null };
const worker: Actor = { id: `worker-${suffix}`, role: "worker", shopId };
const productData = (name: string, serialized = false) => ({
  shopId,
  name,
  brand: "Test",
  category: "Accessories",
  condition: "New",
  serialized,
  sellingPrice: 250050,
  lowStock: 2,
  published: true,
  image: "placeholder.svg",
  summary: "Integration fixture",
  color: "Black",
  warranty: "No warranty",
  specs: [["Type", "Test"]],
});
const saleData = (barcode: string, quantity = 1, paid = true) => ({
  shopId,
  operationId: randomUUID(),
  paid,
  method: "CASH",
  lines: [{ barcode, quantity }],
});
const receive = (
  productId: string,
  quantity: number,
  unitCost = 100000,
  units: unknown[] = [],
) =>
  receiveStock(admin, {
    productId,
    quantity,
    unitCost,
    supplier: "Supplier",
    reference: "BILL-1",
    operationId: randomUUID(),
    units,
  });
const setup = Promise.all([
  db.shop.create({
    data: { id: shopId, name: "Test shop", address: "Test address" },
  }),
  db.shop.create({
    data: { id: other, name: "Other test shop", address: "Other address" },
  }),
]);
after(async () => {
  await db.$disconnect();
});
test("role and shop checks reject worker inventory/cost management", async () => {
  await setup;
  await assert.rejects(
    saveProduct(worker, productData("Denied")),
    /Owner or admin/,
  );
  await assert.rejects(inventory(worker, other), /outside/);
  await assert.rejects(finances(worker, shopId), /Owner or admin/);
  await assert.rejects(
    createStaff(owner, {
      name: "Escalate",
      email: `a-${suffix}@example.test`,
      password: "long-password-test",
      role: "admin",
      shopId: null,
    }),
    /Only admin/,
  );
});
test("real stock receipts update availability; workers and public responses exclude costs", async () => {
  await setup;
  const p = await saveProduct(admin, productData("Quantity accessory"));
  await receive(p.id, 4, 90000);
  const row = (await inventory(worker, shopId)).find((r) => r.id === p.id)!;
  assert.equal(row.available, 4);
  assert.equal("lots" in row, false);
  assert.equal("stockValue" in row, false);
  const publicRow = (await catalogue()).find((r) => r.id === p.id)!;
  assert.equal(publicRow.price, 2500.5);
  assert.equal("sellingPrice" in publicRow, false);
  assert.equal("unitCost" in publicRow, false);
  assert.equal("units" in publicRow, false);
  assert.equal(
    (await inventory(owner, shopId)).find((r) => r.id === p.id)?.stockValue,
    360000,
  );
});
test("receiving is idempotent and different details cannot reuse an operation", async () => {
  await setup;
  const p = await saveProduct(admin, productData("Receiving retry"));
  const data = {
    productId: p.id,
    quantity: 2,
    unitCost: 100,
    operationId: randomUUID(),
    supplier: "",
    reference: "",
    units: [],
  };
  const first = await receiveStock(admin, data);
  assert.equal((await receiveStock(admin, data)).id, first.id);
  await assert.rejects(
    receiveStock(admin, { ...data, quantity: 3 }),
    /different/,
  );
  assert.equal(
    (await inventory(admin, shopId)).find((r) => r.id === p.id)?.available,
    2,
  );
});
test("paid bill allocates FIFO costs once, snapshots details and rejects mismatched retries", async () => {
  await setup;
  const p = await saveProduct(admin, productData("FIFO item"));
  await receive(p.id, 1, 10000);
  await receive(p.id, 2, 20000);
  const input = saleData(p.barcode, 2);
  const first = await createSale(worker, input);
  assert.equal(first.status, "PAID");
  assert.equal(first.total, 500100);
  assert.equal("cost" in first, false);
  assert.equal((await createSale(worker, input)).id, first.id);
  assert.equal((await getSale(admin, first.id)).cost, 30000);
  assert.equal(
    (await inventory(admin, shopId)).find((r) => r.id === p.id)?.available,
    1,
  );
  await assert.rejects(
    createSale(worker, { ...input, customer: "Changed" }),
    /different/,
  );
  await saveShop(admin, {
    id: shopId,
    name: "Renamed",
    address: "Changed address",
    phone: "",
  });
  assert.equal(
    ((await getSale(worker, first.id)).shopSnapshot as { address: string })
      .address,
    "Test address",
  );
});
test("unpaid bill does not deduct stock, then payment deducts once and remains scoped", async () => {
  await setup;
  const p = await saveProduct(admin, productData("Unpaid item"));
  await receive(p.id, 2);
  const sale = await createSale(worker, saleData(p.barcode, 1, false));
  assert.equal(sale.status, "UNPAID");
  assert.equal(
    (await inventory(worker, shopId)).find((r) => r.id === p.id)?.available,
    2,
  );
  await assert.rejects(
    paySale(worker, sale.id, { method: "TRANSFER", reference: "" }),
    /reference/,
  );
  await paySale(worker, sale.id, { method: "CASH" });
  await paySale(worker, sale.id, { method: "CASH" });
  assert.equal(
    (await inventory(worker, shopId)).find((r) => r.id === p.id)?.available,
    1,
  );
  await assert.rejects(
    getSale({ ...worker, shopId: other }, sale.id),
    /outside/,
  );
});
test("concurrent attempts to sell the last quantity cannot oversell or create partial bills", async () => {
  await setup;
  const p = await saveProduct(admin, productData("Last quantity"));
  await receive(p.id, 1);
  const result = await Promise.allSettled([
    createSale(worker, saleData(p.barcode)),
    createSale(worker, saleData(p.barcode)),
  ]);
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    (await inventory(worker, shopId)).find((r) => r.id === p.id)?.available,
    0,
  );
  assert.equal(await db.saleLine.count({ where: { productId: p.id } }), 1);
});
test("serialized labels identify exact unit and duplicate identifiers are rejected", async () => {
  await setup;
  const p = await saveProduct(admin, productData("Serial device", true));
  const serial = `SERIAL-${suffix}`;
  const r = await receive(p.id, 1, 100000, [
    { serial, imei: imei1, imei2: imei2 },
  ]);
  const unit = r.units[0];
  assert.match(barcodeSvg(unit.barcode), /<svg/);
  const sale = await createSale(worker, saleData(unit.barcode));
  assert.deepEqual(sale.lines[0].identifiers, [
    { serial, imei: imei1, imei2: imei2 },
  ]);
  await assert.rejects(createSale(worker, saleData(unit.barcode)), /sold/);
  await assert.rejects(
    receive(p.id, 1, 100, [{ serial: "Different", imei: imei2 }]),
    /IMEI already/,
  );
});
test("multi-line insufficient stock rolls back all allocations and sale writes", async () => {
  await setup;
  const a = await saveProduct(admin, productData("Rollback a")),
    b = await saveProduct(admin, productData("Rollback b"));
  await receive(a.id, 1);
  const input = {
    ...saleData(a.barcode),
    lines: [
      { barcode: a.barcode, quantity: 1 },
      { barcode: b.barcode, quantity: 1 },
    ],
  };
  await assert.rejects(createSale(worker, input), /insufficient/);
  assert.equal(
    (await inventory(worker, shopId)).find((r) => r.id === a.id)?.available,
    1,
  );
  assert.equal(
    await db.sale.count({ where: { operationId: input.operationId } }),
    0,
  );
});
test("salary and expense records are privileged, idempotent and included in recorded profit", async () => {
  await setup;
  const employee = await addEmployee(owner, {
    shopId,
    name: "Test employee",
    monthlySalary: 1000000,
  });
  await assert.rejects(paySalary(worker, {}), /Owner or admin/);
  const payment = {
    employeeId: employee.id,
    period: "2026-12",
    amount: 1000000,
    method: "CASH",
    operationId: randomUUID(),
  };
  const first = await paySalary(owner, payment);
  assert.equal((await paySalary(owner, payment)).id, first.id);
  await assert.rejects(
    paySalary(owner, { ...payment, operationId: randomUUID() }),
  );
  const expense = {
    shopId,
    title: "Electricity",
    amount: 50000,
    method: "CASH",
    operationId: randomUUID(),
  };
  await addExpense(owner, expense);
  await addExpense(owner, expense);
  const f = await finances(owner, shopId);
  assert.equal(f.salaryTotal, 1000000);
  assert.equal(f.expenseTotal, 50000);
  assert.equal(f.netProfit, f.revenue - f.cost - 1050000);
});
test("customer prices are authoritative; receipt cannot accept an unpaid order", async () => {
  await setup;
  const p = await saveProduct(admin, productData("Online device"));
  await receive(p.id, 1);
  const input = {
    operationId: randomUUID(),
    kind: "order",
    name: "Test customer",
    phone: "0771234567",
    delivery: "Shop pickup",
    lines: [{ id: p.id, quantity: 1, price: 1 }],
  };
  const req = await submitRequest(input);
  assert.equal((await submitRequest(input)).id, req.id);
  const stored = await db.customerRequest.findUniqueOrThrow({
    where: { id: req.id },
  });
  assert.equal((stored.lines as { unitPrice: number }[])[0].unitPrice, 250050);
  await assert.rejects(
    updateRequest(worker, req.id, { status: "ACCEPTED" }),
    /fully paid/,
  );
  const sale = await createSale(worker, saleData(p.barcode));
  await updateRequest(worker, req.id, { status: "ACCEPTED", saleId: sale.id });
  assert.equal(
    (await db.customerRequest.findUniqueOrThrow({ where: { id: req.id } }))
      .status,
    "ACCEPTED",
  );
});
test("private evidence is signature/size validated and cross-shop downloads are denied", async () => {
  await setup;
  assert.throws(
    () => validateEvidence(Buffer.from("not a pdf"), "application/pdf"),
    /content/,
  );
  assert.throws(
    () => validateEvidence(Buffer.alloc(5 * 1024 * 1024 + 1), "image/png"),
    /5 MB/,
  );
  const p = await saveProduct(admin, productData("Evidence item"));
  const receipt = Buffer.from("%PDF-1.7\nsynthetic fixture");
  const req = await submitRequest(
    {
      operationId: randomUUID(),
      kind: "quotation",
      name: "Test",
      phone: "0771234567",
      message: "Please quote",
      lines: [{ id: p.id, quantity: 1 }],
    },
    { bytes: receipt, type: "application/pdf", name: "receipt.pdf" },
  );
  assert.equal((await requestEvidence(worker, req.id)).name, "receipt.pdf");
  await assert.rejects(
    requestEvidence({ ...worker, shopId: other }, req.id),
    /outside/,
  );
});
test("money conversion avoids decimal floating point arithmetic", () => {
  assert.equal(minorUnits("2500.50"), 250050);
  assert.equal(minorUnits("0.01"), 1);
  assert.throws(() => minorUnits("-1"));
  assert.throws(() => minorUnits("1.001"));
});

test("report boundaries follow Colombo midnight and Monday weeks", () => {
  const now = new Date("2026-12-08T20:00:00Z");
  assert.equal(
    reportStart("day", now)?.toISOString(),
    "2026-12-08T18:30:00.000Z",
  );
  assert.equal(
    reportStart("week", now)?.toISOString(),
    "2026-12-06T18:30:00.000Z",
  );
  assert.equal(
    reportStart("month", now)?.toISOString(),
    "2026-11-30T18:30:00.000Z",
  );
  assert.equal(
    reportStart("year", now)?.toISOString(),
    "2025-12-31T18:30:00.000Z",
  );
  assert.equal(reportStart("all", now), undefined);
});
