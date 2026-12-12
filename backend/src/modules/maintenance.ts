import { z } from "zod";
import { atomic } from "./business.ts";
import { BusinessError, type Actor } from "../lib/policy.ts";
import { operationId } from "../lib/validation.ts";

export async function clearBusinessData(actor: Actor, input: unknown) {
  if (actor.role !== "admin")
    throw new BusinessError("Admin access required", 403);
  const data = z
    .object({
      confirmation: z.literal("CLEAR BUSINESS DATA"),
      operationId,
    })
    .parse(input);
  return atomic(async (tx) => {
    // Block business writers for the whole reset; delete and audit commit together.
    // Keep auth, shops, receipt sequences and existing activity history intact.
    await tx.$executeRaw`LOCK TABLE "StockAllocation", "SaleRevision", "Shop", "Product", "StockLot", "StockUnit", "StockMovement", "Sale", "SaleLine", "CustomerRequest", "Employee", "SalaryPayment", "Expense", "ProductImage", "AuditEvent", "OutboxEvent" IN ACCESS EXCLUSIVE MODE`;
    const prior = await tx.auditEvent.findFirst({
      where: { action: "BUSINESS_DATA_CLEARED", entityId: data.operationId },
    });
    if (prior) return { ok: true, alreadyCleared: true };
    const cleared = {
      requests: (await tx.customerRequest.deleteMany()).count,
      saleLines: (await tx.saleLine.deleteMany()).count,
      bills: (await tx.sale.deleteMany()).count,
      devices: (await tx.stockUnit.deleteMany()).count,
      stockMovements: (await tx.stockMovement.deleteMany()).count,
      stockLots: (await tx.stockLot.deleteMany()).count,
      products: (await tx.product.deleteMany()).count,
      productImages: (await tx.productImage.deleteMany()).count,
      salaryPayments: (await tx.salaryPayment.deleteMany()).count,
      payrollProfiles: (await tx.employee.deleteMany()).count,
      expenses: (await tx.expense.deleteMany()).count,
      pendingEvents: (await tx.outboxEvent.deleteMany()).count,
    };
    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "BUSINESS_DATA_CLEARED",
        entityId: data.operationId,
        details: { cleared, scope: "all shops" },
      },
    });
    for (const shop of await tx.shop.findMany({ select: { id: true } }))
      await tx.outboxEvent.create({
        data: {
          shopId: shop.id,
          kind: "BUSINESS_DATA_CLEARED",
          entityId: data.operationId,
          payload: { scope: "all shops" },
        },
      });
    return { ok: true, alreadyCleared: false };
  });
}
