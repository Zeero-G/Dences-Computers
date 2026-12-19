import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { database } from "../src/lib/db.ts";
import { createStaff } from "../src/modules/business.ts";
if (
  !process.env.DATABASE_URL ||
  !new URL(process.env.DATABASE_URL).pathname.endsWith("_test")
)
  throw new Error("HTTP tests require DATABASE_URL ending in _test");
const db = database();
let server: ReturnType<typeof spawn> | undefined;
after(async () => {
  if (server) {
    server.kill("SIGTERM");
    await once(server, "exit");
  }
  await db.$disconnect();
});
test("real HTTP auth, authorization, catalogue, images, billing and receipt boundaries", async () => {
  await db.rateLimit.deleteMany();
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = (probe.address() as { port: number }).port;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  const base = `http://127.0.0.1:${port}`,
    suffix = randomUUID().slice(0, 8),
    shopId = `http-${suffix}`;
  await db.shop.create({
    data: {
      id: shopId,
      name: "HTTP test shop",
      address: "Test address",
      phone: "",
    },
  });
  const password = randomBytes(24).toString("hex");
  const admin = await createStaff(
    { id: "test-bootstrap", role: "admin", shopId: null },
    {
      name: "HTTP admin",
      email: `admin-${suffix}@example.test`,
      password,
      role: "admin",
      shopId: null,
    },
  );
  const worker = await createStaff(
    { id: admin.id, role: "admin", shopId: null },
    {
      name: "HTTP worker",
      email: `worker-${suffix}@example.test`,
      password,
      role: "worker",
      shopId,
    },
  );
  let logs = "";
  server = spawn(
    process.execPath,
    [
      fileURLToPath(
        new URL(
          "../../frontend/.next/standalone/frontend/server.js",
          import.meta.url,
        ),
      ),
    ],
    {
      cwd: fileURLToPath(new URL("../../frontend/", import.meta.url)),
      env: {
        ...process.env,
        PORT: String(port),
        HOSTNAME: "127.0.0.1",
        BETTER_AUTH_URL: base,
        BETTER_AUTH_SECRET: randomBytes(40).toString("hex"),
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  server.stdout?.on("data", (c) => {
    logs += c;
  });
  server.stderr?.on("data", (c) => {
    logs += c;
  });
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(base + "/staff")).ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(ready, `Next server startup failed: ${logs.slice(-1000)}`);
  const call = (
    path: string,
    method = "GET",
    body?: unknown,
    cookie = "",
    origin = base,
  ) =>
    fetch(`${base}/api/business/${path}`, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { cookie } : {}),
        ...(method !== "GET" ? { origin } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  assert.equal((await call("inventory?shop=" + shopId)).status, 401);
  assert.equal(
    (await call("products", "POST", {}, "", "https://other.example")).status,
    403,
  );
  const signIn = async (email: string) => {
    const r = await fetch(base + "/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: base },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(r.status, 200, await r.clone().text());
    return r.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
  };
  const adminCookie = await signIn(admin.email),
    workerCookie = await signIn(worker.email);
  const removable = await createStaff(
    { id: admin.id, role: "admin", shopId: null },
    {
      name: "Removable test owner",
      email: `remove-${suffix}@example.test`,
      password,
      role: "owner",
      shopId: null,
    },
  );
  const removableCookie = await signIn(removable.email);
  const confirmation = { confirmation: "DELETE ACCOUNT" };
  assert.equal(
    (await call(`staff/${removable.id}`, "DELETE", confirmation, workerCookie))
      .status,
    403,
  );
  assert.equal(
    (
      await call(
        `staff/${removable.id}`,
        "DELETE",
        confirmation,
        removableCookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (await call(`staff/${removable.id}`, "DELETE", {}, adminCookie)).status,
    400,
  );
  assert.equal(
    (await call(`staff/${admin.id}`, "DELETE", confirmation, adminCookie))
      .status,
    403,
  );
  assert.equal(
    (await call(`staff/${removable.id}`, "DELETE", confirmation, adminCookie))
      .status,
    200,
  );
  assert.equal(
    (await call(`inventory?shop=${shopId}`, "GET", undefined, removableCookie))
      .status,
    401,
  );
  assert.equal((await call(`statistics?shop=${shopId}`)).status, 401);
  assert.equal(
    (await call(`statistics?shop=${shopId}`, "GET", undefined, workerCookie))
      .status,
    403,
  );
  const emptyStatistics = await call(
    `statistics?shop=${shopId}&period=day`,
    "GET",
    undefined,
    adminCookie,
  );
  assert.equal(
    emptyStatistics.status,
    200,
    await emptyStatistics.clone().text(),
  );
  assert.equal((await emptyStatistics.json()).totals.income, 0);
  assert.equal(
    (
      await call(
        `statistics?shop=${shopId}&period=invalid`,
        "GET",
        undefined,
        adminCookie,
      )
    ).status,
    400,
  );

  assert.equal((await call("products", "POST", {}, workerCookie)).status, 403);
  const reset = {
    confirmation: "CLEAR BUSINESS DATA",
    operationId: randomUUID(),
  };
  assert.equal(
    (await call("maintenance/clear-business-data", "POST", reset)).status,
    401,
  );
  assert.equal(
    (await call("maintenance/clear-business-data", "POST", reset, workerCookie))
      .status,
    403,
  );
  assert.equal(
    (
      await call(
        "maintenance/clear-business-data",
        "POST",
        reset,
        adminCookie,
        "https://other.example",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "maintenance/clear-business-data",
        "POST",
        { ...reset, confirmation: "wrong" },
        adminCookie,
      )
    ).status,
    400,
  );

  assert.equal(
    (await call("finances?shop=" + shopId, "GET", undefined, workerCookie))
      .status,
    403,
  );
  assert.equal(
    (await call("staff", "GET", undefined, workerCookie)).status,
    403,
  );
  const signUp = await fetch(base + "/api/auth/sign-up/email", {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: base },
    body: JSON.stringify({
      email: `attacker-${suffix}@example.test`,
      name: "Unauthorized",
      password,
      role: "admin",
    }),
  });
  assert.notEqual(signUp.status, 200);
  const productResponse = await call(
    "products",
    "POST",
    {
      shopId,
      name: "HTTP item",
      brand: "Test",
      category: "Accessories",
      condition: "New",
      serialized: false,
      sellingPrice: 100050,
      lowStock: 1,
      published: true,
      summary: "HTTP fixture",
      color: "",
      warranty: "No warranty",
    },
    adminCookie,
  );
  assert.equal(
    productResponse.status,
    201,
    await productResponse.clone().text(),
  );
  const p = await productResponse.json();
  assert.equal(
    (
      await call(
        "stock",
        "POST",
        {
          productId: p.id,
          quantity: 3,
          unitCost: 20000,
          operationId: randomUUID(),
          supplier: "",
          reference: "",
        },
        adminCookie,
      )
    ).status,
    201,
  );
  const publicItems = await (await call("catalogue")).json();
  const publicItem = publicItems.find((i: { id: string }) => i.id === p.id);
  assert.equal(publicItem.available, 3);
  assert.equal("lots" in publicItem, false);
  assert.equal("cost" in publicItem, false);
  const staffInventory = await (
    await call("inventory?shop=" + shopId, "GET", undefined, workerCookie)
  ).json();
  const staffItem = staffInventory.find((i: { id: string }) => i.id === p.id);
  assert.equal("lots" in staffItem, false);
  assert.equal("stockValue" in staffItem, false);
  assert.equal(
    (await call("barcodes/" + p.barcode, "GET", undefined, workerCookie))
      .status,
    403,
  );
  const barcode = await call(
    "barcodes/" + p.barcode,
    "GET",
    undefined,
    adminCookie,
  );
  assert.equal(barcode.status, 200);
  assert.match(await barcode.text(), /<svg/);
  const phoneResponse = await call(
    "products",
    "POST",
    {
      shopId,
      name: `Phone-${suffix}`,
      groupName: `Phone-${suffix}`,
      brand: "Apple",
      category: "Phones",
      condition: "Used",
      serialized: true,
      sellingPrice: 100000,
      lowStock: 1,
      published: true,
      summary: "",
      color: "Blue",
      storage: "128 GB",
      warranty: "3 months",
      specs: [],
    },
    adminCookie,
  );
  assert.equal(phoneResponse.status, 201);
  const phoneProduct = await phoneResponse.json();
  const received = await call(
    "stock",
    "POST",
    {
      productId: phoneProduct.id,
      quantity: 1,
      unitCost: 50000,
      supplier: "",
      reference: "",
      operationId: randomUUID(),
      units: [
        {
          imei: String(
            (BigInt("0x" + randomBytes(6).toString("hex")) % 900000000000000n) +
              100000000000000n,
          ),
          osVersion: "iOS 26.5",
          batteryHealth: 88,
          warranty: "1 month",
        },
      ],
    },
    adminCookie,
  );
  assert.equal(received.status, 201);
  const receivedLot = await received.json();
  const device = receivedLot.units[0];
  assert.equal(
    (
      await call(
        `label-batch?shop=${shopId}&lot=${receivedLot.id}`,
        "GET",
        undefined,
        workerCookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (await call(`qrs/${device.barcode}`, "GET", undefined, workerCookie))
      .status,
    403,
  );
  assert.equal(
    (
      await call(
        `devices/${device.id}`,
        "PATCH",
        { batteryHealth: 90 },
        workerCookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        `devices/${device.id}`,
        "PATCH",
        { osVersion: "iOS 27", batteryHealth: 90, warranty: "3 months" },
        adminCookie,
      )
    ).status,
    200,
  );
  const stickerBatch = await (
    await call(
      `label-batch?shop=${shopId}&lot=${receivedLot.id}`,
      "GET",
      undefined,
      adminCookie,
    )
  ).json();
  assert.equal(stickerBatch.labels[0].batteryHealth, 90);
  assert.equal(stickerBatch.labels[0].barcode, device.barcode);
  const wordRoute = `label-docx?barcode=${device.barcode}`;
  assert.equal(
    (await call(wordRoute, "GET", undefined, workerCookie)).status,
    403,
  );
  const wordLabels = await call(wordRoute, "GET", undefined, adminCookie);
  assert.equal(wordLabels.status, 200, await wordLabels.clone().text());
  assert.equal(
    wordLabels.headers.get("content-type"),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.equal(
    Buffer.from(await wordLabels.arrayBuffer()).readUInt32LE(0),
    0x04034b50,
  );

  const qr = await call(`qrs/${device.barcode}`, "GET", undefined, adminCookie);
  assert.equal(qr.status, 200);
  assert.match(await qr.text(), /<svg/);
  const stickers = await call(
    `label-pdf?shop=${shopId}&lot=${receivedLot.id}`,
    "GET",
    undefined,
    adminCookie,
  );
  assert.equal(stickers.status, 200);
  assert.equal(stickers.headers.get("content-type"), "application/pdf");
  assert.equal(
    Buffer.from(await stickers.arrayBuffer())
      .subarray(0, 5)
      .toString(),
    "%PDF-",
  );
  const publicPhone = (await (await call("catalogue")).json()).find(
    (item: { id: string }) => item.id === phoneProduct.id,
  );
  assert.equal("units" in publicPhone, false);
  assert.equal("batteryHealth" in publicPhone, false);
  assert.equal("osVersion" in publicPhone, false);
  assert.equal(
    (
      await call(
        `products/${phoneProduct.id}`,
        "DELETE",
        undefined,
        workerCookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        `products/${phoneProduct.id}`,
        "DELETE",
        undefined,
        adminCookie,
        "http://untrusted.example",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        `products/${phoneProduct.id}`,
        "DELETE",
        undefined,
        adminCookie,
      )
    ).status,
    200,
  );
  assert.equal(
    (await (await call("catalogue")).json()).some(
      (p: { id: string }) => p.id === phoneProduct.id,
    ),
    false,
  );
  assert.equal(
    (
      await call(
        `inventory?shop=${shopId}&deleted=true`,
        "GET",
        undefined,
        workerCookie,
      )
    ).status,
    403,
  );
  const deletedItems = await (
    await call(
      `inventory?shop=${shopId}&deleted=true`,
      "GET",
      undefined,
      adminCookie,
    )
  ).json();
  assert.equal(
    deletedItems.find((p: { id: string }) => p.id === phoneProduct.id)
      .available,
    1,
  );
  assert.equal(
    (
      await call(
        `products/${phoneProduct.id}/restore`,
        "PATCH",
        undefined,
        workerCookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        `products/${phoneProduct.id}/restore`,
        "PATCH",
        undefined,
        adminCookie,
      )
    ).status,
    200,
  );
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/0JYAAAAASUVORK5CYII=",
    "base64",
  );
  const image = await fetch(`${base}/api/business/images/${p.id}`, {
    method: "POST",
    headers: { cookie: adminCookie, origin: base, "Content-Type": "image/png" },
    body: png,
  });
  assert.equal(image.status, 200, await image.clone().text());
  assert.equal(
    (await call(`images/${p.id}`)).headers.get("content-type"),
    "image/png",
  );
  const sale = await call(
    "sales",
    "POST",
    {
      shopId,
      operationId: randomUUID(),
      paid: true,
      customer: "HTTP customer",
      customerAddress: "HTTP test address",
      phone: "0771234567",
      method: "CASH",
      lines: [{ barcode: p.barcode, quantity: 1, warranty: "6 months" }],
    },
    workerCookie,
  );
  assert.equal(
    sale.status,
    201,
    `${await sale.clone().text()} ${logs.slice(-2000)}`,
  );
  const bill = await sale.json();
  assert.equal("cost" in bill, false);
  assert.equal(bill.status, "PAID");
  assert.equal(bill.lines[0].warranty, "6 months");
  const soldResponse = await call(
    `sold-items?shop=${shopId}`,
    "GET",
    undefined,
    workerCookie,
  );
  assert.equal(soldResponse.status, 200);
  const soldPage = await soldResponse.json();
  assert.ok(
    soldPage.items.some(
      (line: { sale: { id: string } }) => line.sale.id === bill.id,
    ),
  );
  assert.equal("cost" in soldPage.items[0], false);
  const filteredSold = await call(
    `sold-items?shop=${shopId}&q=${encodeURIComponent(bill.number)}`,
    "GET",
    undefined,
    workerCookie,
  );
  assert.equal(filteredSold.status, 200);
  assert.ok(
    (await filteredSold.json()).items.some(
      (line: { sale: { id: string } }) => line.sale.id === bill.id,
    ),
  );

  assert.equal(
    (
      await call(
        `sold-items?shop=outside-${suffix}`,
        "GET",
        undefined,
        workerCookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        `sold-items?shop=${shopId}&offset=-1`,
        "GET",
        undefined,
        workerCookie,
      )
    ).status,
    400,
  );

  const billCorrection = {
    version: bill.version,
    operationId: randomUUID(),
    reason: "Correct customer address",
    customer: bill.customer,
    customerAddress: "Corrected HTTP address",
    phone: bill.phone,
    method: "CASH",
    reference: "",
    lines: bill.lines.map(
      (line: {
        id: string;
        barcode: string;
        quantity: number;
        unitPrice: number;
        warranty: string;
      }) => ({
        originalId: line.id,
        barcode: line.barcode,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        warranty: line.warranty,
      }),
    ),
  };
  assert.equal(
    (await call(`sales/${bill.id}`, "PATCH", billCorrection, workerCookie))
      .status,
    403,
  );
  const corrected = await call(
    `sales/${bill.id}`,
    "PATCH",
    billCorrection,
    adminCookie,
  );
  assert.equal(corrected.status, 200, await corrected.clone().text());
  assert.equal((await corrected.json()).version, 1);
  const activity = await (
    await call("audit", "GET", undefined, adminCookie)
  ).json();
  assert.ok(
    activity.some(
      (event: { action: string; entityId: string }) =>
        event.action === "BILL_CORRECTED" && event.entityId === bill.id,
    ),
  );
  const publicBill = await (
    await call(`sales/${bill.id}`, "GET", undefined, workerCookie)
  ).json();
  assert.equal("cost" in publicBill, false);
  assert.equal("revisions" in publicBill, false);
  assert.equal(publicBill.canEdit, false);
  const expenseResponse = await call(
    "expenses",
    "POST",
    {
      shopId,
      title: "HTTP expense",
      description: "Test",
      amount: 100,
      method: "CASH",
      operationId: randomUUID(),
    },
    adminCookie,
  );
  assert.equal(expenseResponse.status, 201);
  const expenseRecord = await expenseResponse.json();
  const expenseCorrection = {
    version: expenseRecord.version,
    operationId: randomUUID(),
    reason: "Correct amount",
    title: "HTTP expense",
    description: "Updated",
    amount: 200,
    method: "CASH",
    reference: "",
  };
  assert.equal(
    (
      await call(
        `expenses/${expenseRecord.id}`,
        "PATCH",
        expenseCorrection,
        workerCookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        `expenses/${expenseRecord.id}`,
        "PATCH",
        expenseCorrection,
        adminCookie,
      )
    ).status,
    200,
  );
  const profile = await db.employee.findUniqueOrThrow({
    where: { userId: worker.id },
  });
  const salaryResponse = await call(
    "salaries",
    "POST",
    {
      employeeId: profile.id,
      period: "2026-12",
      amount: 1000,
      method: "CASH",
      operationId: randomUUID(),
    },
    adminCookie,
  );
  assert.equal(salaryResponse.status, 201);
  const salaryRecord = await salaryResponse.json();
  const salaryCorrection = {
    version: salaryRecord.version,
    operationId: randomUUID(),
    reason: "Correct salary amount",
    employeeId: profile.id,
    period: "2026-12",
    amount: 1200,
    method: "CASH",
    reference: "",
  };
  assert.equal(
    (
      await call(
        `salaries/${salaryRecord.id}`,
        "PATCH",
        salaryCorrection,
        adminCookie,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await call(
        `salaries/${salaryRecord.id}`,
        "PATCH",
        { ...salaryCorrection, operationId: randomUUID() },
        adminCookie,
      )
    ).status,
    409,
  );
  const billPdf = await call(
    `bill-pdf/${bill.id}`,
    "GET",
    undefined,
    workerCookie,
  );
  assert.equal(billPdf.status, 200, await billPdf.clone().text());
  assert.equal(billPdf.headers.get("content-type"), "application/pdf");
  const billBytes = Buffer.from(await billPdf.arrayBuffer());
  if (process.env.BILL_PREVIEW_PATH)
    await (
      await import("node:fs/promises")
    ).writeFile(process.env.BILL_PREVIEW_PATH, billBytes);
  const page = await fetch(base + `/staff/bills/${bill.id}`);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-frame-options"), "DENY");
  const form = new FormData();
  form.set(
    "payload",
    JSON.stringify({
      operationId: randomUUID(),
      kind: "order",
      name: "HTTP customer",
      phone: "0771234567",
      delivery: "Shop pickup",
      lines: [{ id: p.id, quantity: 1 }],
    }),
  );
  form.set(
    "receipt",
    new Blob(["%PDF-1.7\ntest receipt"], { type: "application/pdf" }),
    "receipt.pdf",
  );
  const request = await fetch(base + "/api/business/requests", {
    method: "POST",
    headers: { origin: base },
    body: form,
  });
  assert.equal(request.status, 201, await request.clone().text());
  const req = await request.json();
  assert.equal((await call(`evidence/${req.id}`)).status, 401);
  const evidence = await call(
    `evidence/${req.id}`,
    "GET",
    undefined,
    workerCookie,
  );
  assert.equal(evidence.status, 200);
  assert.equal(
    evidence.headers.get("content-type"),
    "application/octet-stream",
  );
  assert.match(
    evidence.headers.get("content-disposition") ?? "",
    /^attachment/,
  );
  const disabled = await call(
    `staff/${worker.id}`,
    "PATCH",
    { disabled: true },
    adminCookie,
  );
  assert.equal(disabled.status, 200);
  assert.equal(
    (await call("session", "GET", undefined, workerCookie)).status,
    401,
  );
  assert.equal((await call("health")).status, 200);
  const attempts = [];
  for (let i = 0; i < 6; i++)
    attempts.push(
      (
        await fetch(base + "/api/auth/sign-in/email", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            origin: base,
            "x-forwarded-for": `192.0.2.${i + 1}`,
          },
          body: JSON.stringify({
            email: admin.email,
            password: "incorrect-test-password",
          }),
        })
      ).status,
    );
  assert.ok(
    attempts.includes(429),
    "Auth rate limit must not be bypassed by untrusted forwarding headers",
  );
  assert.ok((await db.rateLimit.count()) > 0);
});
