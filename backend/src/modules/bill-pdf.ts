import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import { getSale } from "./business.ts";
import type { Actor } from "../lib/policy.ts";
import { DEFAULT_MOBILE_TERMS } from "../lib/billing-copy.ts";
export async function billPdf(actor: Actor, id: string) {
  const bill = await getSale(actor, id);
  const shop = bill.shopSnapshot as {
    name: string;
    address: string;
    phone: string;
  };
  const pdf = await PDFDocument.create();
  pdf.setTitle(bill.number);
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
    text(shop.name, 42, y, 14, true);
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
  for (const line of lines(shop.name, 420, 19)) {
    text(line, 124, y, 19, true);
    y -= 24;
  }
  for (const line of lines(shop.address, 420, 9)) {
    text(line, 124, y, 9);
    y -= 13;
  }
  if (shop.phone) {
    text(`Tel: ${shop.phone}`, 124, y, 10);
    y -= 14;
  }
  y = Math.min(y - 24, 705);
  text(bill.status === "PAID" ? "PAYMENT RECEIPT" : "INVOICE", 42, y, 15, true);
  text(bill.status === "PAID" ? "PAID" : "NOT PAID", 464, y, 12, true);
  y -= 22;
  paragraph(
    `Bill: ${bill.number}    Date: ${new Date(bill.createdAt).toLocaleDateString("en-GB", { timeZone: "Asia/Colombo" })}`,
  );
  if (bill.customer || bill.phone)
    paragraph(
      `Customer: ${[bill.customer, bill.phone].filter(Boolean).join(" / ")}`,
    );
  y -= 12;
  text("Item", 42, y, 10, true);
  text("Qty", 350, y, 10, true);
  text("Unit (LKR)", 391, y, 10, true);
  text("Amount (LKR)", 476, y, 10, true);
  y -= 19;
  const money = (value: number) => (value / 100).toFixed(2);
  for (const line of bill.lines) {
    const identifiers = line.identifiers as {
      serial: string;
      imei: string | null;
      imei2: string | null;
    }[];
    const details = [
      ...lines(line.name, 285, 10),
      ...identifiers.flatMap((u) =>
        lines(
          u.imei
            ? `IMEI: ${u.imei}${u.imei2 ? ` / ${u.imei2}` : ""}`
            : `Serial: ${u.serial}`,
          285,
          8,
        ),
      ),
      ...lines(`Warranty: ${line.warranty}`, 285, 8),
    ];
    ensure(Math.min(details.length * 14 + 10, 650));
    text(String(line.quantity), 355, y, 9);
    text(money(line.unitPrice), 392, y, 9);
    text(money(line.unitPrice * line.quantity), 482, y, 9);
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
  ensure(65);
  text("TOTAL (LKR)", 345, y, 12, true);
  text(money(bill.total), 477, y, 12, true);
  y -= 25;
  paragraph(
    `Payment: ${bill.status === "PAID" ? bill.paymentMethod || "Paid" : "Not received"}${bill.paymentMethod === "TRANSFER" && bill.paymentReference ? ` / ${bill.paymentReference}` : ""}`,
  );
  y -= 16;
  ensure(50);
  text("Terms and conditions", 42, y, 11, true);
  y -= 18;
  paragraph(bill.termsSnapshot || DEFAULT_MOBILE_TERMS, 511, 8);
  ensure(100);
  y = Math.min(y - 60, 105);
  page.drawLine({ start: { x: 42, y }, end: { x: 235, y }, thickness: 0.5 });
  page.drawLine({ start: { x: 360, y }, end: { x: 553, y }, thickness: 0.5 });
  text("Authorized signature", 85, y - 16, 9);
  text("Customer signature", 405, y - 16, 9);
  return pdf.save();
}
