import { createHash } from "node:crypto";
import { z } from "zod";
import { atomic, receiveStock } from "./business.ts";
import {
  BusinessError,
  manager,
  shopAccess,
  type Actor,
} from "../lib/policy.ts";
import { operationId, stockInput } from "../lib/validation.ts";

// One transaction for the selected rows; a lost response cannot duplicate receipts.
export async function quickStock(actor: Actor, input: unknown) {
  manager(actor);
  const data = z
    .object({
      shopId: z.string().min(1).max(100),
      operationId,
      rows: z
        .array(
          stockInput.extend({ warranty: z.string().trim().min(1).max(500) }),
        )
        .min(1)
        .max(50),
    })
    .parse(input);
  shopAccess(actor, data.shopId);
  if (new Set(data.rows.map((r) => r.productId)).size !== data.rows.length)
    throw new BusinessError("Select each product only once");
  const requestHash = createHash("sha256")
    .update(JSON.stringify(data))
    .digest("hex");
  return atomic(async (tx) => {
    const prior = await tx.auditEvent.findFirst({
      where: { action: "QUICK_STOCK_RECEIVED", entityId: data.operationId },
    });
    if (prior) {
      if (
        (prior.details as { requestHash?: string }).requestHash !== requestHash
      )
        throw new BusinessError(
          "This stock entry was already saved with different details",
          409,
        );
      return { count: data.rows.length };
    }
    for (const row of data.rows) {
      const product = await tx.product.findUnique({
        where: { id: row.productId },
      });
      if (
        !product ||
        product.shopId !== data.shopId ||
        product.category !== "Accessories" ||
        product.serialized ||
        product.deletedAt
      )
        throw new BusinessError(
          "Choose an active quantity-tracked accessory from this shop",
        );
      await receiveStock(actor, row, tx);
    }
    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "QUICK_STOCK_RECEIVED",
        entityId: data.operationId,
        details: { requestHash, count: data.rows.length },
      },
    });
    return { count: data.rows.length };
  });
}
