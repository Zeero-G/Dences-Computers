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
  stockGroup: text(100).default(""),
  condition: z.enum(["New", "Used"]),
  barcode: z
    .string()
    .regex(/^[A-Z0-9-]{4,40}$/)
    .optional(),
  serialized: z.boolean(),
  sellingPrice: minor.optional(),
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
  storage: text(100).default(""),
  groupName: text(150).default(""),
  warranty: text(500).default("No warranty"),
  specs: z
    .array(z.tuple([text(100), text(500)]))
    .max(30)
    .default([]),
});
export const deviceDetailsInput = z.object({
  unitCost: minor.optional(),
  color: text(100).optional(),
  storage: text(100).optional(),
  importCountry: text(100).default(""),
  grade: z.enum(["", "AA", "A", "AB", "B"]).default(""),
  sellingPrice: minor.positive().optional(),
  osVersion: text(50).default(""),
  batteryHealth: z.number().int().min(0).max(100).nullable().default(null),
  warranty: text(500).nullable().default(null),
});
export const stockInput = z.object({
  warranty: text(500).min(1).optional(),
  productId: id,
  quantity: z.number().int().min(1).max(10000),
  unitCost: minor,
  sellingPrice: minor.positive().optional(),
  supplier: text().default(""),
  reference: text().default(""),
  operationId,
  units: z
    .array(
      deviceDetailsInput.extend({
        serial: text(100).default(""),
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
export const exchangeInput = z.object({
  name: text(150).min(1, "Choose or enter the customer phone model"),
  brand: text(100).min(1, "Enter the customer phone brand"),
  imei: z.string().regex(/^\d{15}$/, "Enter a 15-digit IMEI"),
  imei2: z
    .string()
    .regex(/^\d{15}$/)
    .optional(),
  value: minor.positive(),
  color: text(100).min(1),
  storage: text(100).min(1),
  grade: z.enum(["AA", "A", "AB", "B"]),
  osVersion: text(50).default(""),
  batteryHealth: z.number().int().min(0).max(100).nullable().default(null),
  importCountry: text(100).default(""),
  notes: text(1000).default(""),
  verified: z.literal(true, "Confirm the phone inspection and payment/refund"),
});
export const saleInput = z.object({
  exchange: exchangeInput.optional(),
  shopId: id,
  operationId,
  customerAddress: text(500).min(1, "Customer address is required"),
  customer: text(150).min(1, "Customer name is required"),
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9 ()-]{7,30}$/, "Enter a valid customer phone number"),
  paid: z.boolean(),
  method: z.enum(["CASH", "CARD", "TRANSFER"]),
  reference: text(100).default(""),
  lines: z
    .array(
      z.object({
        barcode: text(100).min(1),
        quantity: z.number().int().min(1).max(1000),
        unitPrice: minor.optional(),
        warranty: text(500).min(1),
        batteryWarranty: text(500).default(""),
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
  userId: id,
  legacyEmployeeId: id.optional(),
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
  description: text(2000).default(""),
  amount: minor.positive(),
});
export const shopInput = z.object({
  newPhoneWarranty: text(500).optional(),
  accessoryWarranty: text(500).optional(),
  billTerms: text(3000).optional(),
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

const correctionFields = {
  operationId,
  version: z.number().int().min(0),
  reason: text(500).min(3, "Explain the correction"),
};
export const expenseCorrectionInput = expenseInput
  .omit({ shopId: true, operationId: true })
  .extend(correctionFields);
export const salaryCorrectionInput = salaryInput
  .omit({ operationId: true })
  .extend(correctionFields);
export const billCorrectionInput = saleInput
  .omit({ shopId: true, operationId: true, paid: true, lines: true })
  .extend({
    ...correctionFields,
    paymentVerified: z.boolean().default(false),
    lines: z
      .array(
        z.object({
          originalId: id.optional(),
          barcode: text(100).min(1),
          quantity: z.number().int().min(1).max(1000),
          unitPrice: minor,
          warranty: text(500).min(1),
          batteryWarranty: text(500).optional(),
        }),
      )
      .min(1)
      .max(100),
  });
