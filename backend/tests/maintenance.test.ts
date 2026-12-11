import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Pool } from "pg";
import { database } from "../src/lib/db.ts";
import { clearBusinessData } from "../src/modules/maintenance.ts";

// A global reset must never share the other integration suites' database.
test("admin reset is atomic, confirmed and retry-safe, preserving accounts, shops and audit history", async () => {
  const source = process.env.DATABASE_URL;
  assert.ok(
    source && new URL(source).pathname.endsWith("_test"),
    "A separate _test DATABASE_URL is required",
  );
  const adminUrl = new URL(source);
  adminUrl.pathname = "/postgres";
  const pool = new Pool({ connectionString: adminUrl.toString() });
  const name = `dences_reset_${randomUUID().replaceAll("-", "")}_test`;
  await pool.query(`CREATE DATABASE "${name}"`);
  const testUrl = new URL(source);
  testUrl.pathname = `/${name}`;
  process.env.DATABASE_URL = testUrl.toString();
  const db = database();
  try {
    const migrate = spawnSync(
      process.execPath,
      ["node_modules/tsx/dist/cli.mjs", "scripts/migrate.ts"],
      {
        cwd: new URL("../", import.meta.url),
        env: process.env,
        encoding: "utf8",
      },
    );
    assert.equal(migrate.status, 0, migrate.stderr);
    await db.shop.create({
      data: {
        id: "reset-shop",
        name: "Reset test shop",
        address: "Test",
        billSequence: 42,
      },
    });
    await db.shop.create({
      data: {
        id: "second-reset-shop",
        name: "Second reset test shop",
        address: "Test",
      },
    });
    const actor = { id: "reset-admin", role: "admin", shopId: null };
    await db.user.create({
      data: { ...actor, name: "Test admin", email: "reset@example.test" },
    });
    await db.account.create({
      data: {
        id: "reset-account",
        accountId: actor.id,
        providerId: "credential",
        userId: actor.id,
        password: "test-hash",
      },
    });
    await db.session.create({
      data: {
        id: "reset-session",
        userId: actor.id,
        token: randomUUID(),
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    await db.employee.create({
      data: {
        id: "reset-payroll",
        userId: actor.id,
        shopId: "reset-shop",
        name: "Test payroll",
        monthlySalary: 100,
      },
    });
    await db.salaryPayment.create({
      data: {
        employeeId: "reset-payroll",
        period: "2026-12",
        amount: 100,
        method: "CASH",
        actorId: actor.id,
        operationId: randomUUID(),
      },
    });
    for (const shopId of ["reset-shop", "second-reset-shop"]) {
      const p = await db.product.create({
        data: {
          shopId,
          name: "Reset fixture",
          brand: "Test",
          category: "Phones",
          condition: "Used",
          barcode: `P-${shopId}`,
        },
      });
      const lot = await db.stockLot.create({
        data: {
          productId: p.id,
          quantity: 1,
          remaining: 1,
          unitCost: 100,
          operationId: randomUUID(),
        },
      });
      await db.stockUnit.create({
        data: {
          productId: p.id,
          lotId: lot.id,
          barcode: `U-${shopId}`,
          serial: `S-${shopId}`,
          sellingPrice: 200,
        },
      });
      await db.stockMovement.create({
        data: {
          productId: p.id,
          actorId: actor.id,
          quantity: 1,
          reason: "RECEIVED",
          reference: lot.id,
        },
      });
      const sale = await db.sale.create({
        data: {
          shopId,
          number: `TEST-${shopId}`,
          operationId: randomUUID(),
          requestHash: "test",
          actorId: actor.id,
          total: 200,
          shopSnapshot: {},
        },
      });
      await db.saleLine.create({
        data: {
          saleId: sale.id,
          productId: p.id,
          name: "Fixture",
          barcode: p.barcode,
          quantity: 1,
          unitPrice: 200,
          catalogPrice: 200,
          warranty: "None",
          condition: "Used",
        },
      });
      await db.productImage.create({
        data: { id: p.id, data: Buffer.from("fixture"), mime: "image/png" },
      });
      await db.expense.create({
        data: {
          shopId,
          title: "Test",
          amount: 100,
          method: "CASH",
          actorId: actor.id,
          operationId: randomUUID(),
        },
      });
      await db.outboxEvent.create({
        data: { shopId, kind: "TEST", entityId: p.id, payload: {} },
      });
    }
    await db.customerRequest.create({
      data: {
        number: "RESET-REQUEST",
        operationId: randomUUID(),
        requestHash: "test",
        kind: "order",
        name: "Test",
        phone: "1234567",
        lines: [],
        evidence: Buffer.from("private fixture"),
      },
    });
    await db.auditEvent.create({
      data: {
        id: "keep-audit",
        actorId: actor.id,
        action: "TEST",
        entityId: "fixture",
        details: {},
      },
    });
    const input = {
      confirmation: "CLEAR BUSINESS DATA",
      operationId: randomUUID(),
    };
    for (const role of ["owner", "worker"])
      await assert.rejects(
        clearBusinessData({ ...actor, role }, input),
        /Admin access/,
      );
    await assert.rejects(
      clearBusinessData(actor, { ...input, confirmation: "clear" }),
    );
    assert.equal(await db.product.count(), 2);
    // A failure late in deletion must restore all previously removed records.
    await db.$executeRawUnsafe(
      `CREATE FUNCTION reject_reset() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test reset rollback'; END $$`,
    );
    await db.$executeRawUnsafe(
      `CREATE TRIGGER reject_reset BEFORE DELETE ON "Employee" FOR EACH ROW EXECUTE FUNCTION reject_reset()`,
    );
    await assert.rejects(clearBusinessData(actor, input));
    assert.equal(await db.product.count(), 2);
    assert.equal(await db.sale.count(), 2);
    assert.equal(await db.customerRequest.count(), 1);
    await db.$executeRawUnsafe(`DROP TRIGGER reject_reset ON "Employee"`);
    assert.equal((await clearBusinessData(actor, input)).alreadyCleared, false);
    for (const model of [
      db.product,
      db.productImage,
      db.stockUnit,
      db.stockLot,
      db.stockMovement,
      db.sale,
      db.saleLine,
      db.customerRequest,
      db.expense,
      db.salaryPayment,
      db.employee,
    ]) {
      assert.equal(await (model.count as () => Promise<number>)(), 0);
    }
    assert.equal(await db.user.count(), 1);
    assert.equal(await db.account.count(), 1);
    assert.equal(await db.session.count(), 1);
    assert.equal(await db.shop.count(), 2);
    assert.equal(
      (await db.shop.findUniqueOrThrow({ where: { id: "reset-shop" } }))
        .billSequence,
      42,
    );
    assert.ok(await db.auditEvent.findUnique({ where: { id: "keep-audit" } }));
    assert.equal(
      await db.auditEvent.count({ where: { action: "BUSINESS_DATA_CLEARED" } }),
      1,
    );
    assert.equal(
      await db.outboxEvent.count({ where: { kind: "BUSINESS_DATA_CLEARED" } }),
      2,
    );
    await db.product.create({
      data: {
        shopId: "reset-shop",
        name: "Added after reset",
        brand: "Test",
        category: "Accessories",
        condition: "New",
        barcode: "AFTER-RESET",
      },
    });
    assert.equal((await clearBusinessData(actor, input)).alreadyCleared, true);
    assert.equal(
      await db.product.count(),
      1,
      "A retry must not clear newly added data",
    );
  } finally {
    await db.$disconnect();
    process.env.DATABASE_URL = source;
    await pool.query(`DROP DATABASE "${name}" WITH (FORCE)`);
    await pool.end();
  }
});
