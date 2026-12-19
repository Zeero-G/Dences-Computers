import test from "node:test";
import assert from "node:assert/strict";
import { workspaceShopId } from "../src/lib/workspace-shop.ts";

test("admin defaults to mobile while explicit URL and assigned-shop selections persist", () => {
  const shops = [{ id: "computer" }, { id: "mobile" }];
  const admin = { role: "admin", shopId: null };
  assert.equal(workspaceShopId(shops, admin, null), "mobile");
  assert.equal(workspaceShopId(shops, admin, "computer"), "computer");
  assert.equal(workspaceShopId(shops, admin, "missing"), "mobile");
  assert.equal(
    workspaceShopId(shops, { role: "worker", shopId: "mobile" }, null),
    "mobile",
  );
  assert.equal(
    workspaceShopId(shops, { role: "owner", shopId: null }, null),
    "computer",
  );
  assert.equal(workspaceShopId([{ id: "computer" }], admin, null), "computer");
  assert.equal(workspaceShopId([], admin, null), "");
});
