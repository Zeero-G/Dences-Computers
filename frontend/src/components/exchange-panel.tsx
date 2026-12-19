"use client";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { Barcode } from "lucide-react";
import { asMinor, cash, staffApi, type Item } from "@/lib/staff-api";
import { scannedItem } from "@/lib/scanner";
import { operationId } from "@/lib/operation-id";
import { phonePresets } from "@/lib/phone-presets";
import {
  DeviceFields,
  DeviceSuggestions,
  readDeviceFields,
} from "./device-fields";
import { ExchangeHistory } from "./exchange-history";
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="staff-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function ExchangePanel({
  shopId,
  items,
  onComplete,
  canManage,
}: {
  shopId: string;
  items: Item[];
  onComplete: () => void;
  canManage: boolean;
}) {
  const [view, setView] = useState("new");
  const [revision, setRevision] = useState(0);
  const [formVersion, setFormVersion] = useState(0);
  const phones = items.filter(
    (p) => p.shopId === shopId && p.category === "Phones" && p.serialized,
  );
  const outgoing = phones.flatMap((p) =>
    p.units
      .filter((u) => !u.sold && (u.sellingPrice ?? p.sellingPrice) > 0)
      .map((u) => ({ p, u })),
  );
  const [barcode, setBarcode] = useState("");
  const selected = outgoing.find(({ u }) => u.barcode === barcode);
  const [scan, setScan] = useState("");
  const scanInput = useRef<HTMLInputElement>(null);
  const [price, setPrice] = useState("");
  const [value, setValue] = useState("");
  const [brand, setBrand] = useState("Apple");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{ id: string; number: string } | null>(
    null,
  );
  const retry = useRef({ signature: "", id: "" });
  let agreedPrice: number | null = null;
  let agreedValue: number | null = null;
  try {
    agreedPrice = asMinor(price);
  } catch {}
  try {
    agreedValue = asMinor(value);
  } catch {}
  const balance =
    agreedPrice !== null && agreedValue !== null
      ? agreedPrice - agreedValue
      : null;
  const cost = selected?.u.unitCost;
  const margin =
    canManage && typeof cost === "number" && agreedPrice !== null
      ? agreedPrice - cost
      : null;
  function selectPhone(code: string) {
    const row = outgoing.find(({ u }) => u.barcode === code);
    setBarcode(row?.u.barcode ?? "");
    setPrice(
      row ? String((row.u.sellingPrice ?? row.p.sellingPrice) / 100) : "",
    );
    setError("");
  }
  function scanPhone() {
    try {
      const match = scannedItem(phones, scan);
      if (!match?.unit || !outgoing.some(({ u }) => u.id === match.unit?.id))
        throw new Error(
          "Scan an available shop phone’s individual QR, barcode or IMEI.",
        );
      selectPhone(match.unit.barcode);
      setScan("");
      scanInput.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Phone not found");
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      f = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const payload = {
        shopId,
        customer: f.get("customer"),
        phone: f.get("phone"),
        customerAddress: f.get("customerAddress"),
        paid: true,
        method: f.get("method"),
        reference: f.get("reference"),
        lines: [
          {
            barcode,
            quantity: 1,
            unitPrice: asMinor(price),
            warranty: f.get("warranty"),
            batteryWarranty: f.get("batteryWarranty") ?? "",
          },
        ],
        exchange: {
          name: model,
          brand,
          imei: f.get("imei"),
          imei2: f.get("imei2") || undefined,
          value: asMinor(value),
          ...readDeviceFields(f),
          notes: f.get("notes"),
          verified: f.get("verified") === "on",
        },
      };
      const signature = JSON.stringify(payload);
      if (retry.current.signature !== signature)
        retry.current = { signature, id: operationId() };
      const result = await staffApi("sales", "POST", {
        ...payload,
        operationId: retry.current.id,
      });
      setReceipt(result);
      form.reset();
      setBarcode("");
      setPrice("");
      setValue("");
      setScan("");
      setBrand("Apple");
      setModel("");
      setFormVersion((n) => n + 1);
      retry.current = { signature: "", id: "" };
      setRevision((n) => n + 1);
      onComplete();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Exchange could not be completed",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="staff-section">
      <div
        className="staff-actions exchange-view-switch"
        role="group"
        aria-label="Exchange view"
      >
        <button
          className={`button ${view === "new" ? "primary" : "secondary"}`}
          aria-pressed={view === "new"}
          onClick={() => setView("new")}
        >
          New exchange
        </button>
        <button
          className={`button ${view === "history" ? "primary" : "secondary"}`}
          aria-pressed={view === "history"}
          onClick={() => setView("history")}
        >
          Exchange history
        </button>
      </div>
      {receipt && (
        <p className="staff-success" role="status">
          Exchange saved.{" "}
          <Link href={`/staff/bills/${receipt.id}`}>
            Open receipt {receipt.number}
          </Link>
        </p>
      )}
      {view === "history" ? (
        <ExchangeHistory key={shopId} shopId={shopId} revision={revision} />
      ) : (
        <>
          <p>
            Scan the shop phone, record the customer’s phone and its agreed
            value, then collect the balance.
          </p>
          {!outgoing.length && (
            <p>
              No priced shop phones are available for exchange in this shop.
            </p>
          )}
          <form onSubmit={submit} className="staff-exchange-form">
            <fieldset disabled={busy}>
              <legend>1. Shop phone going on the bill</legend>
              <div className="staff-form-row exchange-scanner">
                <Field label="Scan shop phone">
                  <input
                    ref={scanInput}
                    value={scan}
                    placeholder="QR, barcode, IMEI or serial"
                    onChange={(e) => setScan(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        scanPhone();
                      }
                    }}
                  />
                </Field>
                <button
                  type="button"
                  className="button secondary"
                  onClick={scanPhone}
                  disabled={!scan.trim()}
                >
                  <Barcode size={18} />
                  Add scanned phone
                </button>
              </div>
              <div className="staff-form-grid">
                <Field label="Or select shop phone">
                  <select
                    required
                    value={barcode}
                    onChange={(e) => selectPhone(e.target.value)}
                  >
                    <option value="">Choose a device</option>
                    {outgoing.map(({ p, u }) => (
                      <option key={u.id} value={u.barcode}>
                        {p.groupName || p.name} · {u.color} {u.storage} ·{" "}
                        {u.imei || u.serial} ·{" "}
                        {cash(u.sellingPrice ?? p.sellingPrice)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Agreed shop phone price (LKR)">
                  <input
                    required
                    type="number"
                    min="0.01"
                    max="9999999.99"
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </Field>
                <Field label="Warranty for shop phone">
                  <input
                    key={barcode}
                    name="warranty"
                    required
                    maxLength={500}
                    defaultValue={
                      selected?.u.warranty ||
                      selected?.p.warranty ||
                      "No warranty"
                    }
                  />
                </Field>
                <Field label="Battery warranty for shop phone">
                  <input
                    name="batteryWarranty"
                    key={`battery-${barcode}`}
                    maxLength={500}
                    placeholder="e.g. 3 months or No battery warranty"
                  />
                </Field>
              </div>
              {selected && (
                <div className="exchange-bill-preview" role="status">
                  <h3>{selected.p.groupName || selected.p.name}</h3>
                  <p>
                    {[
                      selected.u.color,
                      selected.u.storage,
                      selected.p.condition,
                      selected.u.grade ? `Grade ${selected.u.grade}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p>
                    IMEI / serial: {selected.u.imei || selected.u.serial}
                    {selected.u.imei2 ? ` / ${selected.u.imei2}` : ""}
                  </p>
                  <p>
                    {[
                      selected.u.osVersion,
                      selected.u.batteryHealth != null
                        ? `Battery ${selected.u.batteryHealth}%`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              )}
            </fieldset>
            <fieldset disabled={busy}>
              <legend>2. Customer phone details</legend>
              <p className="staff-hint">
                These details and the agreed value are saved on the bill and in
                exchange history.
              </p>
              <div className="staff-form-grid">
                <Field label="Customer phone brand">
                  <input
                    name="brand"
                    list="exchange-brands"
                    required
                    maxLength={100}
                    value={brand}
                    onChange={(e) => {
                      setBrand(e.target.value);
                      setModel("");
                    }}
                  />
                  <datalist id="exchange-brands">
                    <option>Apple</option>
                    <option>Samsung</option>
                    <option>Xiaomi</option>
                  </datalist>
                </Field>
                <Field label="Customer phone model">
                  <input
                    name="name"
                    list="exchange-models"
                    required
                    maxLength={150}
                    value={model}
                    placeholder="Choose or enter a model, e.g. iPhone 14"
                    onChange={(e) => setModel(e.target.value)}
                  />
                  <datalist id="exchange-models">
                    {phonePresets
                      .filter(
                        (p) => p.brand.toLowerCase() === brand.toLowerCase(),
                      )
                      .map((p) => (
                        <option key={p.model} value={p.model} />
                      ))}
                  </datalist>
                </Field>
                <Field label="Agreed customer phone value (LKR)">
                  <input
                    required
                    type="number"
                    min="0.01"
                    max="9999999.99"
                    step="0.01"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  />
                </Field>
                <Field label="Customer phone IMEI">
                  <input
                    name="imei"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{15}"
                    maxLength={15}
                  />
                </Field>
                <Field label="Second IMEI (optional)">
                  <input
                    name="imei2"
                    inputMode="numeric"
                    pattern="[0-9]{15}"
                    maxLength={15}
                  />
                </Field>
              </div>
              <DeviceFields
                key={`${formVersion}:${brand}:${model}`}
                prefix=""
                showSellingPrice={false}
                detailsRequired
                product={{
                  name: model,
                  groupName: model,
                  brand,
                  category: "Phones",
                  color: "",
                  storage: "",
                }}
              />
              <DeviceSuggestions />
              <Field label="Inspection notes (optional)">
                <textarea name="notes" maxLength={1000} />
              </Field>
            </fieldset>
            <fieldset disabled={busy}>
              <legend>3. Customer and payment</legend>
              <div className="staff-form-grid">
                <Field label="Customer name">
                  <input
                    name="customer"
                    required
                    maxLength={150}
                    autoComplete="name"
                  />
                </Field>
                <Field label="Customer contact number">
                  <input name="phone" type="tel" required maxLength={30} />
                </Field>
                <Field label="Customer address">
                  <input name="customerAddress" required maxLength={500} />
                </Field>
                <Field label="Payment / refund method">
                  <select name="method">
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card</option>
                    <option value="TRANSFER">Bank transfer</option>
                  </select>
                </Field>
                <Field label="Transfer reference (required for bank transfer)">
                  <input name="reference" maxLength={100} />
                </Field>
              </div>
              <div className="exchange-settlement" aria-live="polite">
                <dl className="exchange-amounts">
                  <div>
                    <dt>Shop phone price</dt>
                    <dd>{agreedPrice !== null ? cash(agreedPrice) : "—"}</dd>
                  </div>
                  <div>
                    <dt>Customer phone value</dt>
                    <dd>{agreedValue !== null ? cash(agreedValue) : "—"}</dd>
                  </div>
                  <div>
                    <dt>
                      {balance !== null && balance < 0
                        ? "Refund to customer"
                        : "Customer pays"}
                    </dt>
                    <dd>{balance === null ? "—" : cash(Math.abs(balance))}</dd>
                  </div>
                </dl>
                {canManage && margin !== null && balance !== null && (
                  <p>
                    Shop phone margin {cash(margin)} + exchange balance{" "}
                    {cash(balance)} ={" "}
                    <strong>Total profit {cash(margin + balance)}</strong>
                  </p>
                )}
              </div>
              <label className="staff-check">
                <input name="verified" type="checkbox" required />I checked the
                customer phone details and verified the payment or refund shown
                above.
              </label>
            </fieldset>
            {error && (
              <p className="staff-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="button primary"
              disabled={busy || !selected || balance === null}
            >
              {busy ? "Completing exchange…" : "Complete exchange & issue bill"}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
