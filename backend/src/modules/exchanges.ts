import { Prisma } from "../generated/prisma/client.ts";
import { database } from "../lib/db.ts";
import { BusinessError, shopAccess, type Actor } from "../lib/policy.ts";
import { saleEarnings } from "../lib/exchange.ts";
import { reportStart } from "./business.ts";

export async function exchanges(
  actor: Actor,
  shopId: string,
  period = "all",
  query = "",
  offset = 0,
) {
  shopAccess(actor, shopId);
  if (!Number.isInteger(offset) || offset < 0 || offset > 100000)
    throw new BusinessError("Invalid exchange page");
  const q = query.trim().slice(0, 150);
  const start = reportStart(period);
  const rows = await database().sale.findMany({
    where: {
      shopId,
      status: "PAID",
      exchange: { not: Prisma.DbNull },
      ...(start ? { paidAt: { gte: start } } : {}),
      ...(q
        ? {
            OR: [
              { number: { contains: q, mode: "insensitive" } },
              { customer: { contains: q, mode: "insensitive" } },
              { phone: { contains: q } },
              {
                exchange: {
                  path: ["name"],
                  string_contains: q,
                  mode: "insensitive",
                },
              },
              { exchange: { path: ["imei"], string_contains: q } },
              { exchange: { path: ["imei2"], string_contains: q } },
              {
                lines: {
                  some: {
                    OR: [
                      { name: { contains: q, mode: "insensitive" } },
                      { barcode: { contains: q } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    },
    orderBy: [{ paidAt: "desc" }, { id: "desc" }],
    skip: offset,
    take: 26,
    select: {
      id: true,
      number: true,
      customer: true,
      phone: true,
      total: true,
      cost: true,
      paidAt: true,
      exchange: true,
      paymentMethod: true,
      paymentReference: true,
      lines: {
        select: {
          name: true,
          barcode: true,
          unitPrice: true,
          quantity: true,
          identifiers: true,
        },
      },
    },
  });
  const canViewProfit = ["owner", "admin"].includes(actor.role);
  return {
    canViewProfit,
    hasMore: rows.length > 25,
    offset,
    items: rows.slice(0, 25).map(({ cost, ...row }) => ({
      ...row,
      ...(canViewProfit ? { cost, ...saleEarnings({ ...row, cost }) } : {}),
    })),
  };
}
