export type Category = "Laptops" | "Phones" | "Accessories";
export type Product = {
  id: string;
  name: string;
  brand: string;
  category: Category;
  condition: "New" | "Used";
  price: number;
  image: string;
  gallery?: string[];
  summary: string;
  specs: [string, string][];
  color: string;
  storage: string;
  groupName: string;
  variants?: Product[];
  warranty: string;
  featured?: boolean;
  available: number;
  shopId: string;
};
export const money = (amount: number) =>
  `LKR ${new Intl.NumberFormat("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)}`;

// Keep stock/cart IDs per variant, but show one catalogue card per model in each shop.
export function groupProducts(products: Product[]): Product[] {
  const groups = new Map<string, Product[]>();
  for (const p of products) {
    const key = p.groupName ? `${p.shopId}:${p.groupName}` : `item:${p.id}`;
    const group = groups.get(key) ?? [];
    group.push(p);
    groups.set(key, group);
  }
  return [...groups.values()].map((variants) => {
    if (!variants[0].groupName) return variants[0];
    const available = variants.filter((p) => p.available > 0);
    const representative = [...(available.length ? available : variants)].sort(
      (a, b) => a.price - b.price,
    )[0];
    return {
      ...representative,
      name: representative.groupName,
      available: variants.reduce((s, p) => s + p.available, 0),
      variants,
    };
  });
}
