import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import { getSale } from "./business.ts";
import type { Actor } from "../lib/policy.ts";
import { DEFAULT_MOBILE_TERMS, splitBillTerms } from "../lib/billing-copy.ts";
export async function billPdf(actor: Actor, id: string) {
  const bill = await getSale(actor, id);
  const shop = bill.shopSnapshot as {
    name: string;
    address: string;
    phone: string;
  };
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Invoice ${bill.number}`);
  const regular = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedJpg(
    await readFile(process.cwd() + "/public/brand/dences-original.jpg"),
  );
  let page: PDFPage,
    y = 0;
  const clean = (value: string) =>
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7E]/g, " ");
  function text(
    value: string,
    x: number,
    top: number,
    size = 10,
    strong = false,
  ) {
    page.drawText(clean(value), {
      x,
      y: top,
      size,
      font: strong ? bold : regular,
      color: rgb(0.08, 0.08, 0.08),
    });
  }
  function lines(value: string, width: number, size = 10) {
    const result: string[] = [];
    for (const paragraph of value.split("\n")) {
      let line = "";
      for (const word of clean(paragraph).split(/\s+/)) {
        if (
          regular.widthOfTextAtSize(line + " " + word, size) > width &&
          line
        ) {
          result.push(line);
          line = "";
        }
        // Split long identifiers rather than overflowing the page.
        if (regular.widthOfTextAtSize(word, size) > width) {
          if (line) {
            result.push(line);
            line = "";
          }
          let fragment = "";
          for (const character of word) {
            if (regular.widthOfTextAtSize(fragment + character, size) > width) {
              result.push(fragment);
              fragment = "";
            }
            fragment += character;
          }
          line = fragment;
        } else line += (line ? " " : "") + word;
      }
      result.push(line);
    }
    return result;
  }
  function newPage() {
    page = pdf.addPage([595.276, 841.89]);
    y = 796;
    text("Dences Computers & Mobile", 42, y, 14, true);
    text(bill.number, 400, y, 9);
    y -= 28;
  }
  function ensure(height: number) {
    if (y - height < 55) newPage();
  }
  function paragraph(value: string, width = 511, size = 9) {
    for (const line of lines(value, width, size)) {
      ensure(size + 5);
      text(line, 42, y, size);
      y -= size + 5;
    }
  }
  page = pdf.addPage([595.276, 841.89]);
  y = 798;
  page.drawImage(logo, { x: 42, y: 738, width: 64, height: 64 });
  for (const line of lines("Dences Computers & Mobile", 420, 19)) {
    text(line, 124, y, 19, true);
    y -= 24;
  }
  for (const line of lines(shop.address, 420, 9)) {
    text(line, 124, y, 9);
    y -= 13;
  }
  const phone = bill.billPhone || shop.phone;
  if (phone) {
    text(`Tel: ${phone}`, 124, y, 10);
    y -= 14;
  }
  y = Math.min(y - 24, 705);
  text(bill.status === "PAID" ? "PAYMENT RECEIPT" : "INVOICE", 42, y, 15, true);
  text(bill.status === "PAID" ? "PAID" : "NOT PAID", 464, y, 12, true);
  y -= 22;
  paragraph(
    `Invoice ${bill.number}    Date: ${new Date(bill.createdAt).toLocaleDateString("en-GB", { timeZone: "Asia/Colombo" })}`,
  );
  if (bill.version > 0) paragraph(`Corrected bill / Revision ${bill.version}`);
  if (bill.customer || bill.phone)
    paragraph(
      `Customer: ${[bill.customer, bill.phone].filter(Boolean).join(" / ")}`,
    );
  paragraph(`Address: ${bill.customerAddress || "Not recorded"}`);
  paragraph(
    `Billed by: ${bill.workerName || "Not recorded"} / Sold by: ${bill.soldByName || (bill.status === "PAID" ? "Not recorded" : "Awaiting payment")}`,
  );
  y -= 12;
  text("Item", 42, y, 10, true);
  text("Qty", 290, y, 8, true);
  text("Unit (LKR)", 333, y, 8, true);
  text("Discount", 410, y, 8, true);
  text("Amount (LKR)", 493, y, 8, true);
  y -= 19;
  const money = (value: number) => (value / 100).toFixed(2);
  for (const line of bill.lines) {
    const identifiers = line.identifiers as {
      batteryHealth?: number | null;
      grade?: string;
      color?: string;
      storage?: string;
      receivedAt?: string;
      serial: string;
      imei: string | null;
      imei2: string | null;
    }[];
    const details = [
      ...lines(line.name, 230, 10),
      ...identifiers.flatMap((u) =>
        lines(
          u.imei
            ? `IMEI: ${u.imei}${u.imei2 ? ` / ${u.imei2}` : ""}`
            : `Serial: ${u.serial}`,
          230,
          8,
        ),
      ),
      ...identifiers.flatMap((u) =>
        lines(
          [
            u.color,
            u.storage,
            u.grade ? `Grade ${u.grade}` : "",
            u.batteryHealth != null ? `Battery ${u.batteryHealth}%` : "",
          ]
            .filter(Boolean)
            .join(" / "),
          230,
          8,
        ),
      ),
      ...lines(`Warranty: ${line.warranty}`, 230, 8),
      ...(line.batteryWarranty
        ? lines(`Battery warranty: ${line.batteryWarranty}`, 230, 8)
        : []),
    ];
    ensure(Math.min(details.length * 14 + 10, 650));
    text(String(line.quantity), 295, y, 8);
    const number = (value: string, right: number) =>
      text(value, right - regular.widthOfTextAtSize(value, 8), y, 8);
    number(money(Math.max(line.catalogPrice, line.unitPrice)), 390);
    number(
      line.unitPrice < line.catalogPrice
        ? money(line.catalogPrice - line.unitPrice)
        : "-",
      465,
    );
    number(money(line.unitPrice * line.quantity), 553);
    for (const [index, detail] of details.entries()) {
      ensure(14);
      text(detail, 42, y, index === 0 ? 10 : 8, index === 0);
      y -= 14;
    }
    y -= 7;
    page.drawLine({
      start: { x: 42, y },
      end: { x: 553, y },
      thickness: 0.5,
      color: rgb(0.85, 0.85, 0.85),
    });
    y -= 18;
  }
  const discount = bill.lines.reduce(
    (sum, line) =>
      sum + Math.max(0, line.catalogPrice - line.unitPrice) * line.quantity,
    0,
  );
  if (discount) paragraph(`Total discount: LKR ${money(discount)}`);
  ensure(65);
  text(bill.exchange ? "PHONE PRICE (LKR)" : "TOTAL (LKR)", 335, y, 12, true);
  text(money(bill.total), 477, y, 12, true);
  y -= 25;
  if (bill.exchange) {
    const exchange = bill.exchange as {
      name: string;
      imei2?: string;
      color?: string;
      storage?: string;
      grade?: string;
      osVersion?: string;
      batteryHealth?: number | null;
      importCountry?: string;
      notes?: string;
      imei: string;
      value: number;
      balance: number;
    };
    paragraph(
      `Customer phone: ${[exchange.name, exchange.color, exchange.storage].filter(Boolean).join(" / ")}`,
    );
    paragraph(
      `IMEI: ${exchange.imei}${exchange.imei2 ? ` / ${exchange.imei2}` : ""}`,
    );
    const details = [
      exchange.grade ? `Grade ${exchange.grade}` : "",
      exchange.osVersion,
      exchange.batteryHealth != null
        ? `Battery ${exchange.batteryHealth}%`
        : "",
      exchange.importCountry,
    ]
      .filter(Boolean)
      .join(" / ");
    if (details) paragraph(details);
    if (exchange.notes) paragraph(exchange.notes);
    paragraph(`Agreed customer phone value: LKR ${money(exchange.value)}`);
    paragraph(
      `${exchange.balance < 0 ? "Refund paid" : exchange.balance > 0 ? "Balance paid by customer" : "Even exchange"}: LKR ${money(Math.abs(exchange.balance))}`,
    );
  }
  paragraph(
    `Payment: ${bill.status === "PAID" ? bill.paymentMethod || "Paid" : "Not received"}${bill.paymentMethod === "TRANSFER" && bill.paymentReference ? ` / ${bill.paymentReference}` : ""}`,
  );
  if (pdf.getPageCount() % 2 === 0) pdf.addPage([595.276, 841.89]);
  newPage();
  ensure(50);
  text("Terms & Conditions", 42, y, 11, true);
  y -= 18;
  const terms = splitBillTerms(bill.termsSnapshot || DEFAULT_MOBILE_TERMS);
  if (terms.introduction) paragraph(terms.introduction, 511, 8);
  for (const clause of terms.clauses) paragraph(`* ${clause}`, 511, 8);
  ensure(100);
  y = Math.min(y - 60, 105);
  page.drawLine({ start: { x: 42, y }, end: { x: 235, y }, thickness: 0.5 });
  page.drawLine({ start: { x: 360, y }, end: { x: 553, y }, thickness: 0.5 });
  text("Authorized signature", 85, y - 16, 9);
  text("Customer signature", 405, y - 16, 9);
  return pdf.save();
}
