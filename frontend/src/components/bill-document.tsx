"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Printer, ArrowLeft } from "lucide-react";
import { DEFAULT_MOBILE_TERMS } from "../../../backend/src/lib/billing-copy";
import { staffApi, cash } from "@/lib/staff-api";
type Bill = {
  id: string;
  number: string;
  status: string;
  total: number;
  customer: string;
  phone: string;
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
    identifiers: {
      serial: string;
      imei: string | null;
      imei2: string | null;
    }[];
  }[];
};
export function BillDocument({ id }: { id: string }) {
  const [bill, setBill] = useState<Bill | null>(null);
  const [error, setError] = useState("");
  const [method, setMethod] = useState("CASH");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    staffApi(`sales/${id}`)
      .then(setBill)
      .catch((e) => setError(e.message));
  }, [id]);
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
        <Link className="text-link" href="/staff">
          <ArrowLeft size={17} />
          Back to workspace
        </Link>
        {bill && (
          <a className="button secondary" href={`/api/business/bill-pdf/${id}`}>
            Download clean PDF
          </a>
        )}
        <button
          className="button primary"
          onClick={() => window.print()}
          disabled={!bill}
        >
          <Printer size={17} />
          Print / save PDF
        </button>
        <p>
          For browser printing, turn off Headers and footers in the print
          dialog. The downloaded PDF has no browser URL or date headers.
        </p>
      </div>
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
                width={70}
                height={70}
                alt="Dences logo"
              />
              <div>
                <h1>{bill.shopSnapshot.name}</h1>
                <p>{bill.shopSnapshot.address}</p>
                {bill.shopSnapshot.phone && (
                  <p>Tel: {bill.shopSnapshot.phone}</p>
                )}
              </div>
            </header>
            <div className="bill-heading">
              <div>
                <h2>
                  {bill.status === "PAID"
                    ? "Payment receipt"
                    : "Unpaid invoice"}
                </h2>
                <strong>{bill.number}</strong>
              </div>
              <strong className="bill-paid">
                {bill.status === "PAID" ? "PAID" : "NOT PAID"}
              </strong>
            </div>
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
            </dl>
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Unit price</th>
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
                        </small>
                      ))}
                      <small>Warranty: {l.warranty}</small>
                    </td>
                    <td>{l.quantity}</td>
                    <td>{cash(l.unitPrice)}</td>
                    <td>{cash(l.unitPrice * l.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="bill-total">
              <span>Total (LKR)</span>
              <strong>{cash(bill.total)}</strong>
            </div>
            <p>
              Payment:{" "}
              {bill.status === "PAID"
                ? `${bill.paymentMethod}${bill.paymentMethod === "TRANSFER" && bill.paymentReference ? ` · Reference ${bill.paymentReference}` : ""}`
                : "Not received. Goods must not be released."}
            </p>
            <section className="bill-terms">
              <h3>Terms and conditions</h3>
              <ul>
                {(bill.termsSnapshot || DEFAULT_MOBILE_TERMS)
                  .split("\n")
                  .filter(Boolean)
                  .map((line, i) => (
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
          {bill.status === "UNPAID" && (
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
