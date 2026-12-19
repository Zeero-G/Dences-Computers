"use client";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { asMinor, cash, staffApi, type Item } from "@/lib/staff-api";
import { operationId } from "@/lib/operation-id";
import type { Bill } from "./bill-document";
import { QuantityInput } from "./quantity-input";
import { MoneyInput } from "./money-input";
type EditLine = {
  originalId?: string;
  barcode: string;
  name: string;
  quantity: number;
  price: string;
  warranty: string;
  batteryWarranty: string;
  phone: boolean;
  serialized: boolean;
  identifiers: string;
};
export function BillEditor({
  bill,
  onSaved,
  onCancel,
}: {
  bill: Bill;
  onSaved: (bill: Bill) => void;
  onCancel: () => void;
}) {
  const [lines, setLines] = useState<EditLine[]>(
    bill.lines.map((line) => ({
      originalId: line.id,
      barcode: line.barcode,
      name: line.name,
      quantity: line.quantity,
      price: (line.unitPrice / 100).toFixed(2),
      warranty: line.warranty,
      batteryWarranty: line.batteryWarranty ?? "",
      phone:
        !!line.batteryWarranty || line.identifiers.some((unit) => !!unit.imei),
      serialized: line.identifiers.length > 0,
      identifiers: line.identifiers
        .map((u) => u.imei || u.serial)
        .filter(Boolean)
        .join(" / "),
    })),
  );
  const [items, setItems] = useState<Item[]>([]);
  const [query, setQuery] = useState("");
  const [scan, setScan] = useState("");
  const [method, setMethod] = useState(bill.paymentMethod || "CASH");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const operation = useRef({ signature: "", id: "" });
  useEffect(() => {
    let active = true;
    staffApi(`inventory?shop=${encodeURIComponent(bill.shopId)}`)
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [bill.shopId]);
  const candidates = useMemo(() => {
    const original = new Set(bill.lines.map((line) => line.barcode));
    const originalUnits = new Set(
      bill.lines.flatMap((line) => line.unitIds ?? []),
    );
    return items.flatMap((product) =>
      product.serialized
        ? product.units
            .filter(
              (unit) =>
                !unit.sold ||
                original.has(unit.barcode) ||
                originalUnits.has(unit.id),
            )
            .map((unit) => ({
              barcode: unit.barcode,
              name: [
                product.groupName || product.name,
                unit.color,
                unit.storage,
              ]
                .filter(Boolean)
                .join(" · "),
              price: unit.sellingPrice ?? product.sellingPrice,
              identifiers: [
                ...new Set(
                  [unit.imei, unit.imei2, unit.serial].filter(Boolean),
                ),
              ].join(" / "),
              search: [
                unit.imei,
                unit.imei2,
                unit.serial,
                unit.barcode,
                product.groupName,
                product.name,
                unit.color,
                unit.storage,
              ]
                .join(" ")
                .toLowerCase(),
              serialized: true,
              phone: product.category === "Phones",
            }))
        : [
            {
              barcode: product.barcode,
              name: [
                product.groupName || product.name,
                product.color,
                product.storage,
              ]
                .filter(Boolean)
                .join(" · "),
              price: product.sellingPrice,
              identifiers: "",
              search: [
                product.name,
                product.groupName,
                product.barcode,
                product.color,
                product.storage,
              ]
                .join(" ")
                .toLowerCase(),
              serialized: false,
              phone: product.category === "Phones",
            },
          ],
    );
  }, [items, bill.lines]);
  function add(barcode: string) {
    if (!canChangeItems) {
      setError("Original stock allocations need review before changing items");
      return;
    }
    const item = candidates.find((candidate) => candidate.barcode === barcode);
    if (!item) {
      setError("Item not found in this shop. Search by model, IMEI or serial.");
      return;
    }
    setLines((rows) => {
      const existing = rows.find((row) => row.barcode === barcode);
      if (existing)
        return existing.serialized
          ? rows
          : rows.map((row) =>
              row === existing ? { ...row, quantity: row.quantity + 1 } : row,
            );
      const original = bill.lines.find((line) => line.barcode === barcode);
      return [
        ...rows,
        {
          originalId: original?.id,
          barcode,
          name: original?.name || item.name,
          quantity: original?.quantity || 1,
          price: ((original?.unitPrice ?? item.price) / 100).toFixed(2),
          warranty: original?.warranty || "",
          batteryWarranty: original?.batteryWarranty ?? "",
          phone: item.phone,
          serialized: item.serialized,
          identifiers: item.identifiers,
        },
      ];
    });
    setScan("");
    setError("");
  }
  const total = lines.reduce(
    (sum, line) => sum + Math.round(Number(line.price) * 100) * line.quantity,
    0,
  );
  const canChangeItems =
    bill.status !== "PAID" || bill.allocationVerified !== false;
  const changesPaidTotal = bill.status === "PAID" && total !== bill.total;
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    try {
      const payload = {
        version: bill.version,
        customer: form.get("customer"),
        customerAddress: form.get("customerAddress"),
        phone: form.get("phone"),
        method,
        reference: method === "TRANSFER" ? form.get("reference") : "",
        reason: form.get("reason"),
        paymentVerified: form.get("paymentVerified") === "on",
        lines: lines.map((line) => ({
          originalId: line.originalId,
          barcode: line.barcode,
          quantity: line.quantity,
          unitPrice: asMinor(line.price),
          warranty: line.warranty,
          batteryWarranty: line.batteryWarranty,
        })),
      };
      const signature = JSON.stringify(payload);
      if (operation.current.signature !== signature)
        operation.current = { signature, id: operationId() };
      onSaved(
        await staffApi(`sales/${bill.id}`, "PATCH", {
          ...payload,
          operationId: operation.current.id,
        }),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Bill correction could not be saved",
      );
    } finally {
      setBusy(false);
    }
  }
  const visible = candidates
    .filter((item) => item.search.includes(query.trim().toLowerCase()))
    .slice(0, 20);
  return (
    <form className="staff-editor bill-edit-panel" onSubmit={save}>
      <div className="staff-editor-heading">
        <h2>Correct invoice {bill.number}</h2>
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
      <p className="staff-hint">
        The original bill is kept as a revision. Removed items return to stock
        and added items are checked again when you save. The invoice number,
        original date and payment status stay the same.
      </p>
      <div className="staff-form-grid">
        <label className="staff-field">
          <span>Customer name *</span>
          <input
            name="customer"
            maxLength={150}
            defaultValue={bill.customer}
            required
          />
        </label>
        <label className="staff-field">
          <span>Customer phone *</span>
          <input
            name="phone"
            type="tel"
            minLength={7}
            maxLength={30}
            pattern="[+0-9 ()-]{7,30}"
            defaultValue={bill.phone}
            required
          />
        </label>
        <label className="staff-field">
          <span>Customer address *</span>
          <textarea
            name="customerAddress"
            maxLength={500}
            defaultValue={bill.customerAddress}
            required
          />
        </label>
      </div>
      {!canChangeItems && (
        <p className="staff-hint">
          This older bill needs a stock allocation review before its items can
          change. Customer, price, warranty and payment corrections are
          available.
        </p>
      )}
      <section className="bill-edit-items">
        <h3>Bill items</h3>
        {lines.map((line, index) => (
          <div
            className="bill-edit-line"
            key={`${line.originalId || "new"}-${line.barcode}`}
          >
            <div>
              <strong>{line.name}</strong>
              <small>{line.identifiers || line.barcode}</small>
            </div>
            <label className="staff-field">
              <span>Qty *</span>
              <QuantityInput
                min={1}
                max={
                  line.serialized
                    ? Math.max(
                        1,
                        bill.lines.find((row) => row.id === line.originalId)
                          ?.unitIds?.length ?? 1,
                      )
                    : 1000
                }
                disabled={!canChangeItems}
                value={line.quantity}
                required
                onValueChange={(value) =>
                  setLines((rows) =>
                    rows.map((row, i) =>
                      i === index ? { ...row, quantity: value } : row,
                    ),
                  )
                }
              />
            </label>
            <label className="staff-field">
              <span>Unit price (LKR) *</span>
              <MoneyInput
                min={0}
                value={line.price}
                required
                onValueChange={(value) =>
                  setLines((rows) =>
                    rows.map((row, i) =>
                      i === index ? { ...row, price: value } : row,
                    ),
                  )
                }
              />
            </label>
            <label className="staff-field">
              <span>Warranty *</span>
              <input
                maxLength={500}
                value={line.warranty}
                required
                onChange={(e) =>
                  setLines((rows) =>
                    rows.map((row, i) =>
                      i === index ? { ...row, warranty: e.target.value } : row,
                    ),
                  )
                }
              />
            </label>
            {(line.phone ||
              candidates.find((item) => item.barcode === line.barcode)
                ?.phone) && (
              <label className="staff-field">
                <span>Battery warranty</span>
                <input
                  maxLength={500}
                  value={line.batteryWarranty}
                  placeholder="e.g. 3 months or No battery warranty"
                  onChange={(e) =>
                    setLines((rows) =>
                      rows.map((row, i) =>
                        i === index
                          ? { ...row, batteryWarranty: e.target.value }
                          : row,
                      ),
                    )
                  }
                />
              </label>
            )}
            <button
              type="button"
              className="staff-danger"
              disabled={!canChangeItems}
              onClick={() =>
                setLines((rows) => rows.filter((_, i) => i !== index))
              }
            >
              Remove item
            </button>
          </div>
        ))}
      </section>
      <div className="staff-form-row">
        <label className="staff-field">
          <span>Scan barcode, IMEI or serial</span>
          <input
            value={scan}
            onChange={(e) => setScan(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const matches = candidates.filter((item) =>
                  [item.barcode, ...item.identifiers.split(" / ")].includes(
                    scan.trim(),
                  ),
                );
                if (matches.length === 1) add(matches[0].barcode);
                else
                  setError(
                    matches.length
                      ? "Several devices match. Scan the unique stock label."
                      : "Device not found in this shop.",
                  );
              }
            }}
          />
        </label>
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            const matches = candidates.filter((item) =>
              [item.barcode, ...item.identifiers.split(" / ")].includes(
                scan.trim(),
              ),
            );
            if (matches.length === 1) add(matches[0].barcode);
            else setError("Enter one exact barcode, IMEI or serial.");
          }}
        >
          Add scanned item
        </button>
      </div>
      <label className="staff-field">
        <span>Search items to add</span>
        <input
          type="search"
          placeholder="Model, IMEI, serial, colour or storage"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="bill-edit-choices">
        {visible.map((item) => (
          <button
            type="button"
            key={item.barcode}
            onClick={() => add(item.barcode)}
          >
            <span>
              {item.name}
              <small>{item.identifiers || item.barcode}</small>
            </span>
            <strong>{cash(item.price)}</strong>
            <span>Add</span>
          </button>
        ))}
        {!visible.length && (
          <p className="staff-hint">No matching active items in this shop.</p>
        )}
      </div>
      <div className="bill-total">
        <span>Corrected total</span>
        <strong>{cash(Number.isFinite(total) ? total : 0)}</strong>
      </div>
      <div className="staff-form-row">
        <label className="staff-field">
          <span>Payment method *</span>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="CASH">Cash</option>
            <option value="CARD">Card</option>
            <option value="TRANSFER">Bank transfer</option>
          </select>
        </label>
        {method === "TRANSFER" && (
          <label className="staff-field">
            <span>Bank transfer reference *</span>
            <input
              name="reference"
              maxLength={100}
              defaultValue={bill.paymentReference}
              required
            />
          </label>
        )}
      </div>
      {changesPaidTotal && (
        <label className="staff-check">
          <input type="checkbox" name="paymentVerified" required />I have
          verified any additional payment or refund for this corrected total.
        </label>
      )}
      <label className="staff-field">
        <span>Reason for correction *</span>
        <textarea
          name="reason"
          minLength={3}
          maxLength={500}
          required
          placeholder="Explain the mistake and what changed"
        />
      </label>
      {error && (
        <p className="staff-error" role="alert">
          {error}
        </p>
      )}
      <div className="staff-row-actions">
        <button className="button primary" disabled={busy || !lines.length}>
          {busy ? "Saving correction…" : "Save corrected bill"}
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
