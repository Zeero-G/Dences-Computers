import type { Item } from "./staff-api";
export function inventoryTree(items: Item[], query = "") {
  const groups = new Map<
    string,
    {
      key: string;
      name: string;
      available: number;
      storages: Map<string, Item[]>;
    }
  >();
  for (const item of items) {
    if (!item.groupName || !matchesInventoryItem(item, query)) continue;
    const key = `${item.shopId}:${item.brand}:${item.groupName || item.id}`;
    const group = groups.get(key) ?? {
      key,
      name: item.groupName || item.name,
      available: 0,
      storages: new Map<string, Item[]>(),
    };
    group.available += item.available;
    const storage = item.storage || "No storage option";
    group.storages.set(storage, [...(group.storages.get(storage) ?? []), item]);
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}

export function matchesInventoryItem(item: Item, query = "") {
  const search = query.trim().toLowerCase();
  const searchable = [
    item.name,
    item.groupName,
    item.brand,
    item.color,
    item.storage,
    item.category,
    item.barcode,
    ...item.units.flatMap((u) => [
      u.barcode,
      u.serial,
      u.imei,
      u.imei2,
      u.osVersion,
      u.color,
      u.storage,
    ]),
  ]
    .join(" ")
    .toLowerCase();
  return !search || searchable.includes(search);
}
