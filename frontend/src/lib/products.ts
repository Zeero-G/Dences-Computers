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
  warranty: string;
  featured?: boolean;
  available: number;
  shopId: string;
};
export const money = (amount: number) =>
  `LKR ${new Intl.NumberFormat("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)}`;
