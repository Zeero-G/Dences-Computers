import test from "node:test";
import assert from "node:assert/strict";
import { formatMoneyInput, moneyInputValue } from "../src/lib/money-input.ts";
import { asMinor } from "../src/lib/staff-api.ts";

test("price grouping preserves paise and accepts displayed amounts on submit", () => {
  for (const [raw, display, minor] of [
    ["100000", "100,000", 10000000],
    ["1234567.50", "1,234,567.50", 123456750],
    ["0.01", "0.01", 1],
    ["9999999.99", "9,999,999.99", 999999999],
  ] as const) {
    assert.equal(formatMoneyInput(raw), display);
    assert.equal(moneyInputValue(display), raw);
    assert.equal(asMinor(display), minor);
  }
  assert.equal(formatMoneyInput("1000."), "1,000.");
  assert.equal(formatMoneyInput(""), "");
  assert.equal(moneyInputValue("12.345"), null);
  assert.equal(moneyInputValue("-100"), null);
  assert.equal(moneyInputValue("10000000"), null);
  for (const invalid of ["1,00", "100,00.00", "1e5", "NaN", "", "1."])
    assert.throws(() => asMinor(invalid));
});
