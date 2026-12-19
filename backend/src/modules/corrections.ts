import { createHash } from "node:crypto";
import { database } from "../lib/db.ts";
import {
  BusinessError,
  manager,
  shopAccess,
  type Actor,
} from "../lib/policy.ts";
import * as v from "../lib/validation.ts";
import {
  atomic,
  allocate,
  getSale,
  type PreferredAllocation,
} from "./business.ts";
import type { Prisma } from "../generated/prisma/client.ts";
const json = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
type Tx = Prisma.TransactionClient;
async function prior(
  tx: Tx,
  actor: Actor,
  operationId: string,
  entityId: string,
  requestHash: string,
) {
  const event = await tx.auditEvent.findUnique({
    where: { id: `correction:${operationId}` },
  });
  if (!event) return false;
  if (
    event.entityId !== entityId ||
    event.actorId !== actor.id ||
    (event.details as { requestHash?: string }).requestHash !== requestHash
  )
    throw new BusinessError(
      "Correction reference reused with different details",
      409,
    );
  return true;
}
async function record(
  tx: Tx,
  actor: Actor,
  shopId: string,
  entityId: string,
  action: string,
  data: { operationId: string; reason: string },
  before: unknown,
  after: unknown,
  requestHash: string,
) {
  const actorName =
    (
      await tx.user.findUnique({
        where: { id: actor.id },
        select: { name: true },
      })
    )?.name ?? actor.id;
  const details = json({
    reason: data.reason,
    requestHash,
    actorName,
    before,
    after,
  });
  const event = await tx.auditEvent.create({
    data: {
      id: `correction:${data.operationId}`,
      actorId: actor.id,
      action,
      entityId,
      details,
    },
  });
  await tx.outboxEvent.create({
    data: {
      shopId,
      kind: action,
      entityId,
      payload: json({
        auditId: event.id,
        version: (after as { version?: number }).version,
      }),
    },
  });
}
function payment<T extends { method: string; reference: string }>(data: T) {
  if (data.method !== "TRANSFER") data.reference = "";
  if (data.method === "TRANSFER" && !data.reference)
    throw new BusinessError("Payment reference is required");
  return data;
}
export async function correctExpense(
  actor: Actor,
  expenseId: string,
  input: unknown,
) {
  manager(actor);
  const data = payment(v.expenseCorrectionInput.parse(input));
  const requestHash = hash(data);
  return atomic(async (tx) => {
    const before = await tx.expense.findUniqueOrThrow({
      where: { id: expenseId },
    });
    shopAccess(actor, before.shopId);
    if (await prior(tx, actor, data.operationId, expenseId, requestHash))
      return before;
    if (before.version !== data.version)
      throw new BusinessError(
        "This expense changed. Reload before editing",
        409,
      );
    const { operationId: _op, version: _v, reason: _r, ...fields } = data;
    if (
      Object.entries(fields).every(
        ([key, value]) => before[key as keyof typeof before] === value,
      )
    )
      throw new BusinessError("Change at least one expense field");
    const after = await tx.expense.update({
      where: { id: expenseId, version: data.version },
      data: { ...fields, version: { increment: 1 } },
    });
    await record(
      tx,
      actor,
      before.shopId,
      expenseId,
      "EXPENSE_CORRECTED",
      data,
      before,
      after,
      requestHash,
    );
    return after;
  });
}
export async function correctSalary(
  actor: Actor,
  paymentId: string,
  input: unknown,
) {
  manager(actor);
  const data = payment(v.salaryCorrectionInput.parse(input));
  const requestHash = hash(data);
  return atomic(async (tx) => {
    const before = await tx.salaryPayment.findUniqueOrThrow({
      where: { id: paymentId },
      include: { employee: { select: { shopId: true, name: true } } },
    });
    shopAccess(actor, before.employee.shopId);
    if (await prior(tx, actor, data.operationId, paymentId, requestHash))
      return before;
    if (before.version !== data.version)
      throw new BusinessError(
        "This salary payment changed. Reload before editing",
        409,
      );
    const employee = await tx.employee.findUniqueOrThrow({
      where: { id: data.employeeId },
      include: { user: { select: { role: true } } },
    });
    if (
      employee.shopId !== before.employee.shopId ||
      (employee.id !== before.employeeId &&
        (!employee.active || employee.user?.role !== "worker"))
    )
      throw new BusinessError("Choose a worker in this shop");
    const { operationId: _op, version: _v, reason: _r, ...fields } = data;
    if (
      Object.entries(fields).every(
        ([key, value]) => before[key as keyof typeof before] === value,
      )
    )
      throw new BusinessError("Change at least one salary field");
    const after = await tx.salaryPayment.update({
      where: { id: paymentId, version: data.version },
      data: { ...fields, version: { increment: 1 } },
      include: { employee: { select: { name: true } } },
    });
    await record(
      tx,
      actor,
      employee.shopId,
      paymentId,
      "SALARY_CORRECTED",
      data,
      before,
      after,
      requestHash,
    );
    return after;
  });
}
export async function correctBill(
  actor: Actor,
  saleId: string,
  input: unknown,
) {
  manager(actor);
  const data = payment(v.billCorrectionInput.parse(input));
  const requestHash = hash(data);
  await atomic(async (tx) => {
    const before = await tx.sale.findUniqueOrThrow({
      where: { id: saleId },
      include: {
        lines: {
          include: {
            allocations: {
              orderBy: [
                { lot: { createdAt: "asc" } },
                { lotId: "asc" },
                { id: "asc" },
              ],
            },
          },
        },
      },
    });
    shopAccess(actor, before.shopId);
    if (before.exchange)
      throw new BusinessError(
        "Exchange bills are final records and cannot be edited here",
        409,
      );

    if (await prior(tx, actor, data.operationId, saleId, requestHash)) return;
    if (before.version !== data.version)
      throw new BusinessError("This bill changed. Reload before editing", 409);
    if (!["PAID", "UNPAID"].includes(before.status))
      throw new BusinessError("This bill cannot be corrected", 409);
    const seen = new Set<string>();
    const preferred = new Map<string, PreferredAllocation[]>();
    const lines: Prisma.SaleLineUncheckedCreateWithoutSaleInput[] = [];
    for (const row of data.lines) {
      const old = row.originalId
        ? before.lines.find((line) => line.id === row.originalId)
        : undefined;
      if (row.originalId && (!old || seen.has(row.originalId)))
        throw new BusinessError("Invalid original bill line");
      if (row.originalId) seen.add(row.originalId);
      if (old?.barcode === row.barcode) {
        if (
          row.batteryWarranty &&
          (
            await tx.product.findUnique({
              where: { id: old.productId },
              select: { category: true },
            })
          )?.category !== "Phones"
        )
          throw new BusinessError("Battery warranty applies to phones only");
        const { allocations, saleId: _sale, ...snapshot } = old;
        lines.push({
          ...snapshot,
          unitIds: snapshot.unitIds as Prisma.InputJsonValue,
          identifiers: snapshot.identifiers as Prisma.InputJsonValue,
          quantity: row.quantity,
          unitPrice: row.unitPrice,
          warranty: row.warranty,
          batteryWarranty: row.batteryWarranty ?? old.batteryWarranty,
        });
        preferred.set(old.id, allocations);
        continue;
      }
      const unit = await tx.stockUnit.findUnique({
        where: { barcode: row.barcode },
        include: { product: true },
      });
      const product =
        unit?.product ??
        (await tx.product.findUnique({ where: { barcode: row.barcode } }));
      if (!product || product.shopId !== before.shopId || product.deletedAt)
        throw new BusinessError("Select an active item in this shop");
      if (row.batteryWarranty && product.category !== "Phones")
        throw new BusinessError("Battery warranty applies to phones only");
      if (product.serialized && !unit)
        throw new BusinessError("Select the individual device");
      if (unit && (row.quantity !== 1 || (unit.sold && unit.saleId !== saleId)))
        throw new BusinessError(
          "Device is already sold or quantity is not one",
          409,
        );
      lines.push({
        ...(old ? { id: old.id } : {}),
        productId: product.id,
        name: [
          product.groupName || product.name,
          ...(unit
            ? [unit.color, unit.storage]
            : [product.color, product.storage]),
          product.condition,
        ]
          .filter(Boolean)
          .join(" · "),
        barcode: row.barcode,
        quantity: row.quantity,
        unitPrice: row.unitPrice,
        catalogPrice: unit?.sellingPrice ?? product.sellingPrice,
        condition: product.condition,
        warranty: row.warranty,
        batteryWarranty: row.batteryWarranty ?? "",
        unitIds: unit ? [unit.id] : [],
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
      });
    }
    const selectedUnits = lines.flatMap((line) => line.unitIds as string[]);
    if (new Set(selectedUnits).size !== selectedUnits.length)
      throw new BusinessError("A device can appear only once on a bill");
    for (const line of lines)
      if (
        (line.unitIds as string[]).length &&
        line.quantity !== (line.unitIds as string[]).length
      )
        throw new BusinessError("Individual device quantity must remain one");
    const total = lines.reduce(
      (sum, line) => sum + line.quantity * line.unitPrice,
      0,
    );
    if (!Number.isSafeInteger(total) || total < 1 || total > 2147483647)
      throw new BusinessError(
        "Bill total must be positive and within the supported amount",
      );
    if (
      before.status === "PAID" &&
      total !== before.total &&
      !data.paymentVerified
    )
      throw new BusinessError(
        "Verify any additional payment or refund before changing a paid total",
      );
    const stockChanged =
      before.lines.length !== lines.length ||
      lines.some((line) => {
        const old = before.lines.find((old) => old.id === line.id);
        return (
          !old || old.barcode !== line.barcode || old.quantity !== line.quantity
        );
      });
    if (before.status === "PAID" && stockChanged) {
      if (
        !before.paidAt ||
        !before.allocationVerified ||
        before.lines.some(
          (line) =>
            line.allocations.reduce((sum, a) => sum + a.quantity, 0) !==
            line.quantity,
        ) ||
        before.lines
          .flatMap((line) => line.allocations)
          .reduce((sum, a) => sum + a.quantity * a.unitCost, 0) !== before.cost
      )
        throw new BusinessError(
          "Original stock allocations need review before changing items on this older bill",
          409,
        );
      for (const allocation of before.lines
        .flatMap((line) => line.allocations)
        .sort((a, b) => a.lotId.localeCompare(b.lotId))) {
        if (
          allocation.unitId &&
          !(
            await tx.stockUnit.updateMany({
              where: { id: allocation.unitId, sold: true, saleId },
              data: { sold: false, saleId: null, soldAt: null },
            })
          ).count
        )
          throw new BusinessError(
            "Original device allocation changed; reload the bill",
            409,
          );
        const lot = await tx.stockLot.findUniqueOrThrow({
          where: { id: allocation.lotId },
        });
        if (lot.remaining + allocation.quantity > lot.quantity)
          throw new BusinessError("Original stock balance needs review", 409);
        await tx.stockLot.update({
          where: { id: lot.id },
          data: { remaining: { increment: allocation.quantity } },
        });
      }
      for (const line of before.lines)
        await tx.stockMovement.create({
          data: {
            productId: line.productId,
            actorId: actor.id,
            quantity: line.quantity,
            reason: "BILL_CORRECTION_RETURN",
            reference: saleId,
          },
        });
    }
    const actorName =
      (
        await tx.user.findUnique({
          where: { id: actor.id },
          select: { name: true },
        })
      )?.name ?? actor.id;
    await tx.saleRevision.create({
      data: {
        saleId,
        version: before.version,
        snapshot: json(before),
        actorId: actor.id,
        actorName,
        reason: data.reason,
        operationId: data.operationId,
      },
    });
    if (stockChanged || before.status === "UNPAID") {
      await tx.saleLine.deleteMany({ where: { saleId } });
      for (const line of lines)
        await tx.saleLine.create({ data: { ...line, saleId } });
    } else {
      for (const line of lines)
        await tx.saleLine.update({
          where: { id: line.id as string },
          data: {
            unitPrice: line.unitPrice,
            warranty: line.warranty,
            batteryWarranty: line.batteryWarranty,
          },
        });
    }
    await tx.sale.update({
      where: { id: saleId, version: data.version },
      data: {
        customer: data.customer,
        customerAddress: data.customerAddress,
        phone: data.phone,
        total,
        paymentMethod: before.status === "PAID" ? data.method : null,
        paymentReference:
          before.status === "PAID" && data.method === "TRANSFER"
            ? data.reference
            : "",
        version: { increment: 1 },
      },
    });
    if (before.status === "PAID" && stockChanged)
      await allocate(tx, actor, saleId, {
        paidAt: before.paidAt!,
        soldByName: before.soldByName,
        preferred,
        correction: true,
      });
    const after = await tx.sale.findUniqueOrThrow({
      where: { id: saleId },
      include: { lines: true },
    });
    await record(
      tx,
      actor,
      before.shopId,
      saleId,
      "BILL_CORRECTED",
      data,
      {
        ...before,
        lines: before.lines.map(({ allocations: _a, ...line }) => line),
      },
      after,
      requestHash,
    );
  });
  return getSale(actor, saleId);
}
