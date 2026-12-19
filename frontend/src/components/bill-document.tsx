"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { BillEditor } from "./bill-editor";
import { Printer, ArrowLeft } from "lucide-react";
import {
  DEFAULT_MOBILE_TERMS,
  splitBillTerms,
} from "../../../backend/src/lib/billing-copy";
import { staffApi, cash } from "@/lib/staff-api";
export type Bill = {
  shopId: string;
  version: number;
  allocationVerified?: boolean;
  canEdit?: boolean;
  revisions?: {
    version: number;
    actorName: string;
    reason: string;
    createdAt: string;
  }[];
  id: string;
  number: string;
  status: string;
  total: number;
  exchange?: {
    name: string;
    brand?: string;
    color?: string;
    storage?: string;
    grade?: string;
    osVersion?: string;
    batteryHealth?: number | null;
    importCountry?: string;
    imei2?: string;
    notes?: string;
    imei: string;
    value: number;
    balance: number;
  } | null;
  customerAddress: string;
  workerName: string;
  soldByName: string;
  customer: string;
  phone: string;
  billPhone?: string;
  createdAt: string;
  termsSnapshot?: string;
  paidAt: string | null;
  paymentMethod: string | null;
  paymentReference: string;
  shopSnapshot: { name: string; address: string; phone: string };
  lines: {
    id: string;
    name: string;
    barcode: string;
    quantity: number;
    unitPrice: number;
    catalogPrice: number;
    condition: string;
    warranty: string;
    batteryWarranty?: string;
    unitIds?: string[];
    identifiers: {
      batteryHealth?: number | null;
      grade?: string;
      color?: string;
      storage?: string;
      receivedAt?: string;
      serial: string;
      imei: string | null;
      imei2: string | null;
    }[];
  }[];
};
export function BillDocument({ id }: { id: string }) {
  const [bill, setBill] = useState<Bill | null>(null);
  const terms = splitBillTerms(bill?.termsSnapshot || DEFAULT_MOBILE_TERMS);
  const [error, setError] = useState("");
  const [method, setMethod] = useState("CASH");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    staffApi(`sales/${id}`)
      .then(setBill)
      .catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => {
    if (!bill) return;
    const previousTitle = document.title;
    document.title = `Invoice ${bill.number}`;
    return () => {
      document.title = previousTitle;
    };
  }, [bill?.number]);
  async function pay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      setBill(
        await staffApi(`sales/${id}/pay`, "POST", {
          method: f.get("method"),
          reference: f.get("reference") ?? "",
        }),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Payment could not be recorded",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="bill-page">
      <div className="bill-controls">
        <Link
          className="text-link"
          href={
            bill
              ? `/staff?tab=Billing&shop=${encodeURIComponent(bill.shopId)}`
              : "/staff"
          }
        >
          <ArrowLeft size={17} />
          Back to workspace
        </Link>
        <button
          className="button primary"
          onClick={() => window.print()}
          disabled={!bill || editing}
        >
          <Printer size={17} />
          Print / save PDF
        </button>
        {bill?.canEdit && (
          <button
            type="button"
            className="button secondary"
            onClick={() => setEditing((value) => !value)}
          >
            {editing ? "Cancel editing" : "Edit bill"}
          </button>
        )}
        <p>
          Print on both sides, flip on the long edge. Terms and signatures are
          on the reverse.
        </p>
      </div>
      {bill && editing && (
        <BillEditor
          key={`${bill.id}-${bill.version}`}
          bill={bill}
          onCancel={() => setEditing(false)}
          onSaved={(updated) => {
            setBill(updated);
            setEditing(false);
          }}
        />
      )}
      {error && (
        <p className="staff-error" role="alert">
          {error}
        </p>
      )}
      {!bill && !error && <p role="status">Loading bill…</p>}
      {bill && (
        <>
          <article className="bill-paper">
            <header>
              <img
                src="/brand/dences-original.jpg"
                width={104}
                height={104}
                alt="Dences logo"
              />
              <div>
                <h1>Dences Computers &amp; Mobile</h1>
                <p>{bill.shopSnapshot.address}</p>
                {(bill.billPhone || bill.shopSnapshot.phone) && (
                  <p>Tel: {bill.billPhone || bill.shopSnapshot.phone}</p>
                )}
              </div>
            </header>
            <div className="bill-heading">
              <div>
                <h2>Invoice</h2>
                <strong>Invoice {bill.number}</strong>
              </div>
              <strong className="bill-paid">
                {bill.status === "PAID" ? "PAID" : "NOT PAID"}
              </strong>
            </div>
            {bill.version > 0 && (
              <p className="bill-revision-label">
                Corrected bill · Revision {bill.version}
              </p>
            )}
            <dl className="bill-meta">
              <div>
                <dt>Issued</dt>
                <dd>
                  {new Date(bill.createdAt).toLocaleString("en-LK", {
                    timeZone: "Asia/Colombo",
                  })}
                </dd>
              </div>
              <div>
                <dt>Customer</dt>
                <dd>
                  {bill.customer || "Walk-in customer"}
                  {bill.phone ? ` · ${bill.phone}` : ""}
                </dd>
              </div>
              <div>
                <dt>Customer address</dt>
                <dd>{bill.customerAddress || "Not recorded"}</dd>
              </div>
              <div>
                <dt>Billed by</dt>
                <dd>{bill.workerName || "Not recorded"}</dd>
              </div>
              <div>
                <dt>Sold by</dt>
                <dd>
                  {bill.soldByName ||
                    (bill.status === "PAID"
                      ? "Not recorded"
                      : "Awaiting payment")}
                </dd>
              </div>
            </dl>
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Unit price</th>
                  <th>Discount</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {bill.lines.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <strong>{l.name}</strong>

                      {l.identifiers.map((u, i) => (
                        <small key={i}>
                          {u.imei ? `IMEI: ${u.imei}` : `Serial: ${u.serial}`}
                          {u.imei2 ? ` / ${u.imei2}` : ""}
                          <span>
                            {" "}
                            ·{" "}
                            {[
                              u.color,
                              u.storage,
                              u.grade ? `Grade ${u.grade}` : "",
                              u.batteryHealth != null
                                ? `Battery ${u.batteryHealth}%`
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </small>
                      ))}
                      <small>Warranty: {l.warranty}</small>
                      {l.batteryWarranty && (
                        <small>Battery warranty: {l.batteryWarranty}</small>
                      )}
                    </td>
                    <td>{l.quantity}</td>
                    <td>{cash(Math.max(l.catalogPrice, l.unitPrice))}</td>
                    <td>
                      {l.unitPrice < l.catalogPrice
                        ? cash(l.catalogPrice - l.unitPrice)
                        : "–"}
                    </td>
                    <td>{cash(l.unitPrice * l.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {bill.lines.some((l) => l.unitPrice < l.catalogPrice) && (
              <p>
                Total discount:{" "}
                {cash(
                  bill.lines.reduce(
                    (sum, l) =>
                      sum +
                      Math.max(0, l.catalogPrice - l.unitPrice) * l.quantity,
                    0,
                  ),
                )}
              </p>
            )}
            <div className="bill-total">
              <span>
                {bill.exchange ? "Shop phone price (LKR)" : "Total (LKR)"}
              </span>
              <strong>{cash(bill.total)}</strong>
            </div>
            {bill.exchange && (
              <div>
                <h3>Customer phone accepted</h3>
                <p>
                  {[
                    bill.exchange.name,
                    bill.exchange.color,
                    bill.exchange.storage,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p>
                  IMEI: {bill.exchange.imei}
                  {bill.exchange.imei2 ? ` / ${bill.exchange.imei2}` : ""}
                </p>
                <p>
                  {[
                    bill.exchange.grade ? `Grade ${bill.exchange.grade}` : "",
                    bill.exchange.osVersion,
                    bill.exchange.batteryHealth != null
                      ? `Battery ${bill.exchange.batteryHealth}%`
                      : "",
                    bill.exchange.importCountry,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {bill.exchange.notes && <p>{bill.exchange.notes}</p>}
                <p>Agreed customer phone value: {cash(bill.exchange.value)}</p>
                <p>
                  <strong>
                    {bill.exchange.balance < 0
                      ? "Refund paid to customer"
                      : bill.exchange.balance > 0
                        ? "Balance paid by customer"
                        : "Even exchange"}
                    : {cash(Math.abs(bill.exchange.balance))}
                  </strong>
                </p>
              </div>
            )}
            <p>
              Payment:{" "}
              {bill.status === "PAID"
                ? `${bill.paymentMethod}${bill.paymentMethod === "TRANSFER" && bill.paymentReference ? ` · Reference ${bill.paymentReference}` : ""}`
                : "Not received. Goods must not be released."}
            </p>
          </article>
          <article className="bill-paper bill-reverse">
            <h2>Dences Computers &amp; Mobile</h2>
            <p>Invoice {bill.number}</p>
            <section className="bill-terms">
              <h3>Terms &amp; Conditions</h3>
              {terms.introduction && <p>{terms.introduction}</p>}
              <ul>
                {terms.clauses.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </section>
            <div className="bill-signatures">
              <span>Authorized signature</span>
              <span>Customer signature</span>
            </div>
            <footer>Thank you for choosing Dences Computers & Mobile.</footer>
          </article>
          {!!bill.revisions?.length && (
            <details className="bill-edit-panel bill-revision-history">
              <summary>Correction history ({bill.revisions.length})</summary>
              {bill.revisions.map((revision) => (
                <p key={revision.version}>
                  <strong>Revision {revision.version + 1}</strong> ·{" "}
                  {revision.actorName} ·{" "}
                  {new Date(revision.createdAt).toLocaleString("en-LK", {
                    timeZone: "Asia/Colombo",
                  })}
                  <br />
                  {revision.reason}
                </p>
              ))}
            </details>
          )}
          {bill.status === "UNPAID" && !editing && (
            <form className="staff-editor bill-controls payment" onSubmit={pay}>
              <h2>Record full payment</h2>
              <p>
                Check the actual payment before continuing. Stock is checked and
                deducted now.
              </p>
              <label>
                Method
                <select
                  name="method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  <option value="CASH">Cash</option>
                  <option value="TRANSFER">Bank transfer</option>
                  <option value="CARD">Card</option>
                </select>
              </label>
              {method === "TRANSFER" && (
                <label>
                  Bank transfer reference
                  <input name="reference" required maxLength={100} />
                </label>
              )}
              <button className="button primary" disabled={busy}>
                Confirm {cash(bill.total)} received
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
