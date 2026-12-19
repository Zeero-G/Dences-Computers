import { normalizeDeviceOs } from "../lib/device-os.ts";
import { labelGrade } from "../lib/label-grade.ts";
import { labelColor } from "../lib/label-color.ts";
import { z } from "zod";
import { atomic } from "./business.ts";
import bwipjs from "bwip-js/node";
import fontkit from "@pdf-lib/fontkit";
import { labelFont } from "../lib/label-font.ts";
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
    name:
      product.category === "Accessories"
        ? product.name
        : product.groupName || product.name,
    price: unit?.sellingPrice ?? product.sellingPrice,
    serial: unit?.serial ?? "",
    imei: unit?.imei ?? "",
    imei2: unit?.imei2 ?? "",
    condition: labelGrade(unit?.grade),
    storage: unit?.storage ?? product.storage,
    color: labelColor(unit?.color ?? product.color),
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
    printStatus?: "all" | "printed" | "unprinted";
    category?: string;
    stockGroup?: string;
  },
) {
  manager(actor);
  if (
    options.category &&
    !["Accessories", "Phones", "Laptops"].includes(options.category)
  )
    throw new BusinessError("Invalid sticker category");
  if (
    options.printStatus &&
    !["all", "printed", "unprinted"].includes(options.printStatus)
  )
    throw new BusinessError("Invalid printed status");
  const matches = (at: Date | null) =>
    options.printStatus === "printed"
      ? !!at
      : options.printStatus === "all" || options.includePrinted || !at;
  if (options.barcode) {
    const unit = await database().stockUnit.findUnique({
      where: { barcode: options.barcode },
      include: { product: true },
    });
    if (unit) {
      shopAccess(actor, unit.product.shopId);
      return {
        labels: !matches(unit.labelPrintedAt)
          ? []
          : [describe(unit.product, unit)],
        total: !matches(unit.labelPrintedAt) ? 0 : 1,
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
        labels: !matches(product.labelPrintedAt) ? [] : [describe(product)],
        total: !matches(product.labelPrintedAt) ? 0 : 1,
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
    printStatus?: "all" | "printed" | "unprinted";
    category?: string;
    stockGroup?: string;
  },
) {
  const offset = options.offset ?? 0;
  if (!Number.isInteger(offset) || offset < 0)
    throw new BusinessError("Invalid sticker page");
  const status =
    options.printStatus ?? (options.includePrinted ? "all" : "unprinted");
  const printed =
    status === "all"
      ? {}
      : { labelPrintedAt: status === "printed" ? { not: null } : null };
  const productWhere = {
    shopId: options.shopId,
    deletedAt: null,
    ...(options.category ? { category: options.category } : {}),
    ...(options.stockGroup ? { stockGroup: options.stockGroup } : {}),
  };
  const where = {
    ...extra,
    sold: false,
    ...printed,
    product: productWhere,
    ...(options.lotId ? { lotId: options.lotId } : {}),
  };
  const quantityWhere = {
    ...productWhere,
    ...(extra.productId ? { id: extra.productId } : {}),
    serialized: false,
    ...printed,
    lots: {
      some: {
        remaining: { gt: 0 },
        ...(options.lotId ? { id: options.lotId } : {}),
      },
    },
  };
  const [units, products, unitCount, productCount] =
    await database().$transaction([
      database().stockUnit.findMany({
        where,
        include: { product: true },
        orderBy: { barcode: "asc" },
        take: offset + 500,
      }),
      database().product.findMany({
        where: quantityWhere,
        orderBy: { barcode: "asc" },
        take: offset + 500,
      }),
      database().stockUnit.count({ where }),
      database().product.count({ where: quantityWhere }),
    ]);
  const labels = [
    ...units.map((u) => describe(u.product, u)),
    ...products.map((p) => describe(p)),
  ].sort((a, b) => a.barcode.localeCompare(b.barcode));
  return {
    labels: labels.slice(offset, offset + 500),
    total: unitCount + productCount,
    offset,
  };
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
  padding: 8,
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
  pdf.registerFontkit(fontkit);
  const templateFont = await pdf.embedFont(Buffer.from(labelFont, "base64"), {
    subset: true,
  });
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  // Each PDF page is one physical sticker, using its category's paper size.
  for (const label of labels) {
    if (label.compact) {
      const page = pdf.addPage([mm(30), mm(20)]);
      const words = printable(label.name).split(/\s+/);
      const lines: string[] = [];
      let line = "";
      for (const word of words) {
        if (line && bold.widthOfTextAtSize(`${line} ${word}`, 6) > mm(26)) {
          lines.push(line);
          line = word;
        } else line = line ? `${line} ${word}` : word;
      }
      if (line) lines.push(line);
      const visible =
        lines.length > 2 ? [lines[0], lines.slice(1).join(" ")] : lines;
      visible.forEach((text, i) =>
        fit(page, bold, text, mm(2), mm(17.3 - i * 2.2), mm(26), 6, true),
      );
      drawVectorQr(page, label.barcode, mm(9.5), mm(2.8), mm(11));
      fit(page, bold, `SYS : ${label.barcode}`, mm(2), mm(1), mm(26), 5, true);
      continue;
    }
    // The owner's Word template is 2268 x 2551 twips (40 x 45 mm).
    const page = pdf.addPage([2268 / 20, 2551 / 20]);
    const height = page.getHeight();
    const x = 5.85,
      width = page.getWidth() - x * 2;
    fit(
      page,
      templateFont,
      "DENCES COMPUTERS & MOBILE",
      10.54,
      height - 16,
      page.getWidth() - 16.39,
      7,
    );
    fit(page, templateFont, label.name, x, height - 34.4, width, 7, true);
    const rows = [
      `STORAGE : ${label.storage || "-"}`,
      `CON : ${labelGrade(label.condition)}`,
      `COLOUR : ${labelColor(label.color)}`,
      `BATTRY : ${label.batteryHealth == null ? "Unknown" : label.batteryHealth + "%"}`,
      `SYS : ${label.barcode}`,
    ];
    rows.forEach((value, i) =>
      fit(
        page,
        templateFont,
        value,
        x,
        height - (51.85 + i * 7.9),
        i === 4 ? width : mm(20),
        6,
      ),
    );
    drawVectorQr(page, label.barcode, mm(23), height - mm(12.8 + 15), mm(15));
    fit(
      page,
      templateFont,
      `IMEI : ${label.imei || "-"}`,
      x,
      height - (label.imei2 ? 109.4 : 117.3),
      width,
      7,
    );
    if (label.imei2)
      fit(
        page,
        templateFont,
        `IMEI 2 : ${label.imei2}`,
        x,
        height - 118.6,
        width,
        7,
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
