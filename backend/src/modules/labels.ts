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
    condition: product.condition,
    storage: product.storage,
    color: product.color,
    osVersion: unit?.osVersion ?? "",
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
) {
  let text = printable(value);
  while (text.length && font.widthOfTextAtSize(text, size) > width)
    text = text.slice(0, -1);
  page.drawText(text, { x, y, font, size, color: rgb(0, 0, 0) });
}
export async function labelsPdf(labels: DeviceLabel[]) {
  if (!labels.length || labels.length > 500)
    throw new BusinessError("Choose between 1 and 500 stickers per download");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Dences device QR stickers");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage;
  let previousCompact: boolean | undefined;
  let position = 0;
  for (const label of labels) {
    const compact = !!label.compact;
    const perPage = compact ? 40 : 15;
    if (previousCompact !== compact || position % perPage === 0) {
      page = pdf.addPage([mm(210), mm(297)]);
      position = 0;
    }
    previousCompact = compact;
    const columns = compact ? 4 : 3,
      labelWidth = compact ? 45 : 62,
      labelHeight = compact ? 24 : 42;
    const col = position % columns,
      row = Math.floor(position / columns);
    position++;
    const x = mm(10 + col * (labelWidth + 2)),
      top = mm(287 - row * (compact ? 26 : 44)),
      width = mm(labelWidth),
      height = mm(labelHeight);
    page!.drawRectangle({
      x,
      y: top - height,
      width,
      height,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.4,
    });
    fit(
      page!,
      bold,
      "DENCES COMPUTERS & MOBILE",
      x + mm(2),
      top - mm(4),
      width - mm(4),
      compact ? 5.5 : 7,
    );
    fit(
      page!,
      bold,
      label.name,
      x + mm(2),
      top - mm(8),
      width - mm(4),
      compact ? 7 : 8,
    );
    const png = await bwipjs.toBuffer(qrOptions(label.barcode));
    const image = await pdf.embedPng(png);
    if (compact) {
      page!.drawImage(image, {
        x: x + mm(15),
        y: top - mm(23),
        width: mm(14),
        height: mm(14),
      });
      continue;
    }
    const rows = [
      `Storage: ${label.storage || "-"}`,
      `OS: ${label.osVersion || "Unknown"}`,
      `Condition: ${label.condition}`,
      `Colour: ${label.color || "-"}`,
      `Battery: ${label.batteryHealth == null ? "Unknown" : label.batteryHealth + "%"}`,
    ];
    rows.forEach((text, i) =>
      fit(page!, font, text, x + mm(2), top - mm(13 + i * 3.6), mm(37), 6.5),
    );
    page!.drawImage(image, {
      x: x + mm(41),
      y: top - mm(31),
      width: mm(19),
      height: mm(19),
    });
    fit(
      page!,
      font,
      `IMEI: ${label.imei || "-"}`,
      x + mm(2),
      top - mm(35),
      width - mm(4),
      7,
    );
    if (label.imei2)
      fit(
        page!,
        font,
        `IMEI 2: ${label.imei2}`,
        x + mm(2),
        top - mm(39),
        width - mm(4),
        6.5,
      );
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
