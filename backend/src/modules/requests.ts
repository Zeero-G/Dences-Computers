import { stockPriceRange } from "../lib/stock-price.ts";
import { createHash, randomUUID } from "node:crypto";
import { database } from "../lib/db.ts";
import { BusinessError, shopAccess, type Actor } from "../lib/policy.ts";
import { requestInput } from "../lib/validation.ts";
import { atomic } from "./business.ts";
import type { Prisma } from "../generated/prisma/client.ts";
export function validateEvidence(bytes: Buffer, type: string) {
  if (!bytes.length || bytes.length > 5 * 1024 * 1024)
    throw new BusinessError("Receipt must be between 1 byte and 5 MB");
  const signatures: Record<string, boolean> = {
    "image/png": bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/jpeg": bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
    "image/webp":
      bytes.subarray(0, 4).toString() === "RIFF" &&
      bytes.subarray(8, 12).toString() === "WEBP",
    "application/pdf": bytes.subarray(0, 5).toString() === "%PDF-",
  };
  if (!signatures[type])
    throw new BusinessError(
      "Receipt content must match a PNG, JPEG, WebP or PDF file",
    );
}
export async function submitRequest(
  input: unknown,
  file?: { bytes: Buffer; type: string; name: string },
) {
  const data = requestInput.parse(input);
  if (file) validateEvidence(file.bytes, file.type);
  const requestHash = createHash("sha256")
    .update(JSON.stringify(data))
    .update(file?.bytes ?? Buffer.alloc(0))
    .digest("hex");
  return atomic(async (tx) => {
    const prior = await tx.customerRequest.findUnique({
      where: { operationId: data.operationId },
    });
    if (prior) {
      if (prior.requestHash !== requestHash)
        throw new BusinessError(
          "Request reference already used with different details",
          409,
        );
      return { number: prior.number, id: prior.id };
    }
    const lines = [];
    const seen = new Set<string>();
    for (const l of data.lines) {
      if (seen.has(l.id)) throw new BusinessError("Duplicate item in request");
      seen.add(l.id);
      const p = await tx.product.findUnique({
        where: { id: l.id },
        include: {
          units: { where: { sold: false }, select: { sellingPrice: true } },
        },
      });
      if (!p?.published || p.deletedAt || stockPriceRange(p).sellingPrice <= 0)
        throw new BusinessError("A selected product is no longer available");
      lines.push({
        productId: p.id,
        shopId: p.shopId,
        name: p.groupName
          ? [p.groupName, p.color, p.storage, p.condition]
              .filter(Boolean)
              .join(" · ")
          : p.name,
        quantity: l.quantity,
        unitPrice: stockPriceRange(p).sellingPrice,
      });
    }
    const number = `REQ-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
    const row = await tx.customerRequest.create({
      data: {
        ...data,
        requestHash,
        number,
        lines: lines as Prisma.InputJsonValue,
        ...(file
          ? {
              evidence: new Uint8Array(file.bytes),
              evidenceType: file.type,
              evidenceName: file.name.replace(/[^\w. -]/g, "_").slice(0, 100),
            }
          : {}),
      },
    });
    return { number: row.number, id: row.id };
  });
}
export async function requests(actor: Actor, shopId: string) {
  shopAccess(actor, shopId);
  const rows = await database().customerRequest.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      number: true,
      kind: true,
      name: true,
      phone: true,
      email: true,
      address: true,
      delivery: true,
      message: true,
      paymentReference: true,
      status: true,
      saleId: true,
      lines: true,
      createdAt: true,
      evidenceType: true,
    },
  });
  return rows.filter((r) => {
    const lines = r.lines as { shopId: string }[];
    return !lines.length || lines.some((l) => l.shopId === shopId);
  });
}
export async function requestEvidence(actor: Actor, id: string) {
  if (!["worker", "owner", "admin"].includes(actor.role))
    throw new BusinessError("Staff access required", 403);
  const row = await database().customerRequest.findUniqueOrThrow({
    where: { id },
  });
  const lines = row.lines as { shopId: string }[];
  if (
    actor.role === "worker" &&
    lines.length &&
    !lines.some((l) => l.shopId === actor.shopId)
  )
    throw new BusinessError("Receipt is outside your shop", 403);
  if (!row.evidence) throw new BusinessError("No receipt attached", 404);
  await database().auditEvent.create({
    data: {
      actorId: actor.id,
      action: "EVIDENCE_DOWNLOADED",
      entityId: id,
      details: {},
    },
  });
  return {
    bytes: row.evidence,
    name: row.evidenceName ?? "receipt",
    type: row.evidenceType,
  };
}
export async function updateRequest(actor: Actor, id: string, input: unknown) {
  const { z } = await import("zod");
  const data = z
    .object({
      status: z.enum([
        "NEW",
        "QUOTED",
        "AWAITING_PAYMENT",
        "ACCEPTED",
        "PREPARING",
        "DISPATCHED",
        "COMPLETED",
        "REJECTED",
      ]),
      saleId: z.string().max(100).optional(),
    })
    .parse(input);
  return atomic(async (tx) => {
    const row = await tx.customerRequest.findUniqueOrThrow({ where: { id } });
    const lines = row.lines as {
      shopId: string;
      productId: string;
      quantity: number;
    }[];
    if (
      actor.role === "worker" &&
      lines.length &&
      !lines.every((l) => l.shopId === actor.shopId)
    )
      throw new BusinessError(
        "A manager must handle requests across both shops",
        403,
      );
    if (
      ["ACCEPTED", "PREPARING", "DISPATCHED", "COMPLETED"].includes(data.status)
    ) {
      const sale = await tx.sale.findUnique({
        where: { id: data.saleId ?? row.saleId ?? "missing" },
        include: { lines: true },
      });
      if (!sale || sale.status !== "PAID")
        throw new BusinessError(
          "Link a fully paid bill before accepting or dispatching an order",
        );
      shopAccess(actor, sale.shopId);
      if (
        !lines.length ||
        !lines.every(
          (l) =>
            sale.lines
              .filter((s) => s.productId === l.productId)
              .reduce((s, l) => s + l.quantity, 0) >= l.quantity,
        )
      )
        throw new BusinessError(
          "The linked bill does not cover the requested items",
        );
      if (
        await tx.customerRequest.findFirst({
          where: { saleId: sale.id, id: { not: id } },
        })
      )
        throw new BusinessError(
          "Bill is already linked to another request",
          409,
        );
    }
    const updated = await tx.customerRequest.update({
      where: { id },
      data: {
        status: data.status,
        ...(data.saleId ? { saleId: data.saleId } : {}),
      },
      select: { id: true, status: true, saleId: true },
    });
    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "REQUEST_UPDATED",
        entityId: id,
        details: data,
      },
    });
    return updated;
  });
}
