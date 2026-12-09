"use client";
import { operationId } from "@/lib/operation-id";
import { useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Upload,
  X,
  ShoppingBag,
} from "lucide-react";
import { useStore } from "./store-provider";
import { money } from "@/lib/products";
import { receiptError } from "@/lib/receipt";
type Kind = "order" | "quotation" | "contact";
export function RequestForm({ kind }: { kind: Kind }) {
  const { cart, byId, loading } = useStore();
  const params = useSearchParams();
  const product = byId(params.get("product") ?? "");
  const lines = product ? [{ id: product.id, quantity: 1 }] : cart;
  const [delivery, setDelivery] = useState("Delivery");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState("");
  const operation = useRef({ signature: "", id: "" });
  const total = lines.reduce(
    (s, l) => s + (byId(l.id)?.price ?? 0) * l.quantity,
    0,
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const fields = new FormData(e.currentTarget);
    const payload = {
      kind,
      name: String(fields.get("name") ?? ""),
      phone: String(fields.get("phone") ?? ""),
      email: String(fields.get("email") ?? ""),
      address: String(fields.get("address") ?? ""),
      delivery: kind === "order" ? delivery : "",
      message: String(fields.get("message") ?? ""),
      paymentReference: String(fields.get("reference") ?? ""),
      lines: kind === "contact" ? [] : lines,
    };
    const signature =
      JSON.stringify(payload) +
      (file ? `${file.name}:${file.size}:${file.lastModified}` : "");
    if (operation.current.signature !== signature)
      operation.current = { signature, id: operationId() };
    const form = new FormData();
    form.set(
      "payload",
      JSON.stringify({ ...payload, operationId: operation.current.id }),
    );
    if (file) form.set("receipt", file);
    try {
      const response = await fetch("/api/business/requests", {
        method: "POST",
        body: form,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to send request");
      setReference(body.number);
      setFile(null);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not send your request. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (reference)
    return (
      <div className="container request-success">
        <CheckCircle2 size={56} strokeWidth={1.3} />
        <h1>Your request has been received.</h1>
        <p>
          Keep this reference: <strong>{reference}</strong>
        </p>
        <p>
          The team will check availability and contact you. Payment evidence is
          subject to review; this is not an accepted order or payment receipt.
        </p>
        <Link href="/shop" className="button primary">
          Continue browsing <ArrowRight size={18} />
        </Link>
      </div>
    );
  if (kind === "order" && !lines.length)
    return (
      <div className="container empty-state">
        <ShoppingBag size={40} />
        <h1>
          {loading ? "Loading your selection…" : "Choose your items first."}
        </h1>
        <Link href="/shop" className="button primary">
          Browse products
        </Link>
      </div>
    );
  return (
    <div className="container request-page">
      <div className="breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <span>
          {kind === "order"
            ? "Order request"
            : kind === "quotation"
              ? "Quotation"
              : "Contact"}
        </span>
      </div>
      <div className="page-heading">
        <div>
          <h1>
            {kind === "order"
              ? "Let’s arrange your order."
              : kind === "quotation"
                ? "A setup that suits you."
                : "Let’s talk tech."}
          </h1>
          <p>
            The shop will check your requirements and confirm the next steps.
          </p>
        </div>
      </div>
      <div className="request-layout">
        <form className="request-form" onSubmit={submit}>
          <section>
            <h2>Your details</h2>
            <div className="form-grid">
              <label>
                Full name *
                <input
                  name="name"
                  required
                  maxLength={100}
                  autoComplete="name"
                />
              </label>
              <label>
                Phone number *
                <input
                  name="phone"
                  type="tel"
                  required
                  pattern="[+0-9 ()\-]{7,30}"
                  maxLength={30}
                  autoComplete="tel"
                />
              </label>
              <label className="full-width">
                Email (optional)
                <input
                  name="email"
                  type="email"
                  maxLength={150}
                  autoComplete="email"
                />
              </label>
            </div>
          </section>
          {kind === "order" && (
            <>
              <section>
                <h2>Delivery or collection</h2>
                <div className="delivery-options">
                  {["Delivery", "Shop pickup"].map((d) => (
                    <label key={d} className={d === delivery ? "selected" : ""}>
                      <input
                        name="delivery"
                        type="radio"
                        checked={d === delivery}
                        onChange={() => setDelivery(d)}
                      />
                      {d}
                    </label>
                  ))}
                </div>
                {delivery === "Delivery" && (
                  <label>
                    Delivery address *
                    <textarea
                      name="address"
                      required
                      maxLength={500}
                      rows={3}
                      autoComplete="street-address"
                    />
                  </label>
                )}
              </section>
              <section>
                <h2>Payment evidence</h2>
                <p className="form-intro">
                  Confirm stock, final price and bank details with the shop
                  before paying. There is no online payment gateway.
                </p>
                <label>
                  Transaction / trace number (optional)
                  <input name="reference" maxLength={100} />
                </label>
                <div className="receipt-upload">
                  <label className="upload-target">
                    <Upload size={24} />
                    <strong>Attach a receipt (optional)</strong>
                    <span>PNG, JPG, WebP or PDF · up to 5 MB</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        const message = f ? receiptError(f) : "";
                        setError(message ?? "");
                        setFile(message ? null : f);
                        if (message) e.target.value = "";
                      }}
                    />
                  </label>
                  {file && (
                    <div className="receipt-file">
                      <FileText size={24} />
                      <span>{file.name}</span>
                      <button
                        type="button"
                        onClick={() => setFile(null)}
                        aria-label="Remove receipt"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  )}
                  <p className="field-help">
                    Attached evidence is stored privately for staff review.
                    Uploading it does not verify a payment.
                  </p>
                </div>
              </section>
            </>
          )}
          <section>
            <label>
              {kind === "quotation" ? "Your requirements *" : "Message"}
              <textarea
                name="message"
                required={kind !== "order"}
                maxLength={2000}
                rows={4}
              />
            </label>
          </section>
          <p className="field-help">
            Your contact details are used to respond to this request. No stock
            is reserved until the shop confirms your order.
          </p>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <button className="button primary" disabled={busy} type="submit">
            {busy ? "Sending…" : `Send ${kind} request`}
            <ArrowRight size={18} />
          </button>
        </form>
        <aside className="order-summary request-summary">
          <h2>
            {lines.length && kind !== "contact"
              ? "Your selection"
              : "Dences Computers & Mobile"}
          </h2>
          {kind !== "contact" &&
            lines.map((l) => {
              const p = byId(l.id);
              return (
                p && (
                  <div key={l.id}>
                    <span>
                      {l.quantity} × {p.name}
                      {p.groupName
                        ? ` · ${[p.color, p.storage].filter(Boolean).join(" / ")}`
                        : ""}
                    </span>
                    <strong>{money(l.quantity * p.price)}</strong>
                  </div>
                )
              );
            })}
          {kind !== "contact" && lines.length > 0 && (
            <div className="summary-total">
              <span>Items total</span>
              <strong>{money(total)}</strong>
            </div>
          )}
          <p>
            Delivery charges, stock and final quotations are confirmed by the
            shop.
          </p>
          <p>201 / A Bandaranayake Mawatha, Ratnapura, Rathnapura 70000</p>
          <Link className="text-link" href="/shop">
            Browse products <ArrowRight size={17} />
          </Link>
        </aside>
      </div>
    </div>
  );
}
