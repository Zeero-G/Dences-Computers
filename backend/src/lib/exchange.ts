// Business reporting rule confirmed by the owner: exchange balance + phone margin.
// Legacy exchanges that received stock retain their original margin-only reporting.
export function exchangeBalance(exchange: unknown): number {
  if (!exchange || typeof exchange !== "object") return 0;
  const row = exchange as { kind?: string; balance?: unknown };
  return row.kind === "BILL_ONLY" &&
    typeof row.balance === "number" &&
    Number.isSafeInteger(row.balance)
    ? row.balance
    : 0;
}
export function saleEarnings(sale: {
  total: number;
  cost: number;
  exchange: unknown;
}) {
  const phoneMargin = sale.total - sale.cost;
  const exchangeCollected = exchangeBalance(sale.exchange);
  return {
    phoneMargin,
    exchangeCollected,
    profit: phoneMargin + exchangeCollected,
  };
}
