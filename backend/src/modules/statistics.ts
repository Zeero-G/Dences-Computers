import { exchangeBalance } from "../lib/exchange.ts";
import { database } from "../lib/db.ts";
import { BusinessError, shopAccess, type Actor } from "../lib/policy.ts";
import { reportStart } from "./business.ts";
const local = (date: Date) => new Date(date.getTime() + 330 * 60_000);
const day = (date: Date) => local(date).toISOString().slice(0, 10);
export async function statistics(
  actor: Actor,
  shopId: string,
  period = "month",
  now = new Date(),
) {
  if (actor.role !== "admin")
    throw new BusinessError("Admin access required", 403);
  shopAccess(actor, shopId);
  if (!["day", "week", "month"].includes(period))
    throw new BusinessError("Choose day, week or month");
  const start = reportStart(period, now)!;
  const range = { gte: start, lte: now };
  const data = await database().$transaction(
    async (tx) => {
      await tx.shop.findUniqueOrThrow({
        where: { id: shopId },
        select: { id: true },
      });
      const [sales, lines, expenses, salaries, products] = await Promise.all([
        tx.sale.findMany({
          where: { shopId, status: "PAID", paidAt: range },
          select: { total: true, cost: true, paidAt: true, exchange: true },
        }),
        tx.$queryRaw<
          {
            productId: string;
            name: string;
            quantity: bigint;
            revenue: bigint;
            discount: bigint;
          }[]
        >`
        SELECT l."productId", MIN(l.name) AS name, SUM(l.quantity)::bigint AS quantity,
        SUM(l.quantity::bigint * l."unitPrice")::bigint AS revenue,
        SUM(l.quantity::bigint * GREATEST(l."catalogPrice" - l."unitPrice", 0))::bigint AS discount
        FROM "SaleLine" l JOIN "Sale" s ON s.id = l."saleId"
        WHERE s."shopId" = ${shopId} AND s.status = 'PAID' AND s."paidAt" >= ${start.toISOString()}::timestamp AND s."paidAt" <= ${now.toISOString()}::timestamp
        GROUP BY l."productId"`,
        tx.expense.findMany({
          where: { shopId, createdAt: range },
          select: { amount: true, createdAt: true },
        }),
        tx.salaryPayment.findMany({
          where: { employee: { shopId }, createdAt: range },
          select: { amount: true, createdAt: true },
        }),
        tx.product.findMany({
          where: { shopId },
          select: {
            id: true,
            name: true,
            groupName: true,
            color: true,
            storage: true,
            category: true,
            deletedAt: true,
            lowStock: true,
            lots: { select: { remaining: true } },
          },
        }),
      ]);
      return { sales, lines, expenses, salaries, products };
    },
    { isolationLevel: "RepeatableRead" },
  );
  const products = new Map(data.products.map((p) => [p.id, p]));
  const items = data.lines
    .map((line) => {
      const p = products.get(line.productId);
      return {
        productId: line.productId,
        name: p?.groupName || p?.name || line.name,
        option: p ? [p.color, p.storage].filter(Boolean).join(" · ") : "",
        category: p?.category || "Other",
        quantity: Number(line.quantity),
        revenue: Number(line.revenue),
        discount: Number(line.discount),
        available: p?.deletedAt
          ? 0
          : (p?.lots.reduce((sum, lot) => sum + lot.remaining, 0) ?? 0),
        lowStock: p?.lowStock ?? 0,
        deleted: !!p?.deletedAt,
      };
    })
    .sort(
      (a, b) =>
        b.quantity - a.quantity ||
        b.revenue - a.revenue ||
        a.name.localeCompare(b.name),
    );
  const income = data.sales.reduce((sum, s) => sum + s.total, 0);
  const exchangeCollected = data.sales.reduce(
    (sum, s) => sum + exchangeBalance(s.exchange),
    0,
  );
  const cashCollected = data.sales.reduce(
    (sum, s) =>
      sum +
      (s.exchange
        ? s.total - Number((s.exchange as { value: number }).value)
        : s.total),
    0,
  );
  const stockCost = data.sales.reduce((sum, s) => sum + s.cost, 0);
  const expenses = data.expenses.reduce((sum, r) => sum + r.amount, 0);
  const salaries = data.salaries.reduce((sum, r) => sum + r.amount, 0);
  const midnight = (d: Date) =>
    Date.UTC(
      local(d).getUTCFullYear(),
      local(d).getUTCMonth(),
      local(d).getUTCDate(),
    );
  const count =
    period === "day"
      ? local(now).getUTCHours() + 1
      : (midnight(now) - midnight(start)) / 86_400_000 + 1;
  const key = (d: Date) =>
    period === "day" ? local(d).toISOString().slice(0, 13) : day(d);
  const trend = Array.from({ length: count }, (_, i) => {
    const date = new Date(
      start.getTime() + i * (period === "day" ? 3_600_000 : 86_400_000),
    );
    return {
      key: key(date),
      label: new Intl.DateTimeFormat("en-LK", {
        timeZone: "Asia/Colombo",
        ...(period === "day"
          ? { hour: "numeric", hour12: true }
          : { month: "short", day: "numeric" }),
      }).format(date),
      income: 0,
      expenses: 0,
      exchangeCollected: 0,
    };
  });
  const buckets = new Map(trend.map((r) => [r.key, r]));
  for (const sale of data.sales) {
    const row = sale.paidAt ? buckets.get(key(sale.paidAt)) : null;
    if (row) {
      row.income += sale.total;
      row.exchangeCollected += exchangeBalance(sale.exchange);
    }
  }
  for (const expense of [...data.expenses, ...data.salaries]) {
    const row = buckets.get(key(expense.createdAt));
    if (row) row.expenses += expense.amount;
  }
  const categories = [...new Set(items.map((i) => i.category))]
    .map((name) => ({
      name,
      quantity: items
        .filter((i) => i.category === name)
        .reduce((sum, i) => sum + i.quantity, 0),
      revenue: items
        .filter((i) => i.category === name)
        .reduce((sum, i) => sum + i.revenue, 0),
    }))
    .sort((a, b) => b.quantity - a.quantity);
  return {
    period,
    start: start.toISOString(),
    end: now.toISOString(),
    totals: {
      income,
      stockCost,
      expenses,
      salaries,
      phoneMargin: income - stockCost,
      exchangeCollected,
      cashCollected,
      grossProfit: income - stockCost + exchangeCollected,
      profit: income - stockCost + exchangeCollected - expenses - salaries,
      paidBills: data.sales.length,
      units: items.reduce((sum, i) => sum + i.quantity, 0),
      discount: items.reduce((sum, i) => sum + i.discount, 0),
      averageBill: data.sales.length
        ? Math.round(income / data.sales.length)
        : 0,
    },
    trend,
    items,
    categories,
    restock: items.filter((i) => !i.deleted && i.available <= i.lowStock),
    noSales: data.products
      .filter(
        (p) =>
          !p.deletedAt &&
          !items.some((i) => i.productId === p.id) &&
          p.lots.some((l) => l.remaining > 0),
      )
      .map((p) => ({
        productId: p.id,
        name: p.groupName || p.name,
        available: p.lots.reduce((sum, l) => sum + l.remaining, 0),
      }))
      .sort((a, b) => b.available - a.available)
      .slice(0, 10),
  };
}
