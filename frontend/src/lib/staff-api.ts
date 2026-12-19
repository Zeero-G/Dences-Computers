export async function staffApi(path: string, method = "GET", body?: unknown) {
  const response = await fetch(`/api/business/${path}`, {
    method,
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error ?? "The operation failed. Please try again.");
  return data;
}
export const asMinor = (value: FormDataEntryValue | null) => {
  const input = String(value ?? "");
  if (input.includes(",") && !/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(input))
    throw new Error("Enter a valid LKR amount, such as 100,000.00");
  const text = input.replaceAll(",", "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(text))
    throw new Error(
      "Enter a valid LKR amount, with at most two decimal places",
    );
  const [a, b = ""] = text.split(".");
  return Number(a) * 100 + Number(b.padEnd(2, "0"));
};
export const cash = (minor: number) =>
  `LKR ${(minor / 100).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export type StaffUser = {
  id: string;
  name: string;
  email: string;
  role: "worker" | "owner" | "admin";
  shopId: string | null;
  disabled?: boolean;
};
export type Shop = {
  id: string;
  name: string;
  address: string;
  phone: string;
  newPhoneWarranty?: string;
  accessoryWarranty?: string;
  billTerms?: string;
};
export type Item = {
  id: string;
  shopId: string;
  name: string;
  brand: string;
  category: string;
  stockGroup: string;
  condition: string;
  barcode: string;
  serialized: boolean;
  sellingPrice: number;
  sellingPriceMax?: number;
  lowStock: number;
  published: boolean;
  image: string;
  summary: string;
  color: string;
  storage: string;
  groupName: string;
  warranty: string;
  specs: [string, string][];
  available: number;
  stockValue?: number;
  lots?: {
    id: string;
    remaining: number;
    unitCost: number;
    supplier: string;
    reference: string;
  }[];
  units: {
    id: string;
    barcode: string;
    serial: string;
    imei: string | null;
    imei2: string | null;
    unitCost?: number;
    grade: string;
    importCountry: string;
    color: string;
    storage: string;
    sold: boolean;
    receivedAt: string;
    soldAt: string | null;
    osVersion: string;
    batteryHealth: number | null;
    sellingPrice: number | null;
    warranty: string | null;
  }[];
};
