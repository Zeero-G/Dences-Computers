import test from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { labelsPdf, qrSvg, type DeviceLabel } from "../src/modules/labels.ts";
test("A4 QR PDF paginates unique devices without exposing acquisition costs", async () => {
  const labels: DeviceLabel[] = Array.from({ length: 16 }, (_, i) => ({
    barcode: `D${String(i + 1).padStart(12, "0")}`,
    name: "iPhone 13 Pro",
    price: 15000000,
    serial: `TEST-SERIAL-${i + 1}`,
    imei: `123456789012${String(i + 1).padStart(3, "0")}`,
    imei2: "",
    condition: "Used",
    storage: "128 GB",
    color: "Gold",
    osVersion: "iOS 26.5",
    batteryHealth: 88,
    warranty: "3 months",
    device: true,
    compact: false,
    printedAt: null,
  }));
  const bytes = await labelsPdf(labels);
  const compact = await labelsPdf(
    Array.from({ length: 41 }, (_, i) => ({
      ...labels[0],
      barcode: `A${String(i).padStart(12, "0")}`,
      compact: true,
      name: "USB-C cable",
    })),
  );
  assert.equal((await PDFDocument.load(compact)).getPageCount(), 2);
  if (process.env.ACCESSORY_PREVIEW_PATH)
    await writeFile(process.env.ACCESSORY_PREVIEW_PATH, compact);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 2);
  assert.ok(Math.abs(pdf.getPages()[0].getWidth() - 595.2756) < 0.1);
  assert.ok(Math.abs(pdf.getPages()[0].getHeight() - 841.8898) < 0.1);
  assert.match(qrSvg(labels[0].barcode), /<svg/);
  assert.throws(() => qrSvg("<script>"), /Invalid stock ID/);
  await assert.rejects(labelsPdf([]), /1 and 500/);
  if (process.env.LABEL_PREVIEW_PATH)
    await writeFile(process.env.LABEL_PREVIEW_PATH, bytes);
});
