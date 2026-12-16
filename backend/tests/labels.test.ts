import { labelsDocx } from "../src/modules/label-docx.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { PDFDocument, PDFName, PDFDict } from "pdf-lib";
import { labelsPdf, qrSvg, type DeviceLabel } from "../src/modules/labels.ts";
test("40 × 46 mm roll PDF prints one unique sticker per page without acquisition costs", async () => {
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
  const word = await labelsDocx([
    labels[0],
    { ...labels[1], compact: true, name: "USB-C cable" },
    {
      ...labels[2],
      imei2: "123456789012999",
      name: "Samsung Galaxy S24 Ultra",
    },
  ]);
  assert.equal(word.readUInt32LE(0), 0x04034b50);
  if (process.env.WORD_PREVIEW_PATH)
    await writeFile(process.env.WORD_PREVIEW_PATH, word);
  await assert.rejects(labelsDocx([]), /1 and 500/);
  const bytes = await labelsPdf(labels);
  const compact = await labelsPdf(
    Array.from({ length: 41 }, (_, i) => ({
      ...labels[0],
      barcode: `A${String(i).padStart(12, "0")}`,
      compact: true,
      name: "USB-C cable",
    })),
  );
  assert.equal((await PDFDocument.load(compact)).getPageCount(), 41);
  if (process.env.ACCESSORY_PREVIEW_PATH)
    await writeFile(process.env.ACCESSORY_PREVIEW_PATH, compact);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 16);
  const mixed = await PDFDocument.load(
    await labelsPdf([
      labels[0],
      { ...labels[1], compact: true, name: "USB-C cable" },
      {
        ...labels[2],
        imei2: "123456789012999",
        name: "Samsung Galaxy S24 Ultra",
      },
    ]),
  );
  assert.equal(mixed.getPageCount(), 3);
  for (const [docIndex, doc] of [
    pdf,
    await PDFDocument.load(compact),
    mixed,
  ].entries()) {
    for (const [pageIndex, page] of doc.getPages().entries()) {
      const accessory = docIndex === 1 || (docIndex === 2 && pageIndex === 1);
      assert.equal(
        page.node
          .Resources()
          ?.lookupMaybe(PDFName.of("XObject"), PDFDict)
          ?.keys().length ?? 0,
        0,
        "QR must use vector paths rather than a raster image",
      );
      assert.ok(
        Math.abs(page.getWidth() - ((accessory ? 30 : 40) * 72) / 25.4) < 0.001,
      );
      assert.ok(
        Math.abs(page.getHeight() - ((accessory ? 20 : 46) * 72) / 25.4) <
          0.001,
      );
    }
  }
  if (process.env.ROLL_PREVIEW_PATH)
    await writeFile(process.env.ROLL_PREVIEW_PATH, await mixed.save());
  assert.match(qrSvg(labels[0].barcode), /<svg/);
  assert.throws(() => qrSvg("<script>"), /Invalid stock ID/);
  await assert.rejects(labelsPdf([]), /1 and 500/);
  if (process.env.LABEL_PREVIEW_PATH)
    await writeFile(process.env.LABEL_PREVIEW_PATH, bytes);
});
