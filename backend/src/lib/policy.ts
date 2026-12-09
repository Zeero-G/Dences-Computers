export type Actor = { id: string; role: string; shopId: string | null };
export class BusinessError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function manager(actor: Actor) {
  if (!["owner", "admin"].includes(actor.role))
    throw new BusinessError("Owner or admin access required", 403);
}
export function shopAccess(actor: Actor, shopId: string) {
  if (!["worker", "owner", "admin"].includes(actor.role))
    throw new BusinessError("Staff access required", 403);
  if (actor.role === "worker" && actor.shopId !== shopId)
    throw new BusinessError("This shop is outside your access", 403);
}
export function minorUnits(value: string): number {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value))
    throw new BusinessError(
      "Use a positive LKR amount with at most two decimal places",
    );
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
