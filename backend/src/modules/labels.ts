import bwipjs from "bwip-js/node";
import { database } from "../lib/db.ts";
import {
  BusinessError,
  manager,
  shopAccess,
  type Actor,
} from "../lib/policy.ts";
export async function label(actor: Actor, barcode: string) {
  manager(actor);
  const unit = await database().stockUnit.findUnique({
    where: { barcode },
    include: { product: true },
  });
  const product =
    unit?.product ??
    (await database().product.findUnique({ where: { barcode } }));
  if (!product) throw new BusinessError("Barcode not found", 404);
  shopAccess(actor, product.shopId);
  return {
    barcode,
    name: product.name,
    price: product.sellingPrice,
    serial: unit?.serial ?? "",
    condition: product.condition,
  };
}
export function barcodeSvg(value: string) {
  if (!/^[A-Z0-9-]{4,40}$/.test(value))
    throw new BusinessError("Invalid barcode");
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
