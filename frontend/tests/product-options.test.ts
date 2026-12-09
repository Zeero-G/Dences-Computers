import test from "node:test";
import assert from "node:assert/strict";
import { groupProducts, type Product } from "../src/lib/products.ts";
const phone = (
  id: string,
  color: string,
  storage: string,
  price: number,
  available: number,
  shopId = "mobile",
): Product => ({
  id,
  name: "iPhone 14",
  groupName: "iPhone 14",
  brand: "Apple",
  category: "Phones",
  condition: "New",
  price,
  image: "placeholder.svg",
  summary: "",
  specs: [],
  color,
  storage,
  warranty: "No warranty",
  available,
  shopId,
});
test("colour and storage options share a listing while retaining each variant ID and stock", () => {
  const blue = phone("blue128", "Blue", "128 GB", 180000, 2),
    black = phone("black256", "Black", "256 GB", 210000, 3);
  const groups = groupProducts([blue, black]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].available, 5);
  assert.equal(groups[0].price, 180000);
  assert.deepEqual(
    groups[0].variants?.map((v) => v.id),
    ["blue128", "black256"],
  );
  assert.equal(blue.available, 2);
  assert.equal(black.available, 3);
});
test("grouping keeps shops separate and preserves standalone legacy items", () => {
  const a = phone("a", "Blue", "128 GB", 100, 1),
    b = phone("b", "Black", "128 GB", 200, 1, "computer");
  const standalone = { ...a, id: "standalone", groupName: "" };
  assert.equal(groupProducts([a, b, standalone]).length, 3);
  assert.equal(groupProducts([standalone])[0], standalone);
});
test("listing chooses an available option and never adds out-of-stock items implicitly", () => {
  const empty = phone("empty", "Blue", "128 GB", 100, 0),
    available = phone("available", "Black", "256 GB", 200, 1);
  const listing = groupProducts([empty, available])[0];
  assert.equal(listing.id, "available");
  assert.equal(listing.price, 200);
  assert.equal(listing.variants?.length, 2);
});
