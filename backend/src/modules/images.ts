import { database } from "../lib/db.ts";
import {
  manager,
  shopAccess,
  BusinessError,
  type Actor,
} from "../lib/policy.ts";
import { validateEvidence } from "./requests.ts";
import { atomic } from "./business.ts";
export async function saveImage(
  actor: Actor,
  id: string,
  bytes: Buffer,
  mime: string,
) {
  manager(actor);
  if (!mime.startsWith("image/") || bytes.length > 2 * 1024 * 1024)
    throw new BusinessError("Use a PNG, JPG or WebP image up to 2 MB");
  validateEvidence(bytes, mime);
  return atomic(async (tx) => {
    const p = await tx.product.findUniqueOrThrow({ where: { id } });
    shopAccess(actor, p.shopId);
    if (p.deletedAt)
      throw new BusinessError(
        "Restore this deleted item before editing its photo",
        409,
      );
    await tx.productImage.upsert({
      where: { id },
      create: { id, data: new Uint8Array(bytes), mime },
      update: { data: new Uint8Array(bytes), mime },
    });
    await tx.product.update({
      where: { id },
      data: { image: `/api/business/images/${id}` },
    });
    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "PRODUCT_IMAGE_UPDATED",
        entityId: id,
        details: { mime },
      },
    });
    return { ok: true };
  });
}
export async function publicImage(id: string) {
  const p = await database().product.findUnique({
    where: { id },
    select: { published: true },
  });
  if (!p?.published) throw new BusinessError("Image not found", 404);
  const row = await database().productImage.findUnique({ where: { id } });
  if (!row) throw new BusinessError("Image not found", 404);
  return row;
}
