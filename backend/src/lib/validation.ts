import { z } from "zod";
const text = (max = 200) => z.string().trim().max(max);
const id = z.string().min(1).max(100);
const minor = z.number().int().min(0).max(999999999);
export const operationId = z.uuid();
export const productInput = z.object({
  shopId: id,
  name: text().min(1),
  brand: text(100),
  category: z.enum(["Laptops", "Phones", "Accessories"]),
  condition: z.enum(["New", "Used"]),
  barcode: z
    .string()
    .regex(/^[A-Z0-9-]{4,40}$/)
    .optional(),
  serialized: z.boolean(),
  sellingPrice: minor,
  lowStock: z.number().int().min(0).max(10000),
  published: z.boolean(),
  image: z
    .string()
    .regex(
      /^(?:[a-zA-Z0-9_-]+\.(svg|webp|png|jpg|jpeg)|\/api\/business\/images\/[a-zA-Z0-9_-]+)$/,
    )
    .default("placeholder.svg"),
  summary: text(2000),
  color: text(100),
  warranty: text(500).default("No warranty"),
  specs: z
    .array(z.tuple([text(100), text(500)]))
    .max(30)
    .default([]),
});
export const stockInput = z.object({
  productId: id,
  quantity: z.number().int().min(1).max(10000),
  unitCost: minor,
  supplier: text(),
  reference: text(),
  operationId,
  units: z
    .array(
      z.object({
        serial: text(100).min(1),
        imei: z
          .string()
          .regex(/^\d{15}$/)
          .optional(),
        imei2: z
          .string()
          .regex(/^\d{15}$/)
          .optional(),
      }),
    )
    .max(500)
    .default([]),
});
export const saleInput = z.object({
  shopId: id,
  operationId,
  customer: text(150).default(""),
  phone: text(30).default(""),
  paid: z.boolean(),
  method: z.enum(["CASH", "CARD", "TRANSFER"]).optional(),
  reference: text(100).default(""),
  lines: z
    .array(
      z.object({
        barcode: text(100).min(1),
        quantity: z.number().int().min(1).max(1000),
        unitPrice: minor.optional(),
      }),
    )
    .min(1)
    .max(100),
});
export const paymentInput = z.object({
  method: z.enum(["CASH", "CARD", "TRANSFER"]),
  reference: text(100).default(""),
});
export const employeeInput = z.object({
  shopId: id,
  name: text(150).min(1),
  monthlySalary: minor,
});
export const salaryInput = paymentInput.extend({
  employeeId: id,
  operationId,
  period: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),
  amount: minor.positive(),
});
export const expenseInput = paymentInput.extend({
  shopId: id,
  operationId,
  title: text().min(1),
  amount: minor.positive(),
});
export const shopInput = z.object({
  id,
  name: text(150).min(1),
  address: text(500).min(1),
  phone: text(30),
});
export const staffInput = z.object({
  name: text(150).min(1),
  email: z.email().max(150),
  password: z.string().min(12).max(128),
  role: z.enum(["worker", "owner", "admin"]),
  shopId: id.nullable(),
});
export const requestInput = z
  .object({
    operationId,
    kind: z.enum(["order", "quotation", "contact"]),
    name: text(100).min(1),
    phone: z.string().regex(/^[+0-9 ()-]{7,30}$/),
    email: z.union([z.email().max(150), z.literal("")]).default(""),
    address: text(500).default(""),
    delivery: z.enum(["Delivery", "Shop pickup", ""]).default(""),
    message: text(2000).default(""),
    paymentReference: text(100).default(""),
    lines: z
      .array(z.object({ id, quantity: z.number().int().min(1).max(100) }))
      .max(50),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "order" && !value.lines.length)
      ctx.addIssue({ code: "custom", message: "Select at least one item" });
    if (
      value.kind === "order" &&
      value.delivery === "Delivery" &&
      !value.address
    )
      ctx.addIssue({ code: "custom", message: "Delivery address is required" });
    if (value.kind !== "order" && !value.message)
      ctx.addIssue({ code: "custom", message: "Tell us what you need" });
  });
