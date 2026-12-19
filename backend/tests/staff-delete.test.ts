import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database } from "../src/lib/db.ts";
import {
  createStaff,
  deleteStaff,
  saveProduct,
  receiveStock,
  createSale,
  getSale,
  paySalary,
} from "../src/modules/business.ts";

if (
  !process.env.DATABASE_URL ||
  !new URL(process.env.DATABASE_URL).pathname.endsWith("_test")
)
  throw new Error("Account deletion tests require a separate _test database");
const db = database();
after(async () => {
  await db.$disconnect();
});

test("only admin can delete logins; sessions are revoked and business history survives", async () => {
  const suffix = randomUUID().slice(0, 8),
    shopId = `delete-${suffix}`;
  await db.shop.create({
    data: { id: shopId, name: "Deletion test shop", address: "Test address" },
  });
  const adminUser = await createStaff(
    { id: "test-bootstrap", role: "admin", shopId: null },
    {
      name: "Deletion admin",
      email: `delete-admin-${suffix}@example.test`,
      password: "TestOnlyPassword2026!",
      role: "admin",
      shopId: null,
    },
  );
  const admin = { id: adminUser.id, role: "admin", shopId: null };
  const email = `delete-worker-${suffix}@example.test`;
  const person = {
    name: "Deletion employee",
    email,
    password: "TestOnlyPassword2026!",
    role: "worker",
    shopId,
  };
  const workerUser = await createStaff(admin, person);
  const worker = { id: workerUser.id, role: "worker", shopId };
  const confirm = { confirmation: "DELETE ACCOUNT" };
  await assert.rejects(deleteStaff(worker, admin.id, confirm), /Only admin/);
  await assert.rejects(
    deleteStaff({ ...admin, role: "owner" }, worker.id, confirm),
    /Only admin/,
  );
  await assert.rejects(deleteStaff(admin, admin.id, confirm), /own account/);
  await assert.rejects(deleteStaff(admin, worker.id, {}), /Confirm/);
  const product = await saveProduct(admin, {
    shopId,
    name: "Test deletion cable",
    brand: "Test",
    category: "Accessories",
    condition: "New",
    serialized: false,
    sellingPrice: 200,
    lowStock: 1,
    published: false,
    summary: "Fixture",
    color: "Black",
  });
  await receiveStock(admin, {
    productId: product.id,
    quantity: 2,
    unitCost: 100,
    sellingPrice: 200,
    operationId: randomUUID(),
  });
  const bill = await createSale(worker, {
    shopId,
    operationId: randomUUID(),
    customer: "Test customer",
    customerAddress: "Test address",
    phone: "0771234567",
    paid: true,
    method: "CASH",
    lines: [{ barcode: product.barcode, quantity: 1, warranty: "No warranty" }],
  });
  const employee = await db.employee.findUniqueOrThrow({
    where: { userId: worker.id },
  });
  const payment = await paySalary(admin, {
    employeeId: employee.id,
    period: "2026-12",
    amount: 100,
    method: "CASH",
    operationId: randomUUID(),
  });
  await db.session.create({
    data: {
      id: randomUUID(),
      token: randomUUID(),
      userId: worker.id,
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  await deleteStaff(admin, worker.id, confirm);
  await deleteStaff(admin, worker.id, confirm);
  assert.equal(await db.user.findUnique({ where: { id: worker.id } }), null);
  assert.equal(await db.account.count({ where: { userId: worker.id } }), 0);
  assert.equal(await db.session.count({ where: { userId: worker.id } }), 0);
  const retained = await db.employee.findUniqueOrThrow({
    where: { id: employee.id },
  });
  assert.equal(retained.userId, null);
  assert.equal(retained.active, false);
  assert.equal(retained.name, person.name);
  assert.equal(
    (await db.salaryPayment.findUniqueOrThrow({ where: { id: payment.id } }))
      .amount,
    100,
  );
  const issued = await getSale(admin, bill.id);
  assert.equal(issued.workerName, person.name);
  assert.equal(issued.soldByName, person.name);
  assert.equal(issued.total, bill.total);
  assert.equal(
    await db.auditEvent.count({
      where: { action: "STAFF_DELETED", entityId: worker.id },
    }),
    1,
  );
  assert.ok(await db.user.findUnique({ where: { id: admin.id } }));
  assert.notEqual(
    (await createStaff(admin, person)).id,
    worker.id,
    "the removed login email can be reused without replacing prior history",
  );
});
