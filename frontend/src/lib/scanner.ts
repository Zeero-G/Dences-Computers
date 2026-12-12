import type { Item } from "./staff-api";

export function scannedItem(items: Item[], input: string) {
  const code = input.trim();
  if (!code) return null;
  const matches: { product: Item; unit?: Item["units"][number] }[] = [];
  for (const product of items) {
    if (product.barcode === code) matches.push({ product });
    for (const unit of product.units)
      if (
        !unit.sold &&
        [unit.barcode, unit.serial, unit.imei, unit.imei2].includes(code)
      )
        matches.push({ product, unit });
  }
  if (matches.length > 1)
    throw new Error(
      "This identifier matches multiple items. Scan the device's Dences QR label instead.",
    );
  return matches[0] ?? null;
}
