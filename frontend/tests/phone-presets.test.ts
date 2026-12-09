import test from "node:test";
import assert from "node:assert/strict";
import {
  phonePresets,
  findPhonePreset,
  commonPhoneStorages,
} from "../src/lib/phone-presets.ts";
test("phone suggestions cover all requested brands with unique sourced model names", () => {
  assert.deepEqual(
    new Set(phonePresets.map((p) => p.brand)),
    new Set(["Apple", "Samsung", "Xiaomi"]),
  );
  assert.equal(
    new Set(phonePresets.map((p) => `${p.brand}:${p.model}`)).size,
    phonePresets.length,
  );
  for (const p of phonePresets) {
    assert.ok(p.storages.length);
    assert.equal(new Set(p.storages).size, p.storages.length);
    assert.match(
      p.source,
      /^https:\/\/(support\.apple\.com|www\.samsung\.com|news\.samsung\.com|www\.mi\.com)\//,
    );
    for (const size of p.storages) assert.match(size, /^\d+ (GB|TB)$/);
    assert.equal("price" in p, false);
    assert.equal("quantity" in p, false);
  }
});
test("model-specific capacity suggestions do not assume every phone has every size", () => {
  assert.deepEqual(findPhonePreset("iPhone 14", "Apple")?.storages, [
    "128 GB",
    "256 GB",
    "512 GB",
  ]);
  assert.deepEqual(findPhonePreset("galaxy s26 ultra", "Samsung")?.storages, [
    "256 GB",
    "512 GB",
    "1 TB",
  ]);
  assert.deepEqual(findPhonePreset(" Xiaomi   17 ", "Xiaomi")?.storages, [
    "256 GB",
    "512 GB",
  ]);
  assert.deepEqual(findPhonePreset("iPhone 18 Pro", "Apple")?.storages, [
    "256 GB",
    "512 GB",
    "1 TB",
    "2 TB",
  ]);
  assert.equal(findPhonePreset("iPhone 14", "Samsung"), undefined);
  assert.equal(findPhonePreset("My manually entered phone"), undefined);
  assert.ok(commonPhoneStorages.includes("128 GB"));
});

test("colour choices belong to the model rather than a universal palette", () => {
  for (const p of phonePresets) {
    assert.ok(p.colors?.length, p.model);
    assert.equal(new Set(p.colors).size, p.colors.length);
  }
  assert.ok(findPhonePreset("iPhone 14")?.colors?.includes("Midnight"));
  assert.ok(!findPhonePreset("iPhone 14")?.colors?.includes("Desert Titanium"));
  assert.ok(
    findPhonePreset("iPhone 16 Pro")?.colors?.includes("Desert Titanium"),
  );
  assert.ok(findPhonePreset("Xiaomi 17")?.colors?.includes("Venture Green"));
});
