import { normalizeDeviceOs } from "../lib/device-os.ts";
import { exchangeBalance, saleEarnings } from "../lib/exchange.ts";
import { stockPriceRange } from "../lib/stock-price.ts";
import { DEFAULT_MOBILE_TERMS } from "../lib/billing-copy.ts";
import { createHash, randomUUID, randomInt } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { database } from "../lib/db.ts";
import {
  BusinessError,
  manager,
  shopAccess,
  type Actor,
} from "../lib/policy.ts";
import * as v from "../lib/validation.ts";
import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import type { z } from "zod";

type Tx = Prisma.TransactionClient;
const json = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
// Numeric payload compresses in Code 128, keeping 50 mm labels scannable.
export const freshBarcode = () =>
  `D${String(randomInt(0, 1_000_000_000_000)).padStart(12, "0")}`;
export async function atomic<T>(
  work: (tx: Tx) => Promise<T>,
  db: PrismaClient = database(),
): Promise<T> {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await db.$transaction(work, {
        isolationLevel: "Serializable",
        timeout: 20000,
      });
    } catch (error) {
      const failure = error as {
        code?: string;
        cause?: { originalCode?: string; kind?: string };
      };
      const retryable =
        failure.code === "P2034" ||
        failure.cause?.originalCode === "40001" ||
        failure.cause?.originalCode === "40P01";
      if (!retryable) throw error;
      if (attempt === 5)
        throw new BusinessError(
          "Concurrent update; reload and retry this operation",
          409,
        );
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          Math.min(20 * 2 ** attempt, 200) + randomInt(0, 20),
        ),
      );
    }
  }
  throw new BusinessError("Concurrent update; retry this operation", 409);
}
async function event(
  tx: Tx,
  actor: Actor,
  action: string,
  entityId: string,
  details: unknown,
  shopId?: string,
) {
  await tx.auditEvent.create({
    data: { actorId: actor.id, action, entityId, details: json(details) },
  });
  if (shopId)
    await tx.outboxEvent.create({
      data: { shopId, kind: action, entityId, payload: json(details) },
    });
}
export async function shops(actor?: Actor) {
  return database().shop.findMany({
    where: actor?.role === "worker" ? { id: actor.shopId ?? "denied" } : {},
    orderBy: { id: "asc" },
  });
}
export async function catalogue() {
  const rows = await database().product.findMany({
    where: { published: true, deletedAt: null },
    include: {
      lots: { select: { remaining: true } },
      units: {
        where: { sold: false },
        select: { sellingPrice: true, color: true, storage: true },
      },
      shop: true,
    },
    orderBy: { createdAt: "desc" },
  });
  return rows
    .map((p) => ({
      ...p,
      units: p.units.filter((u) => (u.sellingPrice ?? p.sellingPrice) > 0),
    }))
    .filter((p) => stockPriceRange(p).sellingPrice > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      category: p.category,
      condition: p.condition,
      price: stockPriceRange(p).sellingPrice / 100,
      image: p.image,
      summary: p.summary,
      color:
        p.serialized && p.units.length
          ? [...new Set(p.units.map((u) => u.color).filter(Boolean))].join(
              " / ",
            )
          : p.color,
      storage:
        p.serialized && p.units.length
          ? [...new Set(p.units.map((u) => u.storage).filter(Boolean))].join(
              " / ",
            )
          : p.storage,
      groupName: p.groupName,
      warranty:
        p.category === "Accessories"
          ? p.warranty ||
            p.shop.accessoryWarranty ||
            "Warranty confirmed at sale"
          : p.category === "Phones" && p.condition === "New"
            ? p.shop.newPhoneWarranty || "Warranty confirmed at sale"
            : "Warranty confirmed at sale",
      specs: p.category === "Phones" ? [] : p.specs,
      available: p.serialized
        ? p.units.length
        : p.lots.reduce((s, l) => s + l.remaining, 0),
      shopId: p.shopId,
    }));
}
export async function inventory(actor: Actor, shopId: string, deleted = false) {
  if (deleted) manager(actor);
  shopAccess(actor, shopId);
  const rows = await database().product.findMany({
    where: { shopId, deletedAt: deleted ? { not: null } : null },
    include: {
      lots: true,
      units: {
        select: {
          id: true,
          lotId: true,
          barcode: true,
          serial: true,
          imei: true,
          imei2: true,
          osVersion: true,
          batteryHealth: true,
          sellingPrice: true,
          warranty: true,
          grade: true,
          importCountry: true,
          color: true,
          storage: true,
          sold: true,
          receivedAt: true,
          soldAt: true,
          ...(["owner", "admin"].includes(actor.role)
            ? { unitCost: true }
            : {}),
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(({ lots, ...p }) => ({
    ...p,
    ...stockPriceRange({ ...p, units: p.units.filter((u) => !u.sold) }),
    available: lots.reduce((s, l) => s + l.remaining, 0),
    ...(["owner", "admin"].includes(actor.role)
      ? {
          stockValue: p.serialized
            ? p.units
                .filter((u) => !u.sold)
                .reduce(
                  (sum, u) =>
                    sum +
                    (u.unitCost ??
                      lots.find((l) => l.id === u.lotId)?.unitCost ??
                      0),
                  0,
                )
            : lots.reduce((s, l) => s + l.remaining * l.unitCost, 0),
          lots,
        }
      : {}),
  }));
}
export async function saveProduct(
  actor: Actor,
  input: unknown,
  productId?: string,
) {
  manager(actor);
  const data = v.productInput.parse(input);
  if (!productId && data.category === "Phones" && !data.serialized)
    throw new BusinessError("Phones need individual IMEI tracking");
  shopAccess(actor, data.shopId);
  return atomic(async (tx) => {
    if (!(await tx.shop.findUnique({ where: { id: data.shopId } })))
      throw new BusinessError("Shop not found", 404);
    if (productId) {
      const current = await tx.product.findUniqueOrThrow({
        where: { id: productId },
      });
      if (current.deletedAt)
        throw new BusinessError(
          "Restore this deleted item before editing it",
          409,
        );
      if (
        current.shopId !== data.shopId ||
        current.serialized !== data.serialized ||
        (data.barcode && current.barcode !== data.barcode)
      )
        throw new BusinessError(
          "Shop, tracking method and barcode cannot change after creation",
        );
    }
    if (data.groupName) {
      const sibling = await tx.product.findFirst({
        where: {
          shopId: data.shopId,
          groupName: { equals: data.groupName, mode: "insensitive" },
          ...(productId ? { id: { not: productId } } : {}),
        },
      });
      if (sibling) {
        if (
          sibling.brand !== data.brand ||
          sibling.category !== data.category ||
          sibling.serialized !== data.serialized
        )
          throw new BusinessError(
            "Options in one product group must share brand, category and stock tracking method",
          );
        data.groupName = sibling.groupName;
      }
      if (!data.serialized && !data.color && !data.storage)
        throw new BusinessError(
          "Enter a colour or storage option for a grouped product",
        );
    }
    const p = productId
      ? await tx.product.update({ where: { id: productId }, data })
      : await tx.product.create({
          data: {
            ...data,
            sellingPrice: data.sellingPrice ?? 0,
            barcode: data.barcode ?? freshBarcode(),
          },
        });
    await event(
      tx,
      actor,
      productId ? "PRODUCT_UPDATED" : "PRODUCT_CREATED",
      p.id,
      data,
      data.shopId,
    );
    return p;
  });
}
export async function setProductDeleted(
  actor: Actor,
  productId: string,
  deleted: boolean,
) {
  manager(actor);
  return atomic(async (tx) => {
    const product = await tx.product.findUniqueOrThrow({
      where: { id: productId },
    });
    shopAccess(actor, product.shopId);
    if (!!product.deletedAt === deleted) return product;
    const updated = await tx.product.update({
      where: { id: productId },
      data: { deletedAt: deleted ? new Date() : null, published: false },
    });
    await event(
      tx,
      actor,
      deleted ? "PRODUCT_DELETED" : "PRODUCT_RESTORED",
      productId,
      { name: product.name, barcode: product.barcode },
      product.shopId,
    );
    return updated;
  });
}
export async function receiveStock(
  actor: Actor,
  input: unknown,
  transaction?: Tx,
) {
  manager(actor);
  const data = v.stockInput.parse(input);
  for (const u of data.units) u.serial ||= u.imei ?? "";
  const requestHash = hash({
    ...data,
    units: [...data.units].sort((a, b) => a.serial.localeCompare(b.serial)),
  });
  const work = async (tx: Tx) => {
    const p = await tx.product.findUniqueOrThrow({
      where: { id: data.productId },
    });
    shopAccess(actor, p.shopId);
    if (p.deletedAt)
      throw new BusinessError(
        "Restore this deleted item before receiving stock",
        409,
      );
    const prior = await tx.stockLot.findUnique({
      where: { operationId: data.operationId },
    });
    if (prior) {
      if (prior.requestHash && prior.requestHash !== requestHash)
        throw new BusinessError(
          "This receiving reference has different details",
          409,
        );
      if (
        prior.productId !== data.productId ||
        prior.quantity !== data.quantity ||
        prior.unitCost !== data.unitCost ||
        prior.supplier !== data.supplier ||
        prior.reference !== data.reference
      )
        throw new BusinessError(
          "This receiving reference was already used with different details",
          409,
        );
      const units = await tx.stockUnit.findMany({
        where: { lotId: prior.id },
        orderBy: { serial: "asc" },
      });
      const identity = (
        rows: {
          serial: string;
          imei?: string | null;
          imei2?: string | null;
          osVersion: string;
          batteryHealth: number | null;
          warranty: string | null;
        }[],
      ) =>
        rows
          .map((u) => [
            u.serial,
            u.imei ?? null,
            u.imei2 ?? null,
            u.osVersion,
            u.batteryHealth,
            u.warranty,
          ])
          .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      if (
        !prior.requestHash &&
        hash(
          identity(
            units.map((u) => ({
              ...u,
              sellingPrice: u.sellingPrice ?? undefined,
              imei: u.imei ?? undefined,
              imei2: u.imei2 ?? undefined,
            })),
          ),
        ) !== hash(identity(data.units))
      )
        throw new BusinessError(
          "This receiving reference has different device details",
          409,
        );
      const bySerial = new Map(units.map((unit) => [unit.serial, unit]));
      return {
        ...prior,
        units: data.units.map((unit) => bySerial.get(unit.serial)!),
      };
    }
    if (
      p.serialized &&
      data.units.some((u) => (p.category === "Phones" ? !u.imei : !u.serial))
    )
      throw new BusinessError(
        p.category === "Phones"
          ? "Enter an IMEI for every phone"
          : "Enter a serial number for each device",
      );
    if (
      (p.serialized && data.units.length !== data.quantity) ||
      (!p.serialized && data.units.length)
    )
      throw new BusinessError(
        "Serialized products need one identifier row per item; quantity products must not include device rows",
      );
    const identifiers = data.units.flatMap((u) =>
      [u.imei, u.imei2].filter(Boolean),
    );
    if (new Set(identifiers).size !== identifiers.length)
      throw new BusinessError("Duplicate IMEI in received items");
    if (
      identifiers.length &&
      (await tx.stockUnit.count({
        where: {
          OR: [
            { imei: { in: identifiers as string[] } },
            { imei2: { in: identifiers as string[] } },
          ],
        },
      }))
    )
      throw new BusinessError("IMEI already exists", 409);
    const sellingPrice = data.sellingPrice ?? p.sellingPrice;
    const units = data.units.map((u) => ({
      ...u,
      osVersion: normalizeDeviceOs(p, u.osVersion),
      unitCost: u.unitCost ?? data.unitCost,
      color: u.color ?? p.color,
      storage: u.storage ?? p.storage,
      sellingPrice: u.sellingPrice ?? data.sellingPrice ?? p.sellingPrice,
    }));
    if (
      p.serialized ? units.some((u) => u.sellingPrice <= 0) : sellingPrice <= 0
    )
      throw new BusinessError("Enter a selling price for each received item");
    if (!p.serialized)
      await tx.product.update({
        where: { id: p.id },
        data: {
          sellingPrice,
          ...(data.warranty ? { warranty: data.warranty } : {}),
          labelPrintedAt: null,
        },
      });
    const lot = await tx.stockLot.create({
      data: {
        productId: p.id,
        quantity: data.quantity,
        remaining: data.quantity,
        unitCost: data.unitCost,
        supplier: data.supplier,
        reference: data.reference,
        operationId: data.operationId,
        requestHash,
      },
    });
    const createdUnits = [];
    for (const u of units)
      createdUnits.push(
        await tx.stockUnit.create({
          data: {
            ...u,
            barcode: freshBarcode(),
            productId: p.id,
            lotId: lot.id,
          },
        }),
      );
    await tx.stockMovement.create({
      data: {
        productId: p.id,
        actorId: actor.id,
        quantity: data.quantity,
        reason: "RECEIVED",
        reference: lot.id,
      },
    });
    await event(tx, actor, "STOCK_RECEIVED", lot.id, data, p.shopId);
    return {
      ...lot,
      units: createdUnits,
    };
  };
  return transaction ? work(transaction) : atomic(work);
}
export async function updateDevice(
  actor: Actor,
  unitId: string,
  input: unknown,
) {
  manager(actor);
  const data = v.deviceDetailsInput.parse(input);
  return atomic(async (tx) => {
    const unit = await tx.stockUnit.findUniqueOrThrow({
      where: { id: unitId },
      include: { product: true },
    });
    shopAccess(actor, unit.product.shopId);
    if (unit.product.deletedAt)
      throw new BusinessError(
        "Restore this deleted item before editing devices",
        409,
      );
    if (unit.sold)
      throw new BusinessError("Sold device details cannot be changed", 409);
    data.osVersion = normalizeDeviceOs(unit.product, data.osVersion);
    const updated = await tx.stockUnit.update({ where: { id: unitId }, data });
    await event(
      tx,
      actor,
      "DEVICE_UPDATED",
      unit.id,
      data,
      unit.product.shopId,
    );
    return updated;
  });
}
export type PreferredAllocation = {
  lotId: string;
  unitId: string | null;
  quantity: number;
  unitCost: number;
};
export async function allocate(
  tx: Tx,
  actor: Actor,
  saleId: string,
  options: {
    paidAt?: Date;
    soldByName?: string;
    preferred?: Map<string, PreferredAllocation[]>;
    correction?: boolean;
  } = {},
) {
  const sale = await tx.sale.findUniqueOrThrow({
    where: { id: saleId },
    include: { lines: true },
  });
  let cost = 0;
  for (const line of [...sale.lines].sort((a, b) =>
    a.productId.localeCompare(b.productId),
  )) {
    const p = await tx.product.findUniqueOrThrow({
      where: { id: line.productId },
    });
    const preferred = options.preferred?.get(line.id) ?? [];
    if (
      p.deletedAt &&
      preferred.reduce((sum, a) => sum + a.quantity, 0) < line.quantity
    )
      throw new BusinessError(
        "Restore the deleted item before taking payment",
        409,
      );
    const selected = line.unitIds as string[];
    const units = p.serialized
      ? await tx.stockUnit.findMany({
          where: {
            productId: p.id,
            sold: false,
            ...(selected.length ? { id: { in: selected } } : {}),
          },
          orderBy: { id: "asc" },
          take: line.quantity,
          include: { lot: true },
        })
      : [];
    if (p.serialized && units.length !== line.quantity)
      throw new BusinessError(`${p.name}: not enough available devices`, 409);
    if (p.serialized) {
      for (const u of units) {
        if (
          !(
            await tx.stockUnit.updateMany({
              where: { id: u.id, sold: false },
              data: {
                sold: true,
                saleId,
                soldAt: options.paidAt ?? new Date(),
              },
            })
          ).count
        )
          throw new BusinessError("Device already sold", 409);
        if (
          !(
            await tx.stockLot.updateMany({
              where: { id: u.lotId, remaining: { gte: 1 } },
              data: { remaining: { decrement: 1 } },
            })
          ).count
        )
          throw new BusinessError("Stock changed; retry", 409);
        const unitCost =
          preferred.find((a) => a.unitId === u.id)?.unitCost ??
          u.unitCost ??
          u.lot.unitCost;
        cost += unitCost;
        await tx.stockAllocation.create({
          data: {
            saleId,
            saleLineId: line.id,
            lotId: u.lotId,
            unitId: u.id,
            quantity: 1,
            unitCost,
          },
        });
      }
      await tx.saleLine.update({
        where: { id: line.id },
        data: {
          unitIds: units.map((u) => u.id),
          identifiers: units.map((u) => ({
            serial: u.serial,
            imei: u.imei,
            imei2: u.imei2,
            batteryHealth: u.batteryHealth,
            grade: u.grade,
            color: u.color,
            storage: u.storage,
            importCountry: u.importCountry,
            receivedAt: u.receivedAt.toISOString(),
          })),
        },
      });
    } else {
      let left = line.quantity;
      for (const allocation of preferred) {
        if (!left) break;
        const quantity = Math.min(left, allocation.quantity);
        if (
          !(
            await tx.stockLot.updateMany({
              where: {
                id: allocation.lotId,
                productId: p.id,
                remaining: { gte: quantity },
              },
              data: { remaining: { decrement: quantity } },
            })
          ).count
        )
          throw new BusinessError(
            "Original stock allocation changed; reload the bill",
            409,
          );
        await tx.stockAllocation.create({
          data: {
            saleId,
            saleLineId: line.id,
            lotId: allocation.lotId,
            quantity,
            unitCost: allocation.unitCost,
          },
        });
        cost += quantity * allocation.unitCost;
        left -= quantity;
      }
      const lots = await tx.stockLot.findMany({
        where: { productId: p.id, remaining: { gt: 0 } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      for (const lot of lots) {
        if (!left) break;
        const quantity = Math.min(left, lot.remaining);
        if (
          !(
            await tx.stockLot.updateMany({
              where: { id: lot.id, remaining: { gte: quantity } },
              data: { remaining: { decrement: quantity } },
            })
          ).count
        )
          throw new BusinessError("Stock changed; retry", 409);
        cost += quantity * lot.unitCost;
        await tx.stockAllocation.create({
          data: {
            saleId,
            saleLineId: line.id,
            lotId: lot.id,
            quantity,
            unitCost: lot.unitCost,
          },
        });
        left -= quantity;
        if (!left) break;
      }
      if (left) throw new BusinessError(`${p.name}: insufficient stock`, 409);
    }
    await tx.stockMovement.create({
      data: {
        productId: p.id,
        actorId: actor.id,
        quantity: -line.quantity,
        reason: "SALE",
        reference: saleId,
      },
    });
  }
  if (!Number.isSafeInteger(cost) || cost > 2147483647)
    throw new BusinessError("Sale is too large; split into separate bills");
  await tx.sale.update({
    where: { id: saleId },
    data: {
      cost,
      status: "PAID",
      paidAt: options.paidAt ?? new Date(),
      allocationVerified: true,
      soldByName:
        options.soldByName ??
        (await tx.user.findUnique({ where: { id: actor.id } }))?.name ??
        actor.id,
    },
  });
  if (!options.correction)
    await event(
      tx,
      actor,
      "SALE_PAID",
      saleId,
      { number: sale.number, total: sale.total },
      sale.shopId,
    );
}
export async function createSale(actor: Actor, input: unknown) {
  const data = v.saleInput.parse(input);
  if (data.method !== "TRANSFER") data.reference = "";
  shopAccess(actor, data.shopId);
  if (
    data.paid &&
    (!data.method || (data.method === "TRANSFER" && !data.reference))
  )
    throw new BusinessError(
      "Choose payment method and record the bank transfer reference",
    );
  if (data.exchange && !data.paid)
    throw new BusinessError(
      "Exchange requires verified settlement before stock changes",
    );
  const requestHash = hash(data);
  const saleId = await atomic(async (tx) => {
    const prior = await tx.sale.findUnique({
      where: { operationId: data.operationId },
    });
    if (prior) {
      if (prior.requestHash !== requestHash || prior.shopId !== data.shopId)
        throw new BusinessError(
          "Billing reference reused with different details",
          409,
        );
      return prior.id;
    }
    const shop = await tx.shop.update({
      where: { id: data.shopId },
      data: { billSequence: { increment: 1 } },
    });
    const used = new Set<string>();
    const lines = [];
    for (const l of data.lines) {
      const unit = await tx.stockUnit.findUnique({
        where: { barcode: l.barcode },
        include: { product: true },
      });
      const p =
        unit?.product ??
        (await tx.product.findUnique({ where: { barcode: l.barcode } }));
      if (!p || p.deletedAt || p.shopId !== data.shopId)
        throw new BusinessError(`Barcode ${l.barcode} is not in this shop`);
      if (unit && used.has(unit.id))
        throw new BusinessError("This device is already on the bill");
      if (unit) used.add(unit.id);
      if (unit && (unit.sold || l.quantity !== 1))
        throw new BusinessError(
          "This device was sold, or its quantity is not one",
          409,
        );
      if (p.serialized && !unit)
        throw new BusinessError(
          "Select or scan the individual device to use its selling price",
        );
      const catalogPrice = unit?.sellingPrice ?? p.sellingPrice;
      if (unit && catalogPrice <= 0)
        throw new BusinessError(
          "An owner or admin must set this device's resale price in Inventory before billing",
          409,
        );
      const unitPrice = l.unitPrice ?? catalogPrice;
      if (l.batteryWarranty && p.category !== "Phones")
        throw new BusinessError("Battery warranty applies to phones only");
      lines.push({
        productId: p.id,
        name: [
          p.groupName || p.name,
          ...(unit ? [unit.color, unit.storage] : [p.color, p.storage]),
          p.condition,
        ]
          .filter(Boolean)
          .join(" · "),
        barcode: l.barcode,
        quantity: l.quantity,
        unitPrice,
        catalogPrice,
        warranty: l.warranty,
        batteryWarranty: l.batteryWarranty,
        condition: p.condition,
        identifiers: unit
          ? [
              {
                serial: unit.serial,
                imei: unit.imei,
                imei2: unit.imei2,
                batteryHealth: unit.batteryHealth,
                grade: unit.grade,
                color: unit.color,
                storage: unit.storage,
                importCountry: unit.importCountry,
                receivedAt: unit.receivedAt.toISOString(),
              },
            ]
          : [],
        unitIds: unit ? [unit.id] : [],
      });
    }
    const total = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
    if (!Number.isSafeInteger(total) || total > 2147483647 || total < 1)
      throw new BusinessError(
        "Bill total must be positive and within the supported amount",
      );
    let exchange: Prisma.InputJsonValue | undefined;
    if (data.exchange) {
      // Both receipt and outgoing allocation commit in this serializable transaction.
      const incoming = data.exchange;
      if (
        !lines.every((line) => line.unitIds.length === 1 && line.quantity === 1)
      )
        throw new BusinessError(
          "Exchange requires individually selected devices",
        );
      const outgoing = await tx.product.findMany({
        where: { id: { in: lines.map((line) => line.productId) } },
      });
      if (outgoing.some((p) => p.category !== "Phones"))
        throw new BusinessError("Choose a shop phone for this exchange");
      if (incoming.imei === incoming.imei2)
        throw new BusinessError("The two IMEIs must be different");
      const identifiers = [incoming.imei, incoming.imei2].filter(
        Boolean,
      ) as string[];
      if (
        await tx.stockUnit.count({
          where: {
            sold: false,
            OR: [
              { imei: { in: identifiers } },
              { imei2: { in: identifiers } },
              { serial: { in: identifiers } },
            ],
          },
        })
      )
        throw new BusinessError(
          "The customer phone is already available in shop stock; check its IMEI",
          409,
        );
      // The customer phone is an immutable bill detail, never an inventory receipt.
      exchange = json({
        kind: "BILL_ONLY",
        name: incoming.name,
        brand: incoming.brand,
        imei: incoming.imei,
        imei2: incoming.imei2,
        color: incoming.color,
        storage: incoming.storage,
        grade: incoming.grade,
        osVersion: normalizeDeviceOs(
          { name: incoming.name, brand: incoming.brand, category: "Phones" },
          incoming.osVersion,
        ),
        batteryHealth: incoming.batteryHealth,
        importCountry: incoming.importCountry,
        value: incoming.value,
        balance: total - incoming.value,
        notes: incoming.notes,
      });
    }
    const sale = await tx.sale.create({
      data: {
        ...(exchange ? { exchange } : {}),
        shopId: shop.id,
        number: `${shop.id.toUpperCase()}-${String(shop.billSequence).padStart(7, "0")}`,
        operationId: data.operationId,
        requestHash,
        actorId: actor.id,
        customerAddress: data.customerAddress,
        workerName:
          (await tx.user.findUnique({ where: { id: actor.id } }))?.name ??
          actor.id,
        customer: data.customer,
        phone: data.phone,
        total,
        paymentMethod: data.paid ? data.method : null,
        paymentReference:
          data.paid && data.method === "TRANSFER" ? data.reference : "",
        termsSnapshot: shop.billTerms || DEFAULT_MOBILE_TERMS,
        shopSnapshot: json({
          name: "Dences Computers & Mobile",
          address: shop.address,
          phone: shop.phone,
        }),
        lines: { create: lines },
      },
    });
    await event(
      tx,
      actor,
      "BILL_CREATED",
      sale.id,
      { number: sale.number, lines },
      shop.id,
    );
    if (data.paid) await allocate(tx, actor, sale.id);
    if (exchange)
      await event(tx, actor, "PHONE_EXCHANGED", sale.id, exchange, shop.id);
    return sale.id;
  });
  return getSale(actor, saleId);
}
export async function paySale(actor: Actor, saleId: string, input: unknown) {
  const data = v.paymentInput.parse(input);
  if (data.method !== "TRANSFER") data.reference = "";
  if (data.method === "TRANSFER" && !data.reference)
    throw new BusinessError("Payment reference is required");
  await atomic(async (tx) => {
    const sale = await tx.sale.findUniqueOrThrow({ where: { id: saleId } });
    shopAccess(actor, sale.shopId);
    if (sale.status === "PAID") {
      if (
        sale.paymentMethod !== data.method ||
        sale.paymentReference !== data.reference
      )
        throw new BusinessError(
          "Bill already paid with different details",
          409,
        );
      return;
    }
    if (sale.status !== "UNPAID")
      throw new BusinessError("Only unpaid bills can receive payment", 409);
    await tx.sale.update({
      where: { id: saleId },
      data: { paymentMethod: data.method, paymentReference: data.reference },
    });
    await allocate(tx, actor, saleId);
  });
  return getSale(actor, saleId);
}
export async function getSale(actor: Actor, saleId: string) {
  const sale = await database().sale.findUniqueOrThrow({
    where: { id: saleId },
    include: { lines: true },
  });
  shopAccess(actor, sale.shopId);
  const { cost, requestHash: _hash, ...safe } = sale;
  const canEdit = !sale.exchange && ["owner", "admin"].includes(actor.role);
  const revisions = canEdit
    ? await database().saleRevision.findMany({
        where: { saleId },
        select: {
          version: true,
          actorName: true,
          reason: true,
          createdAt: true,
        },
        orderBy: { version: "desc" },
      })
    : undefined;
  const snapshotPhone = (sale.shopSnapshot as { phone?: string }).phone;
  const billPhone =
    snapshotPhone ||
    (
      await database().shop.findUniqueOrThrow({
        where: { id: sale.shopId },
        select: { phone: true },
      })
    ).phone;
  return {
    ...safe,
    billPhone,
    canEdit,
    ...(canEdit ? { revisions } : {}),
    ...(["owner", "admin"].includes(actor.role)
      ? { cost, ...saleEarnings(sale) }
      : {}),
  };
}
export async function sales(actor: Actor, shopId: string) {
  shopAccess(actor, shopId);
  const rows = await database().sale.findMany({
    where: { shopId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      number: true,
      status: true,
      total: true,
      customer: true,
      createdAt: true,
      paymentMethod: true,
    },
  });
  return rows;
}
export async function soldItems(
  actor: Actor,
  shopId: string,
  offset = 0,
  query = "",
) {
  shopAccess(actor, shopId);
  if (!Number.isSafeInteger(offset) || offset < 0)
    throw new BusinessError("Invalid sold-items page");
  const search = query.trim();
  if (search.length > 200)
    throw new BusinessError("Search must be 200 characters or fewer");
  const db = database();
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const matches = search
    ? await db.$queryRaw<{ id: string }[]>`
    SELECT l.id FROM "SaleLine" l JOIN "Sale" s ON s.id = l."saleId"
    WHERE s."shopId" = ${shopId} AND s.status = 'PAID'
      AND concat_ws(' ', l.name, l.barcode, s.number, s.customer, s.phone, s."soldByName", l.identifiers::text) ILIKE ${pattern}
    ORDER BY s."paidAt" DESC, l.id DESC LIMIT 101 OFFSET ${offset}
  `
    : null;
  const rows = await db.saleLine.findMany({
    where: {
      sale: { shopId, status: "PAID" },
      ...(matches ? { id: { in: matches.map((row) => row.id) } } : {}),
    },
    orderBy: [{ sale: { paidAt: "desc" } }, { id: "desc" }],
    skip: matches ? 0 : offset,
    take: 101,
    select: {
      id: true,
      name: true,
      barcode: true,
      quantity: true,
      unitPrice: true,
      identifiers: true,
      sale: {
        select: {
          id: true,
          number: true,
          customer: true,
          paidAt: true,
          soldByName: true,
        },
      },
    },
  });
  return { items: rows.slice(0, 100), hasMore: rows.length > 100 };
}
export function reportStart(period: string, now = new Date()) {
  if (!["all", "day", "week", "month", "year"].includes(period))
    throw new BusinessError("Choose a valid report period");
  if (period === "all") return undefined;
  const colombo = new Date(now.getTime() + 330 * 60000);
  if (period === "year") colombo.setUTCMonth(0, 1);
  if (period === "month") colombo.setUTCDate(1);
  if (period === "week")
    colombo.setUTCDate(colombo.getUTCDate() - ((colombo.getUTCDay() + 6) % 7));
  colombo.setUTCHours(0, 0, 0, 0);
  return new Date(colombo.getTime() - 330 * 60000);
}
export async function finances(actor: Actor, shopId: string, period = "all") {
  manager(actor);
  shopAccess(actor, shopId);
  const db = database();
  const start = reportStart(period);
  const range = start ? { gte: start } : undefined;
  const [paid, expenses, salaries, employees, payments] = await Promise.all([
    db.sale.findMany({
      where: { shopId, status: "PAID", paidAt: range },
      select: { total: true, cost: true, exchange: true },
    }),
    db.expense.findMany({
      where: { shopId, createdAt: range },
      orderBy: { createdAt: "desc" },
    }),
    db.salaryPayment.aggregate({
      where: { employee: { shopId }, createdAt: range },
      _sum: { amount: true },
    }),
    db.employee.findMany({ where: { shopId }, orderBy: { name: "asc" } }),
    db.salaryPayment.findMany({
      where: { employee: { shopId }, createdAt: range },
      include: { employee: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const revenue = paid.reduce((sum, s) => sum + s.total, 0),
    cost = paid.reduce((sum, s) => sum + s.cost, 0),
    exchangeCollected = paid.reduce(
      (sum, s) => sum + exchangeBalance(s.exchange),
      0,
    ),
    expenseTotal = expenses.reduce((s, e) => s + e.amount, 0),
    salaryTotal = salaries._sum.amount ?? 0;
  return {
    revenue,
    cost,
    phoneMargin: revenue - cost,
    exchangeCollected,
    cashCollected: paid.reduce(
      (sum, s) =>
        sum +
        (s.exchange
          ? s.total - Number((s.exchange as { value: number }).value)
          : s.total),
      0,
    ),
    grossProfit: revenue - cost + exchangeCollected,
    expenseTotal,
    salaryTotal,
    netProfit: revenue - cost + exchangeCollected - expenseTotal - salaryTotal,
    paidBills: paid.length,
    expenses,
    employees,
    payments,
  };
}
export async function addEmployee(actor: Actor, input: unknown) {
  manager(actor);
  const data = v.employeeInput.parse(input);
  shopAccess(actor, data.shopId);
  return atomic(async (tx) => {
    const user = await tx.user.findUniqueOrThrow({
      where: { id: data.userId },
    });
    if (user.role !== "worker" || user.shopId !== data.shopId)
      throw new BusinessError("Select an employee account in this shop");
    if (data.legacyEmployeeId) {
      const legacy = await tx.employee.findUniqueOrThrow({
        where: { id: data.legacyEmployeeId },
      });
      if (legacy.userId || legacy.shopId !== data.shopId)
        throw new BusinessError(
          "Choose an unlinked earlier salary record in this shop",
        );
      const current = await tx.employee.findUnique({
        where: { userId: user.id },
      });
      if (current) {
        if (
          current.monthlySalary !== 0 ||
          (await tx.salaryPayment.count({ where: { employeeId: current.id } }))
        )
          throw new BusinessError(
            "This employee already has an active salary record; its payment history must be retained",
          );
        await tx.employee.delete({ where: { id: current.id } });
      }
      await tx.employee.update({
        where: { id: legacy.id },
        data: { userId: user.id, name: user.name },
      });
    }
    const row = await tx.employee.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        shopId: data.shopId,
        name: user.name,
        monthlySalary: data.monthlySalary,
      },
      update: { name: user.name, monthlySalary: data.monthlySalary },
    });
    await event(tx, actor, "EMPLOYEE_SALARY_UPDATED", row.id, {
      userId: user.id,
      monthlySalary: data.monthlySalary,
    });
    return row;
  });
}
export async function paySalary(actor: Actor, input: unknown) {
  manager(actor);
  const data = v.salaryInput.parse(input);
  if (data.method === "TRANSFER" && !data.reference)
    throw new BusinessError("Payment reference is required");
  return atomic(async (tx) => {
    const employee = await tx.employee.findUniqueOrThrow({
      where: { id: data.employeeId },
    });
    shopAccess(actor, employee.shopId);
    const prior = await tx.salaryPayment.findUnique({
      where: { operationId: data.operationId },
    });
    if (prior) {
      if (
        prior.employeeId !== data.employeeId ||
        prior.period !== data.period ||
        prior.amount !== data.amount ||
        prior.method !== data.method ||
        prior.reference !== data.reference
      )
        throw new BusinessError("Salary payment reference reused", 409);
      return prior;
    }
    const row = await tx.salaryPayment.create({
      data: { ...data, actorId: actor.id },
    });
    await event(tx, actor, "SALARY_PAID", row.id, data, employee.shopId);
    return row;
  });
}
export async function addExpense(actor: Actor, input: unknown) {
  manager(actor);
  const data = v.expenseInput.parse(input);
  shopAccess(actor, data.shopId);
  return atomic(async (tx) => {
    const prior = await tx.expense.findUnique({
      where: { operationId: data.operationId },
    });
    if (prior) {
      if (
        prior.title !== data.title ||
        prior.description !== data.description ||
        prior.amount !== data.amount ||
        prior.shopId !== data.shopId ||
        prior.method !== data.method ||
        prior.reference !== data.reference
      )
        throw new BusinessError("Expense reference reused", 409);
      return prior;
    }
    const row = await tx.expense.create({
      data: { ...data, actorId: actor.id },
    });
    await event(tx, actor, "EXPENSE_ADDED", row.id, data, data.shopId);
    return row;
  });
}
export async function saveShop(actor: Actor, input: unknown) {
  manager(actor);
  const data = v.shopInput.parse(input);
  return atomic(async (tx) => {
    const row = await tx.shop.update({ where: { id: data.id }, data });
    await event(tx, actor, "SHOP_UPDATED", row.id, data);
    return row;
  });
}
export async function createStaff(actor: Actor, input: unknown) {
  manager(actor);
  const data = v.staffInput.parse(input);
  if (actor.role !== "admin" && data.role !== "worker")
    throw new BusinessError("Only admin can create owner/admin accounts", 403);
  if (data.role === "worker" && !data.shopId)
    throw new BusinessError("Assign a shop to the worker");
  const password = await hashPassword(data.password);
  return atomic(async (tx) => {
    if (
      data.shopId &&
      !(await tx.shop.findUnique({ where: { id: data.shopId } }))
    )
      throw new BusinessError("Shop not found", 404);
    const id = randomUUID();
    const user = await tx.user.create({
      data: {
        id,
        name: data.name,
        email: data.email.toLowerCase(),
        role: data.role,
        shopId: data.shopId,
        emailVerified: true,
        accounts: {
          create: {
            id: randomUUID(),
            accountId: id,
            providerId: "credential",
            password,
          },
        },
      },
      select: { id: true, name: true, email: true, role: true, shopId: true },
    });
    if (data.role === "worker" && data.shopId)
      await tx.employee.create({
        data: {
          userId: id,
          name: data.name,
          shopId: data.shopId,
          monthlySalary: 0,
        },
      });
    await event(tx, actor, "STAFF_CREATED", id, {
      email: user.email,
      role: user.role,
      shopId: user.shopId,
    });
    return user;
  });
}

export async function deleteStaff(
  actor: Actor,
  userId: string,
  input: unknown,
) {
  if (actor.role !== "admin")
    throw new BusinessError("Only admin can delete accounts", 403);
  if (actor.id === userId)
    throw new BusinessError("You cannot delete your own account", 403);
  if (
    !input ||
    typeof input !== "object" ||
    !("confirmation" in input) ||
    input.confirmation !== "DELETE ACCOUNT"
  )
    throw new BusinessError("Confirm account deletion");
  return atomic(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: userId } });
    if (!target) return { ok: true };
    await tx.employee.updateMany({
      where: { userId },
      data: { active: false },
    });
    // Auth sessions/accounts cascade; employee salary history is retained with
    // its original name and a nullable user link. Issued bills retain snapshots.
    await tx.user.delete({ where: { id: userId } });
    await event(tx, actor, "STAFF_DELETED", userId, {
      name: target.name,
      email: target.email,
      role: target.role,
      shopId: target.shopId,
    });
    return { ok: true };
  });
}
