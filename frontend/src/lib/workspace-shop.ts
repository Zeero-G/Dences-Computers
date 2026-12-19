export function workspaceShopId(
  shops: { id: string }[],
  user: { role: string; shopId: string | null } | null,
  requested: string | null,
) {
  const selected = shops.find((shop) => shop.id === requested);
  if (selected) return selected.id;
  if (user?.role === "admin" && shops.some((shop) => shop.id === "mobile"))
    return "mobile";
  return (
    shops.find((shop) => shop.id === user?.shopId)?.id ?? shops[0]?.id ?? ""
  );
}
