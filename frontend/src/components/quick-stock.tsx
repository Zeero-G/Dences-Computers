"use client";
import { useRef, useState, type FormEvent } from "react";
import { asMinor, staffApi, type Item } from "@/lib/staff-api";
import { operationId } from "@/lib/operation-id";
import { MoneyInput } from "./money-input";
type Draft = {
  selected: boolean;
  cost: string;
  price: string;
  warranty: string;
  quantity: string;
};
export function QuickStock({
  shopId,
  items,
  onSaved,
}: {
  shopId: string;
  items: Item[];
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const retry = useRef<{ signature: string; payload: object } | null>(null);
  const accessories = items.filter(
    (p) => p.category === "Accessories" && !p.serialized,
  );
  const groups = [
    ...new Set(accessories.map((p) => p.stockGroup).filter(Boolean)),
  ].sort();
  const visible = accessories
    .filter(
      (p) =>
        (!group || p.stockGroup === group) &&
        `${p.name} ${p.stockGroup}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const initial = (p: Item): Draft => ({
    selected: false,
    cost: "",
    price: p.sellingPrice ? String(p.sellingPrice / 100) : "",
    warranty: p.warranty === "No warranty" ? "" : p.warranty,
    quantity:
      p.available === 0
        ? (p.specs.find((s) => s[0] === "Stock.xlsx quantity")?.[1] ?? "")
        : "",
  });
  const draft = (p: Item) => drafts[p.id] ?? initial(p);
  function update(p: Item, values: Partial<Draft>) {
    setDrafts((old) => ({
      ...old,
      [p.id]: { ...(old[p.id] ?? initial(p)), ...values },
    }));
    setMessage("");
  }
  const selected = accessories.filter((p) => draft(p).selected);
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const rows = selected.map((p) => {
        const d = draft(p);
        return {
          productId: p.id,
          quantity: Number(d.quantity),
          unitCost: asMinor(d.cost),
          sellingPrice: asMinor(d.price),
          warranty: d.warranty.trim(),
        };
      });
      const signature = JSON.stringify({ shopId, rows });
      if (retry.current?.signature !== signature)
        retry.current = {
          signature,
          payload: {
            shopId,
            operationId: operationId(),
            rows: rows.map((r) => ({ ...r, operationId: operationId() })),
          },
        };
      const result = await staffApi(
        "quick-stock",
        "POST",
        retry.current.payload,
      );
      setDrafts({});
      retry.current = null;
      setMessage(`Stock received for ${result.count} products.`);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="staff-editor quick-stock">
      <div className="staff-editor-heading">
        <h2>Quick accessory stock entry</h2>
        <button
          type="button"
          disabled={busy}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Close" : "Enter stock"}
        </button>
      </div>
      {open && (
        <form onSubmit={save}>
          <p>
            Tick up to 50 products, then enter cost, selling price, warranty and
            quantity to receive. Sheet quantities are suggestions only. Existing
            stock stays in place; each save adds stock.
          </p>
          <div className="staff-form-grid">
            <label className="staff-field">
              <span>Accessory group</span>
              <select
                value={group}
                disabled={busy}
                onChange={(e) => setGroup(e.target.value)}
              >
                <option value="">All groups</option>
                {groups.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label className="staff-field">
              <span>Find accessory</span>
              <input
                value={query}
                disabled={busy}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search product names"
              />
            </label>
          </div>
          <div className="staff-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Select</th>
                  <th>Product / in stock</th>
                  <th>Cost (LKR)</th>
                  <th>Selling price (LKR)</th>
                  <th>Warranty</th>
                  <th>Qty to add</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => {
                  const d = draft(p);
                  return (
                    <tr key={p.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Receive ${p.name}`}
                          checked={d.selected}
                          disabled={busy}
                          onChange={(e) =>
                            update(p, { selected: e.target.checked })
                          }
                        />
                      </td>
                      <td>
                        <strong>{p.name}</strong>
                        <small>
                          {p.stockGroup || "Accessories"} · {p.available} in
                          stock
                        </small>
                      </td>
                      {(["cost", "price", "warranty", "quantity"] as const).map(
                        (key) => (
                          <td key={key}>
                            {key === "cost" || key === "price" ? (
                              <MoneyInput
                                aria-label={`${p.name} ${key}`}
                                min={key === "price" ? 0.01 : 0}
                                value={d[key]}
                                required={d.selected}
                                disabled={busy}
                                onValueChange={(value) =>
                                  update(p, { [key]: value })
                                }
                              />
                            ) : (
                              <input
                                aria-label={`${p.name} ${key}`}
                                type={key === "warranty" ? "text" : "number"}
                                min={key === "quantity" ? 1 : undefined}
                                max={key === "quantity" ? 10000 : undefined}
                                maxLength={key === "warranty" ? 500 : undefined}
                                step={key === "quantity" ? 1 : undefined}
                                placeholder={
                                  key === "warranty" ? "e.g. No warranty" : ""
                                }
                                value={d[key]}
                                required={d.selected}
                                disabled={busy}
                                onChange={(e) =>
                                  update(p, { [key]: e.target.value })
                                }
                              />
                            )}
                          </td>
                        ),
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!visible.length && (
            <p>No accessories match. Add a product using Add product.</p>
          )}
          <p>
            {selected.length} selected
            {selected.some((p) => !visible.includes(p))
              ? " (including products outside this filter)"
              : ""}
          </p>
          <button
            className="button primary"
            disabled={busy || !selected.length || selected.length > 50}
          >
            {busy ? "Saving stock…" : "Receive selected stock"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="staff-error">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
