import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { database } from "../src/lib/db.ts";
import {
  reportStart,
  createSale,
  soldItems,
  atomic,
  saveProduct,
  setProductDeleted,
  receiveStock,
  updateDevice,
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
import {
  barcodeSvg,
  qrSvg,
  label,
  labelBatch,
  labelsPdf,
  markLabelsPrinted,
} from "../src/modules/labels.ts";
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
  customer: "Test customer",
  customerAddress: "Test customer address",
  phone: "0771234567",
  method: "CASH",
  lines: [{ barcode, quantity, warranty: "3 months" }],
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
    phone: "070 700 3300",
  });
  assert.equal(
    ((await getSale(worker, first.id)).shopSnapshot as { address: string })
      .address,
    "Test address",
  );
  const legacyBill = await getSale(worker, first.id);
  assert.equal(legacyBill.billPhone, "070 700 3300");
  assert.equal((legacyBill.shopSnapshot as { phone: string }).phone, "");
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
    {
      serial,
      imei: imei1,
      imei2: imei2,
      color: "Black",
      grade: "",
      batteryHealth: null,
      receivedAt: unit.receivedAt.toISOString(),
      importCountry: "",
      storage: "",
    },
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
      { barcode: a.barcode, quantity: 1, warranty: "3 months" },
      { barcode: b.barcode, quantity: 1, warranty: "3 months" },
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
  const staffEmployee = await createStaff(owner, {
    name: "Test employee",
    email: `payroll-${suffix}@example.test`,
    password: "test-password-123456",
    role: "worker",
    shopId,
  });
  const employee = await addEmployee(owner, {
    shopId,
    userId: staffEmployee.id,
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

test("worker agreed prices persist per bill without changing catalogue price or leaking cost", async () => {
  await setup;
  const p = await saveProduct(admin, productData("Negotiated phone"));
  await receive(p.id, 3, 10000);
  const input = {
    ...saleData(p.barcode, 2),
    lines: [
      {
        barcode: p.barcode,
        quantity: 2,
        unitPrice: 200050,
        warranty: "3 months",
      },
    ],
  };
  const sale = await createSale(worker, input);
  assert.equal(sale.total, 400100);
  assert.equal(sale.lines[0].unitPrice, 200050);
  assert.equal(sale.lines[0].catalogPrice, 250050);
  assert.equal("cost" in sale, false);
  assert.equal(
    (await db.product.findUniqueOrThrow({ where: { id: p.id } })).sellingPrice,
    250050,
  );
  assert.equal((await getSale(owner, sale.id)).cost, 20000);
  assert.equal((await createSale(worker, input)).id, sale.id);
});

test("colour and storage options preserve separate prices, barcodes and stock under one model", async () => {
  await setup;
  const groupName = `iPhone 14 ${suffix}`;
  const blue = await saveProduct(admin, {
    ...productData("iPhone 14"),
    groupName,
    color: "Blue",
    storage: "128 GB",
  });
  const black = await saveProduct(admin, {
    ...productData("iPhone 14"),
    groupName,
    color: "Black",
    storage: "256 GB",
    sellingPrice: 300000,
  });
  assert.notEqual(blue.barcode, black.barcode);
  await receive(blue.id, 2, 10000);
  await receive(black.id, 3, 20000);
  const publicVariants = (await catalogue()).filter(
    (p) => p.groupName === groupName,
  );
  assert.equal(publicVariants.length, 2);
  assert.equal(
    publicVariants.find((p) => p.id === black.id)?.storage,
    "256 GB",
  );
  const sale = await createSale(worker, saleData(blue.barcode));
  assert.match(sale.lines[0].name, /Blue.*128 GB/);
  const rows = await inventory(worker, shopId);
  assert.equal(rows.find((p) => p.id === blue.id)?.available, 1);
  assert.equal(rows.find((p) => p.id === black.id)?.available, 3);
  assert.equal("stockValue" in rows.find((p) => p.id === blue.id)!, false);
  await assert.rejects(
    saveProduct(admin, {
      ...productData("Duplicate option"),
      groupName,
      color: "blue",
      storage: "128 gb",
    }),
  );
  await assert.rejects(
    saveProduct(admin, {
      ...productData("Wrong brand"),
      groupName,
      color: "White",
      storage: "128 GB",
      brand: "Other",
    }),
    /share brand/,
  );
});

test("device metadata, unique QR labels, retry equality and private catalogue boundary", async () => {
  await setup;
  const product = await saveProduct(admin, {
    ...productData(`Device-${suffix}`, true),
    category: "Phones",
    groupName: `Phone-${suffix}`,
    storage: "256 GB",
    color: "Blue",
    warranty: "3 months",
  });
  const payload = {
    productId: product.id,
    quantity: 2,
    unitCost: 500,
    supplier: "",
    reference: "",
    operationId: randomUUID(),
    units: [
      {
        serial: `QR-A-${suffix}`,
        imei: String(BigInt(imei1) + 10n),
        osVersion: "iOS 26.5",
        batteryHealth: 88,
        warranty: "6 months",
      },
      {
        serial: `QR-B-${suffix}`,
        imei: String(BigInt(imei1) + 11n),
        osVersion: "iOS 27",
        batteryHealth: null,
      },
    ],
  };
  const lot = await receiveStock(admin, payload);
  assert.equal(lot.units.length, 2);
  assert.notEqual(lot.units[0].barcode, lot.units[1].barcode);
  const first = lot.units.find((u) => u.serial === `QR-A-${suffix}`)!;
  const sticker = await label(owner, first.barcode);
  assert.equal(sticker.osVersion, "iOS 26.5");
  assert.equal(sticker.batteryHealth, 88);
  assert.equal(sticker.warranty, "6 months");
  assert.equal("unitCost" in sticker, false);
  assert.match(qrSvg(first.barcode), /<svg/);
  await assert.rejects(label(worker, first.barcode), /Owner or admin/);
  const batch = await labelBatch(owner, { shopId, lotId: lot.id });
  assert.equal(batch.total, 2);
  assert.equal(
    (await labelBatch(owner, { barcode: product.barcode })).total,
    2,
  );
  const pdf = await labelsPdf(batch.labels);
  assert.equal(Buffer.from(pdf).subarray(0, 5).toString(), "%PDF-");
  const publicPhone = (await catalogue()).find((p) => p.id === product.id)!;
  assert.deepEqual(publicPhone.specs, []);
  for (const privateField of [
    "units",
    "imei",
    "serial",
    "osVersion",
    "batteryHealth",
    "unitCost",
  ])
    assert.equal(privateField in publicPhone, false);
  await assert.rejects(
    receiveStock(admin, {
      ...payload,
      units: [{ ...payload.units[0], batteryHealth: 87 }, payload.units[1]],
    }),
    /different details/,
  );
  await assert.rejects(
    receiveStock(admin, {
      ...payload,
      operationId: randomUUID(),
      units: [{ serial: `INVALID-${suffix}`, batteryHealth: 101 }],
    }),
  );
  await assert.rejects(
    updateDevice(worker, first.id, { osVersion: "iOS 27", batteryHealth: 90 }),
    /Owner or admin/,
  );
  await updateDevice(owner, first.id, {
    osVersion: "iOS 27.1",
    batteryHealth: 86,
    warranty: "1 month",
  });
  assert.equal(
    (await receiveStock(admin, payload)).id,
    lot.id,
    "unchanged receive retry survives later device edits",
  );
  const sale = await createSale(worker, saleData(first.barcode));
  assert.equal(
    sale.lines[0].warranty,
    "3 months",
    "sale warranty wins over old inventory metadata",
  );
  assert.equal((await labelBatch(owner, { shopId, lotId: lot.id })).total, 1);
  await assert.rejects(
    updateDevice(owner, first.id, { batteryHealth: 90 }),
    /Sold device/,
  );
  assert.equal(
    (await inventory(owner, shopId)).find((p) => p.id === product.id)
      ?.available,
    1,
  );
});

test("inventory deletion is privileged, recoverable and preserves stock and bill history", async () => {
  await setup;
  const p = await saveProduct(owner, productData(`Delete-${suffix}`));
  await receive(p.id, 3);
  const paid = await createSale(worker, saleData(p.barcode));
  const unpaid = await createSale(worker, saleData(p.barcode, 1, false));
  await assert.rejects(setProductDeleted(worker, p.id, true), /Owner or admin/);
  await setProductDeleted(owner, p.id, true);
  await setProductDeleted(owner, p.id, true);
  assert.equal(
    (await inventory(worker, shopId)).some((i) => i.id === p.id),
    false,
  );
  assert.equal(
    (await catalogue()).some((i) => i.id === p.id),
    false,
  );
  await assert.rejects(inventory(worker, shopId, true), /Owner or admin/);
  const removed = (await inventory(owner, shopId, true)).find(
    (i) => i.id === p.id,
  )!;
  assert.equal(removed.available, 2);
  assert.equal(removed.stockValue, 200000);
  assert.equal((await getSale(worker, paid.id)).status, "PAID");
  await assert.rejects(
    createSale(worker, saleData(p.barcode)),
    /not in this shop/,
  );
  await assert.rejects(
    paySale(worker, unpaid.id, { method: "CASH" }),
    /deleted item/,
  );
  await assert.rejects(receive(p.id, 1), /Restore/);
  await assert.rejects(
    saveProduct(owner, productData(p.name), p.id),
    /Restore/,
  );
  await setProductDeleted(owner, p.id, false);
  const restored = (await inventory(owner, shopId)).find((i) => i.id === p.id)!;
  assert.equal(restored.available, 2);
  assert.equal(restored.published, false);
  assert.equal(
    (await catalogue()).some((i) => i.id === p.id),
    false,
  );
  await paySale(worker, unpaid.id, { method: "CASH" });
  assert.equal(
    (await inventory(owner, shopId)).find((i) => i.id === p.id)?.available,
    1,
  );
  const logs = await db.auditEvent.findMany({
    where: {
      entityId: p.id,
      action: { in: ["PRODUCT_DELETED", "PRODUCT_RESTORED"] },
    },
  });
  assert.equal(logs.length, 2);
});

test("employee accounts own payroll, IMEI-only phones and sale-selected warranties", async () => {
  await setup;
  const account = await createStaff(owner, {
    name: "Unified employee",
    email: `employee-${suffix}@example.test`,
    password: "test-password-123456",
    role: "worker",
    shopId,
  });
  const profile = await db.employee.findUniqueOrThrow({
    where: { userId: account.id },
  });
  assert.equal(profile.monthlySalary, 0);
  const configured = await addEmployee(owner, {
    shopId,
    userId: account.id,
    monthlySalary: 1200000,
  });
  assert.equal(configured.id, profile.id);
  await assert.rejects(
    addEmployee(owner, { shopId, name: "Separate person", monthlySalary: 100 }),
  );
  const legacy = await db.employee.create({
    data: { name: "Earlier payroll name", shopId, monthlySalary: 500000 },
  });
  const legacyPayment = await paySalary(owner, {
    employeeId: legacy.id,
    period: "2026-10",
    amount: 500000,
    method: "CASH",
    operationId: randomUUID(),
  });
  const accountForLink = await createStaff(owner, {
    name: "Linked employee",
    email: `link-${suffix}@example.test`,
    password: "test-password-123456",
    role: "worker",
    shopId,
  });
  const linked = await addEmployee(owner, {
    shopId,
    userId: accountForLink.id,
    legacyEmployeeId: legacy.id,
    monthlySalary: 600000,
  });
  assert.equal(linked.id, legacy.id);
  assert.equal(
    (
      await db.salaryPayment.findUniqueOrThrow({
        where: { id: legacyPayment.id },
      })
    ).employeeId,
    legacy.id,
  );
  const p = await saveProduct(owner, {
    ...productData(`iPhone 15-${suffix}`, true),
    brand: "Apple",
    category: "Phones",
    warranty: "Old inventory terms",
  });
  const received = await receive(p.id, 1, 100, [
    {
      imei: String(BigInt(imei2) + 100n),
      osVersion: "27",
      batteryHealth: 90,
    },
  ]);
  assert.equal(received.units[0].serial, received.units[0].imei);
  assert.equal(received.units[0].osVersion, "iOS 27");
  const versionUpdate = await updateDevice(owner, received.units[0].id, {
    osVersion: "iOS 27.1",
    batteryHealth: 90,
  });
  assert.equal(versionUpdate.osVersion, "iOS 27.1");
  assert.equal(
    (await label(owner, received.units[0].barcode)).osVersion,
    "iOS 27.1",
  );
  await assert.rejects(
    receive(p.id, 1, 100, [{ serial: `NO-IMEI-${suffix}` }]),
    /IMEI/,
  );
  const sale = await createSale(worker, {
    ...saleData(received.units[0].barcode),
    method: "CARD",
    lines: [
      {
        barcode: received.units[0].barcode,
        quantity: 1,
        warranty: "12 months manufacturer warranty",
      },
    ],
  });
  assert.equal(sale.lines[0].warranty, "12 months manufacturer warranty");
  assert.equal(sale.paymentReference, "");
  assert.ok(
    sale.termsSnapshot.includes("No refund and/or exchange is allowed."),
  );
  const accessory = await saveProduct(owner, productData(`Cash-${suffix}`));
  await receive(accessory.id, 3);
  await assert.rejects(
    createSale(worker, { ...saleData(accessory.barcode), method: "TRANSFER" }),
    /bank transfer/,
  );
  const cash = await createSale(worker, {
    ...saleData(accessory.barcode),
    reference: "unwanted cash trace",
  });
  assert.equal(cash.paymentReference, "");
  await assert.rejects(
    createSale(worker, {
      ...saleData(accessory.barcode),
      lines: [{ barcode: accessory.barcode, quantity: 1 }],
    }),
  );
});
test("printed stickers are skipped until explicit reprint is requested", async () => {
  await setup;
  const p = await saveProduct(owner, productData(`Print-${suffix}`, true));
  const received = await receive(p.id, 2, 100, [
    { serial: `PRINT-A-${suffix}` },
    { serial: `PRINT-B-${suffix}` },
  ]);
  const codes = received.units.map((u) => u.barcode);
  assert.equal(
    (await labelBatch(owner, { shopId, lotId: received.id })).total,
    2,
  );
  await assert.rejects(
    markLabelsPrinted(worker, { barcodes: codes }),
    /Owner or admin/,
  );
  assert.equal((await markLabelsPrinted(owner, { barcodes: codes })).marked, 2);
  assert.equal(
    (await labelBatch(owner, { shopId, lotId: received.id })).total,
    0,
  );
  assert.equal(
    (
      await labelBatch(owner, {
        shopId,
        lotId: received.id,
        includePrinted: true,
      })
    ).total,
    2,
  );
  await assert.rejects(
    markLabelsPrinted(owner, { barcodes: codes }),
    /already marked/,
  );
  await markLabelsPrinted(owner, { barcodes: codes, reprint: true });
  const accessory = await saveProduct(
    owner,
    productData(`Small-label-${suffix}`),
  );
  const labels = await labelBatch(owner, { barcode: accessory.barcode });
  assert.equal(labels.labels[0].compact, true);
  await markLabelsPrinted(owner, { barcodes: [accessory.barcode] });
  assert.equal(
    (await labelBatch(owner, { barcode: accessory.barcode })).labels.length,
    0,
  );
  assert.equal(
    (
      await labelBatch(owner, {
        barcode: accessory.barcode,
        includePrinted: true,
      })
    ).labels.length,
    1,
  );
});

test("atomic retries PostgreSQL adapter serialization failures at commit", async () => {
  let attempts = 0;
  const fake = {
    $transaction: async () => {
      if (++attempts === 1)
        throw Object.assign(new Error("conflict"), {
          cause: { originalCode: "40001" },
        });
      return "ok";
    },
  };
  assert.equal(
    await atomic(
      async () => "ok",
      fake as unknown as Parameters<typeof atomic>[1],
    ),
    "ok",
  );
  assert.equal(attempts, 2);
});

test("receive device-specific selling prices without a product price and preserve them through billing", async () => {
  await setup;
  const { sellingPrice: omitted, ...definition } = productData(
    `Priced phones-${suffix}`,
    true,
  );
  void omitted;
  const product = await saveProduct(admin, {
    ...definition,
    category: "Phones",
  });
  assert.equal(product.sellingPrice, 0);
  const payload = {
    productId: product.id,
    quantity: 2,
    unitCost: 100000,
    operationId: randomUUID(),
    units: [
      {
        imei: String(BigInt(imei1) + 200n),
        batteryHealth: 82,
        sellingPrice: 180000,
      },
      {
        imei: String(BigInt(imei1) + 201n),
        batteryHealth: 98,
        sellingPrice: 240000,
      },
    ],
  };
  await assert.rejects(
    receiveStock(admin, {
      ...payload,
      units: payload.units.map(({ sellingPrice, ...u }) => {
        void sellingPrice;
        return u;
      }),
    }),
    /selling price/,
  );
  const lot = await receiveStock(admin, payload);
  assert.equal((await receiveStock(admin, payload)).id, lot.id);
  await assert.rejects(
    receiveStock(admin, {
      ...payload,
      units: [{ ...payload.units[0], sellingPrice: 190000 }, payload.units[1]],
    }),
    /different details/,
  );
  const listed = (await inventory(worker, shopId)).find(
    (p) => p.id === product.id,
  )!;
  assert.equal(listed.sellingPrice, 180000);
  assert.equal(listed.sellingPriceMax, 240000);
  assert.equal("stockValue" in listed, false);
  assert.equal("unitCost" in listed.units[0], false);
  assert.equal(
    (await catalogue()).find((p) => p.id === product.id)?.price,
    1800,
  );
  const expensive = lot.units.find((u) => u.sellingPrice === 240000)!;
  assert.equal((await label(admin, expensive.barcode)).price, 240000);
  await assert.rejects(
    createSale(worker, saleData(product.barcode)),
    /individual device/,
  );
  const sale = await createSale(worker, saleData(expensive.barcode));
  assert.equal(sale.lines[0].unitPrice, 240000);
  assert.equal(sale.lines[0].catalogPrice, 240000);
  assert.equal(sale.total, 240000);
  await saveProduct(
    admin,
    { ...definition, category: "Phones", summary: "Edited description" },
    product.id,
  );
  const cheap = lot.units.find((u) => u.sellingPrice === 180000)!;
  await updateDevice(admin, cheap.id, {
    sellingPrice: 185000,
    batteryHealth: 83,
  });
  assert.equal((await label(admin, cheap.barcode)).price, 185000);
  assert.equal((await receiveStock(admin, payload)).id, lot.id);
  assert.equal((await getSale(worker, sale.id)).lines[0].unitPrice, 240000);
});

test("quantity products get their selling price when stock is received", async () => {
  await setup;
  const { sellingPrice: omitted, ...definition } = productData(
    `Price on receipt-${suffix}`,
  );
  void omitted;
  const p = await saveProduct(admin, definition);
  await assert.rejects(receive(p.id, 1), /selling price/);
  await receiveStock(admin, {
    productId: p.id,
    quantity: 2,
    unitCost: 10000,
    sellingPrice: 20000,
    operationId: randomUUID(),
  });
  const { sellingPrice: unused, ...edit } = definition as typeof definition & {
    sellingPrice?: number;
  };
  void unused;
  await saveProduct(admin, { ...edit, summary: "Updated" }, p.id);
  assert.equal(
    (await createSale(worker, saleData(p.barcode))).lines[0].unitPrice,
    20000,
  );
});

test("device costs, grades and dates survive sale with customer and staff snapshots", async () => {
  await setup;
  const person = await db.user.create({
    data: {
      id: `billing-${suffix}`,
      name: "Billing worker",
      email: `billing-${suffix}@example.test`,
      role: "worker",
      shopId,
    },
  });
  const actor = { id: person.id, role: "worker", shopId };
  const p = await saveProduct(admin, {
    ...productData("Costed devices", true),
  });
  const lot = await receiveStock(admin, {
    productId: p.id,
    quantity: 2,
    unitCost: 0,
    operationId: randomUUID(),
    units: [
      {
        serial: `cost-a-${suffix}`,
        color: "Red",
        storage: "128 GB",
        unitCost: 10000,
        sellingPrice: 30000,
        grade: "A",
        batteryHealth: 90,
      },
      {
        serial: `cost-b-${suffix}`,
        imei: String(
          (BigInt("0x" + randomBytes(8).toString("hex")) % 900000000000000n) +
            100000000000000n,
        ),
        color: "Blue",
        storage: "256 GB",
        unitCost: 17000,
        importCountry: "Japan",
        sellingPrice: 40000,
        grade: "AB",
        batteryHealth: 85,
      },
    ],
  });
  assert.equal(
    (await inventory(admin, shopId)).find((x) => x.id === p.id)?.stockValue,
    27000,
  );
  assert.equal((await label(admin, lot.units[1].barcode)).condition, "AB");
  const sticker = await label(admin, lot.units[1].barcode);
  assert.equal(sticker.color, "BLUE");
  assert.equal(sticker.storage, "256 GB");
  assert.equal(lot.units[0].color, "Red");
  assert.equal(lot.units[0].storage, "128 GB");
  await updateDevice(admin, lot.units[0].id, {
    color: "Green",
    storage: "512 GB",
  });
  assert.equal((await label(admin, lot.units[0].barcode)).storage, "512 GB");
  const publicDeviceOptions = (await catalogue()).find(
    (item) => item.id === p.id,
  )!;
  assert.match(publicDeviceOptions.color, /Green/);
  assert.match(publicDeviceOptions.color, /Blue/);
  assert.equal("units" in publicDeviceOptions, false);

  const unpaid = await createSale(actor, {
    ...saleData(lot.units[1].barcode, 1, false),
    customerAddress: "Customer supplied address",
  });
  assert.equal(unpaid.workerName, "Billing worker");
  assert.equal(unpaid.customerAddress, "Customer supplied address");
  const sale = await paySale(actor, unpaid.id, { method: "CASH" });
  assert.equal(sale.soldByName, "Billing worker");
  assert.equal((await getSale(admin, sale.id)).cost, 17000);
  const rows = await inventory(actor, shopId);
  const device = rows
    .find((x) => x.id === p.id)!
    .units.find((x) => x.id === lot.units[1].id)!;
  assert.ok(device.soldAt);
  assert.equal(device.importCountry, "Japan");
  assert.equal(device.color, "Blue");
  assert.equal(device.storage, "256 GB");
  assert.match(sale.lines[0].name, /Blue.*256 GB/);
  const snapshot = (
    sale.lines[0].identifiers as { color: string; storage: string }[]
  )[0];
  assert.equal(snapshot.color, "Blue");
  assert.equal(snapshot.storage, "256 GB");
  await assert.rejects(
    updateDevice(admin, device.id, { color: "Other" }),
    /Sold device/,
  );
  const sold = await soldItems(actor, shopId);
  assert.ok(sold.items.some((line) => line.sale.id === sale.id));
  await assert.rejects(soldItems(actor, other), /outside/);
  for (const query of [
    lot.units[1].imei!.slice(-8),
    lot.units[1].serial.slice(-12),
    "blue",
    "256 GB",
    sale.number,
    "Test customer",
    lot.units[1].barcode,
  ]) {
    assert.ok(
      (await soldItems(actor, shopId, 0, query)).items.some(
        (line) => line.sale.id === sale.id,
      ),
      query,
    );
  }
  assert.equal(
    (await soldItems(actor, shopId, 0, "never-a-match-%_")).items.length,
    0,
  );
  assert.equal(
    (await soldItems(actor, shopId, 100, lot.units[1].barcode)).items.length,
    0,
  );
  await assert.rejects(
    soldItems(actor, other, 0, lot.units[1].serial),
    /outside/,
  );

  assert.equal(
    device.receivedAt.toISOString(),
    lot.units[1].receivedAt.toISOString(),
  );
  assert.equal("unitCost" in device, false);
  assert.equal(
    (sale.lines[0].identifiers as { batteryHealth: number }[])[0].batteryHealth,
    85,
  );
  const expense = await addExpense(admin, {
    shopId,
    title: "Repair",
    description: "Replaced shop light",
    amount: 100,
    method: "CASH",
    operationId: randomUUID(),
  });
  assert.equal(expense.description, "Replaced shop light");
});

test("billing requires customer name, address, phone and an explicit payment method", async () => {
  await setup;
  const data = saleData("REQUIRED-FIELDS");
  for (const field of [
    "customer",
    "customerAddress",
    "phone",
    "method",
  ] as const) {
    await assert.rejects(createSale(worker, { ...data, [field]: "" }));
    await assert.rejects(createSale(worker, { ...data, [field]: undefined }));
  }
});
