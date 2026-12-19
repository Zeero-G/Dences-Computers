import * as business from "@/lib/server";
import { createHash } from "node:crypto";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers });
function sameOrigin(request: Request) {
  const origins = [
    process.env.BETTER_AUTH_URL,
    ...(process.env.APP_ALLOWED_ORIGINS ?? "").split(","),
  ]
    .filter(Boolean)
    .map((s) => new URL(s!.trim()).origin);
  if (!origins.includes(request.headers.get("origin") ?? ""))
    throw new business.BusinessError(
      "Open the system using its configured address and try again",
      403,
    );
}
async function limitedBody(request: Request, max = 65536) {
  const reader = request.body?.getReader();
  if (!reader) throw new business.BusinessError("Request body required");
  let size = 0;
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new business.BusinessError("Request is too large", 413);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
async function actor(request: Request) {
  const session = await business
    .authentication()
    .api.getSession({ headers: request.headers });
  if (!session) throw new business.BusinessError("Please sign in", 401);
  const user = await business.database().user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      shopId: true,
      disabled: true,
    },
  });
  if (
    !user ||
    user.disabled ||
    !["worker", "owner", "admin"].includes(user.role)
  )
    throw new business.BusinessError(
      "This account does not have staff access",
      403,
    );
  return user;
}
async function handle(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await context.params;
    const route = path.join("/");
    const method = request.method;
    const url = new URL(request.url);
    const shop = url.searchParams.get("shop") ?? "";
    if (method === "GET" && route === "health") {
      await business.database().$queryRaw`SELECT 1`;
      return reply({ status: "ok", service: "dences" });
    }
    if (method === "GET" && path[0] === "images" && path[1]) {
      const image = await business.publicImage(path[1]);
      return new Response(image.data, {
        headers: {
          ...headers,
          "Content-Type": image.mime,
          "Content-Security-Policy": "default-src 'none'",
        },
      });
    }
    if (method === "GET" && route === "catalogue")
      return reply(await business.catalogue());
    if (method === "GET" && route === "shops-public")
      return reply(
        (await business.shops()).map((s) => ({
          id: s.id,
          name: s.name,
          address: s.address,
          phone: s.phone,
        })),
      );
    if (method !== "GET") sameOrigin(request);
    if (method === "POST" && route === "requests") {
      const bucket = Math.floor(Date.now() / 600000);
      const source =
        process.env.TRUST_PROXY === "true"
          ? (request.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown")
          : "local-network";
      const key = `request:${createHash("sha256").update(source).digest("hex").slice(0, 24)}:${bucket}`;
      const count = await business.database().rateLimit.upsert({
        where: { key },
        create: { key, count: 1, lastRequest: BigInt(Date.now()) },
        update: { count: { increment: 1 }, lastRequest: BigInt(Date.now()) },
      });
      if (count.count > 30)
        throw new business.BusinessError(
          "Too many requests. Please try again in ten minutes",
          429,
        );
      const bytes = await limitedBody(request, 6 * 1024 * 1024);
      const form = await new Request(request.url, {
        method: "POST",
        headers: { "content-type": request.headers.get("content-type") ?? "" },
        body: bytes,
      }).formData();
      const payload = JSON.parse(String(form.get("payload") ?? "{}"));
      const file = form.get("receipt");
      return reply(
        await business.submitRequest(
          payload,
          file instanceof File && file.size
            ? {
                bytes: Buffer.from(await file.arrayBuffer()),
                type: file.type,
                name: file.name,
              }
            : undefined,
        ),
        201,
      );
    }
    const user = await actor(request);
    if (method === "GET") {
      if (path[0] === "bill-pdf" && path[1]) {
        const bill = await business.getSale(user, path[1]);
        const filename = `Invoice ${bill.number.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
        return new Response(
          Buffer.from(await business.billPdf(user, path[1])),
          {
            headers: {
              ...headers,
              "Content-Type": "application/pdf",
              "Content-Disposition": `attachment; filename="${filename}.pdf"`,
            },
          },
        );
      }
      if (
        route === "label-batch" ||
        route === "label-pdf" ||
        route === "label-docx"
      ) {
        const batch = await business.labelBatch(user, {
          shopId: shop,
          barcode: url.searchParams.get("barcode") ?? undefined,
          lotId: url.searchParams.get("lot") ?? undefined,
          offset: Number(url.searchParams.get("offset") ?? 0),
          includePrinted: url.searchParams.get("reprint") === "true",
          printStatus: (url.searchParams.get("status") ?? undefined) as
            "all" | "printed" | "unprinted" | undefined,
          category: url.searchParams.get("category") ?? undefined,
          stockGroup: url.searchParams.get("group") ?? undefined,
        });
        if (route === "label-batch") return reply(batch);
        const copies = Number(url.searchParams.get("copies") ?? 1);
        if (
          !Number.isInteger(copies) ||
          copies < 1 ||
          copies > 500 ||
          copies * batch.labels.length > 500
        )
          throw new business.BusinessError(
            "Choose up to 500 stickers per download",
          );
        const labels = batch.labels.flatMap((label) =>
          Array.from({ length: copies }, () => label),
        );
        if (route === "label-docx")
          return new Response(await business.labelsDocx(labels), {
            headers: {
              ...headers,
              "Content-Type":
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              "Content-Disposition":
                'attachment; filename="dences-roll-labels.docx"',
            },
          });
        const bytes = await business.labelsPdf(labels);
        return new Response(Buffer.from(bytes), {
          headers: {
            ...headers,
            "Content-Type": "application/pdf",
            "Content-Disposition":
              'attachment; filename="dences-qr-stickers-roll.pdf"',
          },
        });
      }
      if (path[0] === "qrs" && path[1]) {
        await business.label(user, path[1]);
        return new Response(business.qrSvg(path[1]), {
          headers: {
            ...headers,
            "Content-Type": "image/svg+xml",
            "Content-Security-Policy": "default-src 'none'",
          },
        });
      }
      if (path[0] === "labels" && path[1])
        return reply(await business.label(user, path[1]));
      if (path[0] === "barcodes" && path[1]) {
        await business.label(user, path[1]);
        return new Response(business.barcodeSvg(path[1]), {
          headers: {
            ...headers,
            "Content-Type": "image/svg+xml",
            "Content-Security-Policy":
              "default-src 'none'; style-src 'unsafe-inline'",
          },
        });
      }
      if (route === "session") return reply(user);
      if (route === "shops") return reply(await business.shops(user));
      if (route === "inventory")
        return reply(
          await business.inventory(
            user,
            shop,
            url.searchParams.get("deleted") === "true",
          ),
        );
      if (route === "sold-items")
        return reply(
          await business.soldItems(
            user,
            shop,
            Number(url.searchParams.get("offset") ?? 0),
            url.searchParams.get("q") ?? "",
          ),
        );
      if (route === "exchanges")
        return reply(
          await business.exchanges(
            user,
            shop,
            url.searchParams.get("period") ?? "all",
            url.searchParams.get("q") ?? "",
            Number(url.searchParams.get("offset") ?? 0),
          ),
        );
      if (route === "sales") return reply(await business.sales(user, shop));
      if (path[0] === "sales" && path[1])
        return reply(await business.getSale(user, path[1]));
      if (route === "statistics")
        return reply(
          await business.statistics(
            user,
            shop,
            url.searchParams.get("period") ?? "month",
          ),
        );
      if (route === "finances")
        return reply(
          await business.finances(
            user,
            shop,
            url.searchParams.get("period") ?? "all",
          ),
        );
      if (route === "requests")
        return reply(await business.requests(user, shop));
      if (path[0] === "evidence" && path[1]) {
        const f = await business.requestEvidence(user, path[1]);
        return new Response(f.bytes, {
          headers: {
            ...headers,
            "Content-Type": "application/octet-stream",
            "Content-Disposition": `attachment; filename="${f.name.replace(/["\r\n]/g, "_")}"`,
          },
        });
      }
      if (route === "staff") {
        business.manager(user);
        return reply(
          await business.database().user.findMany({
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              shopId: true,
              disabled: true,
            },
            orderBy: { name: "asc" },
          }),
        );
      }
      if (route === "audit") {
        if (user.role !== "admin")
          throw new business.BusinessError("Admin access required", 403);
        return reply(
          await business
            .database()
            .auditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
        );
      }
    }
    if (method === "POST" && path[0] === "images" && path[1]) {
      business.manager(user);
      const bytes = await limitedBody(request, 2 * 1024 * 1024);
      return reply(
        await business.saveImage(
          user,
          path[1],
          bytes,
          request.headers.get("content-type") ?? "",
        ),
      );
    }
    if (method === "DELETE" && path[0] === "products" && path.length === 2)
      return reply(await business.setProductDeleted(user, path[1], true));
    if (
      method === "PATCH" &&
      path[0] === "products" &&
      path.length === 3 &&
      path[2] === "restore"
    )
      return reply(await business.setProductDeleted(user, path[1], false));
    const input = JSON.parse(
      (
        await limitedBody(request, route === "stock" ? 512 * 1024 : 65536)
      ).toString(),
    );
    if (method === "DELETE" && path[0] === "staff" && path.length === 2)
      return reply(await business.deleteStaff(user, path[1], input));
    if (method === "POST") {
      if (route === "maintenance/clear-business-data")
        return reply(await business.clearBusinessData(user, input));
      if (route === "labels-printed")
        return reply(await business.markLabelsPrinted(user, input));
      if (route === "products")
        return reply(await business.saveProduct(user, input), 201);
      if (route === "quick-stock")
        return reply(await business.quickStock(user, input), 201);
      if (route === "stock")
        return reply(await business.receiveStock(user, input), 201);
      if (route === "sales")
        return reply(await business.createSale(user, input), 201);
      if (path[0] === "sales" && path[2] === "pay")
        return reply(await business.paySale(user, path[1], input));
      if (route === "employees")
        return reply(await business.addEmployee(user, input), 201);
      if (route === "salaries")
        return reply(await business.paySalary(user, input), 201);
      if (route === "expenses")
        return reply(await business.addExpense(user, input), 201);
      if (route === "staff")
        return reply(await business.createStaff(user, input), 201);
    }
    if (method === "PATCH") {
      if (path[0] === "sales" && path[1])
        return reply(await business.correctBill(user, path[1], input));
      if (path[0] === "expenses" && path[1])
        return reply(await business.correctExpense(user, path[1], input));
      if (path[0] === "salaries" && path[1])
        return reply(await business.correctSalary(user, path[1], input));
      if (path[0] === "devices" && path[1])
        return reply(await business.updateDevice(user, path[1], input));
      if (path[0] === "products" && path[1])
        return reply(await business.saveProduct(user, input, path[1]));
      if (route === "shops") return reply(await business.saveShop(user, input));
      if (path[0] === "requests" && path[1])
        return reply(await business.updateRequest(user, path[1], input));
      if (path[0] === "staff" && path[1]) {
        business.manager(user);
        const target = await business
          .database()
          .user.findUniqueOrThrow({ where: { id: path[1] } });
        if (
          target.id === user.id ||
          target.role === "admin" ||
          (user.role !== "admin" && target.role !== "worker")
        )
          throw new business.BusinessError(
            "This account cannot be disabled here",
            403,
          );
        if (typeof input.disabled !== "boolean")
          throw new business.BusinessError("Choose an account status");
        await business.atomic(async (tx) => {
          await tx.user.update({
            where: { id: target.id },
            data: { disabled: input.disabled },
          });
          await tx.session.deleteMany({ where: { userId: target.id } });
          await tx.auditEvent.create({
            data: {
              actorId: user.id,
              action: "STAFF_ACCESS_UPDATED",
              entityId: target.id,
              details: { disabled: input.disabled },
            },
          });
        });
        return reply({ ok: true });
      }
    }
    throw new business.BusinessError("Endpoint not found", 404);
  } catch (error) {
    if (error instanceof business.BusinessError)
      return reply({ error: error.message }, error.status);
    const e = error as {
      name?: string;
      code?: string;
      issues?: { message: string }[];
    };
    if (e.name === "ZodError")
      return reply(
        {
          error: e.issues?.map((i) => i.message).join("; ") ?? "Invalid input",
        },
        400,
      );
    if (e.code === "P2002")
      return reply(
        {
          error:
            "This barcode, serial, colour/storage combination, reference or salary period already exists",
        },
        409,
      );
    if (e.code === "P2025") return reply({ error: "Record not found" }, 404);
    if (error instanceof SyntaxError)
      return reply({ error: "Invalid request data" }, 400);
    console.error("Business operation failed", { name: e.name, code: e.code });
    return reply(
      {
        error:
          "The operation could not be completed. Check the server configuration and try again.",
      },
      500,
    );
  }
}
export const GET = handle;
export const POST = handle;
export const PATCH = handle;

export const DELETE = handle;
