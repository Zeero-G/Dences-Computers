import { labelsDocx } from "../src/modules/label-docx.ts";
import { labelGrade } from "../src/lib/label-grade.ts";
import { labelColor } from "../src/lib/label-color.ts";
import { deviceDetailsInput, exchangeInput } from "../src/lib/validation.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { PDFDocument, PDFName, PDFDict } from "pdf-lib";
import { labelsPdf, qrSvg, type DeviceLabel } from "../src/modules/labels.ts";
test("template-sized roll PDF prints one unique sticker per page without acquisition costs", async () => {
  const labels: DeviceLabel[] = Array.from({ length: 16 }, (_, i) => ({
    barcode: `D${String(i + 1).padStart(12, "0")}`,
    name: "iPhone 13 Pro",
    price: 15000000,
    serial: `TEST-SERIAL-${i + 1}`,
    imei: `123456789012${String(i + 1).padStart(3, "0")}`,
    imei2: "",
    condition: "AB",
    storage: "128 GB",
    color: "Natural Titanium",
    osVersion: "iOS 26.5",
    batteryHealth: 88,
    warranty: "3 months",
    device: true,
    compact: false,
    printedAt: null,
  }));
  const word = await labelsDocx([
    labels[0],
    { ...labels[1], compact: true, name: "Back Cover - iPhone 14 Pro Leather" },
    {
      ...labels[2],
      imei2: "123456789012999",
      name: "Samsung Galaxy S24 Ultra",
    },
  ]);
  assert.equal(word.readUInt32LE(0), 0x04034b50);
  const wordXml = word.toString("utf8");
  assert.match(wordXml, /w:ascii="Calibri"/);
  assert.match(wordXml, /w:h="2551"/);
  assert.match(wordXml, /IMEI 2 : 123456789012999/);
  assert.match(wordXml, /SYS : D000000000001/);
  assert.match(
    wordXml,
    /SYS : D000000000002/,
    "accessory stickers include the same SYS number as their inventory QR",
  );
  assert.match(wordXml, /CON : AB/);
  assert.match(wordXml, /COLOUR : NATURAL/);
  assert.doesNotMatch(wordXml, /Natural Titanium|COLOUR : Gold/);
  assert.doesNotMatch(wordXml, /SYSTEM :|CON : Used/);
  assert.equal(
    (wordXml.match(/<wp:anchor /g) ?? []).length,
    3,
    "each selected label has exactly one positioned inventory QR",
  );
  assert.equal(
    (wordXml.match(/word\/media\/qr\d\.png/g) ?? []).length,
    6,
    "three labels have three images, each listed once in each ZIP directory",
  );
  assert.doesNotMatch(
    wordXml,
    /MNK121|350046780702121|IPHONE  14 PRO/,
    "reference values must be replaced with the selected device values",
  );
  if (process.env.WORD_PREVIEW_PATH)
    await writeFile(process.env.WORD_PREVIEW_PATH, word);
  await assert.rejects(labelsDocx([]), /1 and 500/);
  const bytes = await labelsPdf(labels);
  const compact = await labelsPdf(
    Array.from({ length: 41 }, (_, i) => ({
      ...labels[0],
      barcode: `A${String(i).padStart(12, "0")}`,
      compact: true,
      name: "Back Cover - iPhone 14 Pro Leather",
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
      {
        ...labels[1],
        compact: true,
        name: "Back Cover - iPhone 14 Pro Leather",
      },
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
        Math.abs(page.getWidth() - (accessory ? (30 * 72) / 25.4 : 2268 / 20)) <
          0.001,
      );
      assert.ok(
        Math.abs(
          page.getHeight() - (accessory ? (20 * 72) / 25.4 : 2551 / 20),
        ) < 0.001,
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
test("labels show recorded grades without substituting product condition", () => {
  for (const grade of ["AA", "A", "AB", "B"]) {
    assert.equal(labelGrade(grade), grade);
    assert.equal(deviceDetailsInput.shape.grade.parse(grade), grade);
    assert.equal(exchangeInput.shape.grade.parse(grade), grade);
  }
  assert.throws(() => deviceDetailsInput.shape.grade.parse("AAA"));
  assert.throws(() => exchangeInput.shape.grade.parse("Used"));
  for (const missing of [undefined, null, "", "New", "Used"])
    assert.equal(labelGrade(missing), "-");
});
test("sticker colours use only the uppercase first word", () => {
  assert.equal(labelColor("Natural Titanium"), "NATURAL");
  assert.equal(labelColor("  desert   titanium  "), "DESERT");
  assert.equal(labelColor("Blue"), "BLUE");
  assert.equal(labelColor("Space\tBlack"), "SPACE");
  for (const value of [undefined, null, "", "  "])
    assert.equal(labelColor(value), "-");
});
