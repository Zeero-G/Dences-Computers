import test from "node:test";
import assert from "node:assert/strict";
import { operationId } from "../src/lib/operation-id.ts";
test("operation keys use secure random bytes without depending on secure-context randomUUID", () => {
  const ids = Array.from({ length: 100 }, operationId);
  assert.equal(new Set(ids).size, 100);
  for (const id of ids)
    assert.match(
      id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
});
