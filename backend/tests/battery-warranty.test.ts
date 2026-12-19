import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomInt } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PDFDocument } from "pdf-lib";
import { database } from "../src/lib/db.ts";
import {
  DEFAULT_MOBILE_TERMS,
  splitBillTerms,
} from "../src/lib/billing-copy.ts";
import {
  saveProduct,
  receiveStock,
  createSale,
  getSale,
  paySale,
  saveShop,
  updateDevice,
} from "../src/modules/business.ts";
import { correctBill } from "../src/modules/corrections.ts";
import { billPdf } from "../src/modules/bill-pdf.ts";

if (
  !process.env.DATABASE_URL ||
  !new URL(process.env.DATABASE_URL).pathname.endsWith("_test")
)
  throw new Error("Battery-warranty tests require a separate _test database");
const db = database();
after(async () => {
  await db.$disconnect();
});

test("phone battery warranties persist through payment, corrections, retries and exchange receipts", async () => {
  const suffix = randomUUID().slice(0, 8);
  const shopId = `battery-${suffix}`;
  const admin = { id: `battery-admin-${suffix}`, role: "admin", shopId: null };
  const oldTerms = "Original issued invoice terms";
  await db.shop.create({
    data: {
      id: shopId,
      name: "Battery test shop",
      address: "Test address",
      billTerms: oldTerms,
    },
  });
  const product = (category: "Phones" | "Accessories") => ({
    shopId,
    name: category === "Phones" ? "Test phone" : "Test cable",
    brand: "Test",
    category,
    condition: "Used",
    serialized: category === "Phones",
    sellingPrice: 150000,
    lowStock: 2,
    published: false,
    summary: "Integration fixture",
    color: "Blue",
    specs: [],
  });
  const phone = await saveProduct(admin, product("Phones"));
  const imei = () =>
    `123456${String(randomInt(1, 999999999)).padStart(9, "0")}`;
  const lot = await receiveStock(admin, {
    productId: phone.id,
    quantity: 3,
    unitCost: 100000,
    operationId: randomUUID(),
    units: Array.from({ length: 3 }, () => ({
      imei: imei(),
      color: "Blue",
      storage: "128 GB",
      grade: "AA",
      sellingPrice: 150000,
    })),
  });
  const base = {
    shopId,
    customer: "Test customer",
    customerAddress: "Test address",
    phone: "0771234567",
    method: "CASH",
    paid: false,
  };
  const payload = {
    ...base,
    operationId: randomUUID(),
    lines: [
      {
        barcode: lot.units[0].barcode,
        quantity: 1,
        warranty: "12 months",
        batteryWarranty: "3 months",
      },
    ],
  };
  const original = await createSale(admin, payload);
  assert.equal(original.lines[0].warranty, "12 months");
  assert.equal(original.lines[0].batteryWarranty, "3 months");
  assert.equal((await createSale(admin, payload)).id, original.id);
  await assert.rejects(
    createSale(admin, {
      ...payload,
      lines: [{ ...payload.lines[0], batteryWarranty: "6 months" }],
    }),
    /reused/,
  );
  await updateDevice(admin, lot.units[0].id, {
    warranty: "Changed inventory warranty",
  });
  await saveShop(admin, {
    id: shopId,
    name: "Battery test shop",
    address: "Test address",
    phone: "",
    billTerms: DEFAULT_MOBILE_TERMS,
  });
  const paid = await paySale(admin, original.id, { method: "CASH" });
  assert.equal(paid.lines[0].batteryWarranty, "3 months");
  assert.equal(paid.lines[0].warranty, "12 months");
  assert.equal(paid.termsSnapshot, oldTerms);
  const correction = {
    operationId: randomUUID(),
    version: paid.version,
    reason: "Correct customer spelling",
    customer: "Corrected customer",
    customerAddress: "Test address",
    phone: "0771234567",
    method: "CASH",
    lines: paid.lines.map((line) => ({
      originalId: line.id,
      barcode: line.barcode,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      warranty: line.warranty,
    })),
  };
  const preserved = await correctBill(admin, paid.id, correction);
  assert.equal(
    preserved.lines[0].batteryWarranty,
    "3 months",
    "older correction clients cannot erase battery coverage",
  );
  const change = {
    ...correction,
    version: preserved.version,
    operationId: randomUUID(),
    reason: "Correct agreed battery coverage",
    lines: correction.lines.map((line) => ({
      ...line,
      batteryWarranty: "6 months",
    })),
  };
  const corrected = await correctBill(admin, paid.id, change);
  assert.equal(corrected.lines[0].batteryWarranty, "6 months");
  assert.equal(
    (await correctBill(admin, paid.id, change)).version,
    corrected.version,
  );
  assert.equal(corrected.termsSnapshot, oldTerms);
  const revision = await db.saleRevision.findUniqueOrThrow({
    where: { operationId: change.operationId },
  });
  assert.equal(
    (revision.snapshot as { lines: { batteryWarranty: string }[] }).lines[0]
      .batteryWarranty,
    "3 months",
  );

  const exchanged = await createSale(admin, {
    ...base,
    paid: true,
    operationId: randomUUID(),
    lines: [
      {
        barcode: lot.units[1].barcode,
        quantity: 1,
        warranty: "12 months",
        batteryWarranty: "7 days",
      },
    ],
    exchange: {
      name: "Customer test phone",
      brand: "Test",
      imei: imei(),
      value: 50000,
      color: "Black",
      storage: "64 GB",
      grade: "AA",
      verified: true,
    },
  });
  assert.equal(exchanged.lines[0].batteryWarranty, "7 days");
  assert.equal(exchanged.termsSnapshot, DEFAULT_MOBILE_TERMS);
  const parsed = splitBillTerms(exchanged.termsSnapshot);
  assert.match(parsed.introduction, /^This invoice is generated/);
  assert.equal(parsed.clauses.length, 5);
  assert.match(parsed.clauses[0], /No refund and\/or exchange is allowed/);
  assert.match(parsed.clauses[4], /produc's warranty guide/);
  assert.deepEqual(splitBillTerms(oldTerms), {
    introduction: "",
    clauses: [oldTerms],
  });
  const previousCwd = process.cwd();
  try {
    process.chdir(fileURLToPath(new URL("../../frontend/", import.meta.url)));
    const pdf = await billPdf(admin, exchanged.id);
    assert.ok((await PDFDocument.load(pdf)).getPageCount() >= 2);
    if (process.env.BILL_PREVIEW_PATH)
      await writeFile(process.env.BILL_PREVIEW_PATH, pdf);
  } finally {
    process.chdir(previousCwd);
  }

  const legacy = await createSale(admin, {
    ...base,
    operationId: randomUUID(),
    lines: [
      { barcode: lot.units[2].barcode, quantity: 1, warranty: "No warranty" },
    ],
  });
  assert.equal(legacy.lines[0].batteryWarranty, "");
  const cable = await saveProduct(admin, product("Accessories"));
  await receiveStock(admin, {
    productId: cable.id,
    quantity: 1,
    unitCost: 100,
    sellingPrice: 200,
    operationId: randomUUID(),
  });
  await assert.rejects(
    createSale(admin, {
      ...base,
      operationId: randomUUID(),
      lines: [
        {
          barcode: cable.barcode,
          quantity: 1,
          warranty: "No warranty",
          batteryWarranty: "3 months",
        },
      ],
    }),
    /phones only/,
  );
  await assert.rejects(
    createSale(admin, {
      ...base,
      operationId: randomUUID(),
      lines: [
        {
          barcode: cable.barcode,
          quantity: 1,
          warranty: "No warranty",
          batteryWarranty: "x".repeat(501),
        },
      ],
    }),
  );
  assert.equal(
    (await getSale(admin, corrected.id)).lines[0].batteryWarranty,
    "6 months",
  );
});
