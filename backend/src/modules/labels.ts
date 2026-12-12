import { normalizeDeviceOs } from "../lib/device-os.ts";
import { z } from "zod";
import { atomic } from "./business.ts";
import bwipjs from "bwip-js/node";
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { database } from "../lib/db.ts";
import {
  BusinessError,
  manager,
  shopAccess,
  type Actor,
} from "../lib/policy.ts";
import type { Product, StockUnit } from "../generated/prisma/client.ts";
function describe(product: Product, unit?: StockUnit) {
  return {
    barcode: unit?.barcode ?? product.barcode,
    compact: product.category === "Accessories",
    printedAt:
      (
        unit?.labelPrintedAt ?? (!unit ? product.labelPrintedAt : null)
      )?.toISOString() ?? null,
    name: product.groupName || product.name,
    price: unit?.sellingPrice ?? product.sellingPrice,
    serial: unit?.serial ?? "",
    imei: unit?.imei ?? "",
    imei2: unit?.imei2 ?? "",
    condition: unit?.grade || product.condition,
    storage: unit?.storage ?? product.storage,
    color: unit?.color ?? product.color,
    osVersion: normalizeDeviceOs(product, unit?.osVersion ?? ""),
    batteryHealth: unit?.batteryHealth ?? null,
    warranty: unit?.warranty ?? product.warranty,
    device: !!unit,
  };
}
export type DeviceLabel = ReturnType<typeof describe>;
export async function label(actor: Actor, barcode: string) {
  manager(actor);
  const unit = await database().stockUnit.findUnique({
    where: { barcode },
    include: { product: true },
  });
  const product =
    unit?.product ??
    (await database().product.findUnique({ where: { barcode } }));
  if (!product) throw new BusinessError("Stock ID not found", 404);
  shopAccess(actor, product.shopId);
  return describe(product, unit ?? undefined);
}
export async function labelBatch(
  actor: Actor,
  options: {
    shopId?: string;
    barcode?: string;
    lotId?: string;
    offset?: number;
    includePrinted?: boolean;
  },
) {
  manager(actor);
  if (options.barcode) {
    const unit = await database().stockUnit.findUnique({
      where: { barcode: options.barcode },
      include: { product: true },
    });
    if (unit) {
      shopAccess(actor, unit.product.shopId);
      return {
        labels:
          !options.includePrinted && unit.labelPrintedAt
            ? []
            : [describe(unit.product, unit)],
        total: !options.includePrinted && unit.labelPrintedAt ? 0 : 1,
        offset: 0,
      };
    }
    const product = await database().product.findUnique({
      where: { barcode: options.barcode },
    });
    if (!product) throw new BusinessError("Stock ID not found", 404);
    shopAccess(actor, product.shopId);
    if (!product.serialized)
      return {
        labels:
          !options.includePrinted && product.labelPrintedAt
            ? []
            : [describe(product)],
        total: !options.includePrinted && product.labelPrintedAt ? 0 : 1,
        offset: 0,
      };
    options = { ...options, shopId: product.shopId };
    return availableLabels({ productId: product.id }, options);
  }
  if (!options.shopId) throw new BusinessError("Choose a shop");
  shopAccess(actor, options.shopId);
  return availableLabels({}, options);
}
async function availableLabels(
  extra: { productId?: string },
  options: {
    shopId?: string;
    lotId?: string;
    offset?: number;
    includePrinted?: boolean;
  },
) {
  const offset = options.offset ?? 0;
  if (!Number.isInteger(offset) || offset < 0)
    throw new BusinessError("Invalid sticker page");
  const where = {
    ...extra,
    sold: false,
    ...(!options.includePrinted ? { labelPrintedAt: null } : {}),
    product: { shopId: options.shopId, deletedAt: null },
    ...(options.lotId ? { lotId: options.lotId } : {}),
  };
  const [units, total] = await database().$transaction([
    database().stockUnit.findMany({
      where,
      include: { product: true },
      orderBy: [{ productId: "asc" }, { id: "asc" }],
      skip: offset,
      take: 500,
    }),
    database().stockUnit.count({ where }),
  ]);
  return { labels: units.map((u) => describe(u.product, u)), total, offset };
}
function checkId(value: string) {
  if (!/^[A-Z0-9-]{4,40}$/.test(value))
    throw new BusinessError("Invalid stock ID");
}
const qrOptions = (value: string) => ({
  bcid: "qrcode",
  text: value,
  scale: 4,
  eclevel: "M",
  padding: 4,
  backgroundcolor: "FFFFFF",
});
export function qrSvg(value: string) {
  checkId(value);
  return bwipjs.toSVG(qrOptions(value));
}
// Retained only for old integrations; new stickers use qrSvg.
export function barcodeSvg(value: string) {
  checkId(value);
  return bwipjs.toSVG({
    bcid: "code128",
    text: value,
    scale: 3,
    height: 10,
    includetext: true,
    textxalign: "center",
    textsize: 9,
    padding: 8,
    backgroundcolor: "FFFFFF",
  });
}
const mm = (value: number) => (value * 72) / 25.4;
// Standard PDF Helvetica supports WinAnsi. Preserve stored Unicode in the web view;
// transliterate unsupported glyphs in the compact physical label rather than failing export.
const printable = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
function fit(
  page: PDFPage,
  font: PDFFont,
  value: string,
  x: number,
  y: number,
  width: number,
  size = 7,
  centered = false,
) {
  let text = printable(value);
  while (size > 4.8 && font.widthOfTextAtSize(text, size) > width)
    size = Math.max(4.8, size - 0.1);
  while (text.length && font.widthOfTextAtSize(text, size) > width)
    text = text.slice(0, -1);
  page.drawText(text, {
    x: centered ? x + (width - font.widthOfTextAtSize(text, size)) / 2 : x,
    y,
    font,
    size,
    color: rgb(0, 0, 0),
  });
}
function drawVectorQr(
  page: PDFPage,
  value: string,
  x: number,
  y: number,
  size: number,
) {
  checkId(value);
  const symbol = bwipjs.raw("qrcode", value, "eclevel=M")[0];
  if (!("pixs" in symbol)) throw new BusinessError("QR generation failed");
  const quiet = 4;
  const cell = size / (symbol.pixx + quiet * 2);
  // PDF rectangles keep QR modules sharp without bitmap resampling.
  for (let row = 0; row < symbol.pixy; row++) {
    let col = 0;
    while (col < symbol.pixx) {
      if (!symbol.pixs[row * symbol.pixx + col]) {
        col++;
        continue;
      }
      const start = col;
      while (col < symbol.pixx && symbol.pixs[row * symbol.pixx + col]) col++;
      page.drawRectangle({
        x: x + (start + quiet) * cell,
        y: y + size - (row + quiet + 1) * cell,
        width: (col - start) * cell,
        height: cell,
        color: rgb(0, 0, 0),
      });
    }
  }
}
export async function labelsPdf(labels: DeviceLabel[]) {
  if (!labels.length || labels.length > 500)
    throw new BusinessError("Choose between 1 and 500 stickers per download");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Dences device QR stickers");
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  // Roll stock: every PDF page is one physical 40 × 46 mm sticker.
  for (const label of labels) {
    const page = pdf.addPage([mm(40), mm(46)]);
    const x = mm(3),
      width = mm(34);
    fit(page, bold, "DENCES COMPUTERS & MOBILE", x, mm(41.8), width, 5.4);
    const words = printable(label.name).split(/\s+/);
    const nameLines: string[] = [];
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (bold.widthOfTextAtSize(next, 7.5) > width && line) {
        nameLines.push(line);
        line = word;
      } else line = next;
    }
    if (line) nameLines.push(line);
    nameLines
      .slice(0, 2)
      .forEach((name, i) =>
        fit(page, bold, name, x, mm(38.7 - i * 2.9), width, 7.5, true),
      );
    if (label.compact) {
      drawVectorQr(page, label.barcode, mm(9), mm(7), mm(22));
      continue;
    }
    const rows = [
      `Storage: ${label.storage || "-"}`,
      `OS: ${label.osVersion || "Unknown"}`,
      `Condition: ${label.condition}`,
      `Colour: ${label.color || "-"}`,
      `Battery: ${label.batteryHealth == null ? "Unknown" : label.batteryHealth + "%"}`,
    ];
    rows.forEach((value, i) =>
      fit(page, bold, value, x, mm(31 - i * 3.2), mm(14), 5.5),
    );
    drawVectorQr(page, label.barcode, mm(19), mm(14), mm(18));
    fit(page, bold, `IMEI: ${label.imei || "-"}`, x, mm(10), width, 6.2);
    if (label.imei2)
      fit(page, bold, `IMEI 2: ${label.imei2}`, x, mm(6), width, 6.2);
  }
  return pdf.save();
}
export async function markLabelsPrinted(actor: Actor, input: unknown) {
  manager(actor);
  const data = z
    .object({
      barcodes: z
        .array(z.string().regex(/^[A-Z0-9-]{4,40}$/))
        .min(1)
        .max(500),
      reprint: z.boolean().default(false),
    })
    .parse(input);
  const ids = [...new Set(data.barcodes)];
  return atomic(async (tx) => {
    const units = await tx.stockUnit.findMany({
      where: { barcode: { in: ids } },
      include: { product: true },
    });
    const products = await tx.product.findMany({
      where: { barcode: { in: ids }, serialized: false },
    });
    if (units.length + products.length !== ids.length)
      throw new BusinessError("A sticker no longer matches an item");
    for (const item of [
      ...units.map((u) => ({
        shopId: u.product.shopId,
        labelPrintedAt: u.labelPrintedAt,
      })),
      ...products,
    ]) {
      shopAccess(actor, item.shopId);
      if (item.labelPrintedAt && !data.reprint)
        throw new BusinessError(
          "A sticker is already marked printed. Choose reprint explicitly.",
          409,
        );
    }
    const now = new Date();
    await tx.stockUnit.updateMany({
      where: { barcode: { in: ids } },
      data: { labelPrintedAt: now },
    });
    await tx.product.updateMany({
      where: { barcode: { in: ids }, serialized: false },
      data: { labelPrintedAt: now },
    });
    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: data.reprint ? "LABELS_REPRINTED" : "LABELS_PRINTED",
        entityId: ids[0],
        details: { barcodes: ids },
      },
    });
    return { marked: ids.length };
  });
}
