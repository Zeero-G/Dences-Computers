type DeviceProduct = {
  name?: string;
  groupName?: string;
  brand?: string;
  category?: string;
};
export function isIPhone(product?: DeviceProduct) {
  return (
    !!product &&
    (/iphone/i.test(`${product.name ?? ""} ${product.groupName ?? ""}`) ||
      (product.category === "Phones" &&
        product.brand?.toLowerCase() === "apple"))
  );
}
export function normalizeDeviceOs(
  product: DeviceProduct | undefined,
  version: string,
) {
  const value = version.trim();
  if (!isIPhone(product)) return value;
  const number = value.replace(/^ios\s*/i, "").trim();
  return number ? `iOS ${number}` : "";
}
