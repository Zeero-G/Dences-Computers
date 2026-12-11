import test from "node:test";
import assert from "node:assert/strict";
import { scannedItem } from "../src/lib/scanner.ts";
import type { Item } from "../src/lib/staff-api.ts";
const phone = {
  id: "phone",
  barcode: "PRODUCT-1",
  serialized: true,
  units: [
    {
      id: "a",
      barcode: "DEVICE-1",
      serial: "SERIAL-A",
      imei: "123456789012345",
      imei2: "123456789012346",
      sellingPrice: 180000,
    },
    {
      id: "b",
      barcode: "DEVICE-2",
      serial: "SERIAL-B",
      imei: "123456789012347",
      imei2: null,
      sellingPrice: 200000,
    },
  ],
} as Item;
test("keyboard scanner CR/LF, QR, IMEI and serial identify the exact priced device", () => {
  for (const code of [
    "DEVICE-1\r\n",
    "SERIAL-A",
    "123456789012345",
    "123456789012346",
  ])
    assert.equal(scannedItem([phone], code)?.unit?.sellingPrice, 180000);
  assert.equal(
    scannedItem([phone], "123456789012347")?.unit?.sellingPrice,
    200000,
  );
  assert.equal(scannedItem([phone], "PRODUCT-1")?.unit, undefined);
  assert.equal(scannedItem([phone], "unknown"), null);
  assert.equal(scannedItem([phone], "\r\n"), null);
});
test("ambiguous identifiers cannot silently select another device", () => {
  const duplicate = {
    ...phone,
    id: "other",
    barcode: "OTHER",
    units: [{ ...phone.units[0], barcode: "DEVICE-3" }],
  };
  assert.throws(
    () => scannedItem([phone, duplicate], "SERIAL-A"),
    /multiple items/,
  );
  assert.equal(
    scannedItem([phone, duplicate], "DEVICE-1")?.product.id,
    "phone",
  );
});
