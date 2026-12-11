// Legacy catalogue prices remain the fallback for stock received before device pricing.
export function stockPriceRange(product: {
  sellingPrice: number;
  units: { sellingPrice: number | null }[];
}) {
  const prices = product.units.map(
    (unit) => unit.sellingPrice ?? product.sellingPrice,
  );
  return {
    sellingPrice: prices.length ? Math.min(...prices) : product.sellingPrice,
    sellingPriceMax: prices.length ? Math.max(...prices) : product.sellingPrice,
  };
}
