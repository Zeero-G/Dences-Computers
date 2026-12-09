import test from "node:test";
import assert from "node:assert/strict";
import {
  inventoryTree,
  matchesInventoryItem,
} from "../src/lib/inventory-tree.ts";
import type { Item } from "../src/lib/staff-api.ts";
const item = (
  id: string,
  storage: string,
  color: string,
  available: number,
  shopId = "mobile",
) =>
  ({
    id,
    shopId,
    name: "iPhone 14",
    groupName: "iPhone 14",
    brand: "Apple",
    category: "Phones",
    storage,
    color,
    barcode: id,
    available,
    units: [
      {
        serial: "SERIAL-" + id,
        imei: "123456789012345",
        barcode: "DEVICE-" + id,
        osVersion: "iOS 26",
      },
    ],
  }) as Item;
test("inventory model totals retain storage/colour variants and separate shops", () => {
  const groups = inventoryTree([
    item("a", "128 GB", "Blue", 2),
    item("b", "128 GB", "Midnight", 1),
    item("c", "256 GB", "Blue", 3),
    item("d", "128 GB", "Blue", 1, "computers"),
  ]);
  assert.equal(groups.length, 2);
  const mobile = groups.find((g) => g.key.startsWith("mobile:"))!;
  assert.equal(mobile.available, 6);
  assert.equal(mobile.storages.size, 2);
  assert.equal(mobile.storages.get("128 GB")?.length, 2);
});
test("device search finds a model by its unique QR identifier or IMEI", () => {
  const items = [
    item("a", "128 GB", "Blue", 1),
    item("b", "256 GB", "Blue", 1),
  ];
  assert.equal(inventoryTree(items, "DEVICE-a")[0]?.available, 1);
  assert.equal(inventoryTree(items, "123456789012345")[0]?.available, 2);
  assert.equal(inventoryTree(items, "not found").length, 0);
});

test("standalone inventory stays flat while grouped options use the tree", () => {
  const standalone = { ...item("plain", "", "", 2), groupName: "" };
  assert.equal(inventoryTree([standalone]).length, 0);
  assert.equal(matchesInventoryItem(standalone, "DEVICE-plain"), true);
  assert.equal(
    inventoryTree([standalone, item("grouped", "128 GB", "Blue", 1)]).length,
    1,
  );
});
