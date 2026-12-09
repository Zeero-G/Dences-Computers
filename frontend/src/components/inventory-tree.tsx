"use client";
import Link from "next/link";
import { useState } from "react";
import { cash, type Item } from "@/lib/staff-api";
import { inventoryTree } from "@/lib/inventory-tree";
import { DeviceFields, readDeviceFields } from "./device-fields";
export function InventoryTree({
  items,
  query,
  busy,
  onEdit,
  onReceive,
  onOption,
  onDelete,
  onDevice,
}: {
  items: Item[];
  query: string;
  busy: boolean;
  onEdit: (item: Item) => void;
  onReceive: (item: Item) => void;
  onOption: (item: Item) => void;
  onDelete: (item: Item) => void;
  onDevice: (
    id: string,
    details: ReturnType<typeof readDeviceFields>,
  ) => Promise<void>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const groups = inventoryTree(items, query);
  if (!groups.length) return null;
  return (
    <section
      className="inventory-tree"
      aria-label="Inventory by model, storage and colour"
    >
      <p className="staff-hint">
        Expand a model, then storage and colour to see each available device.
        Counts exclude sold devices.
      </p>
      {groups.map((group) => (
        <details
          key={group.key}
          open={query.trim() ? true : undefined}
          className="inventory-model"
        >
          <summary>
            <strong>{group.name}</strong>
            <span>{group.available} available</span>
          </summary>
          {Array.from(group.storages).map(([storage, variants]) => (
            <details
              key={storage}
              className="inventory-storage"
              open={query.trim() ? true : undefined}
            >
              <summary>
                <strong>{storage}</strong>
                <span>
                  {variants.reduce((s, p) => s + p.available, 0)} available
                </span>
              </summary>
              {variants.map((p) => (
                <details
                  key={p.id}
                  className="inventory-color"
                  open={query.trim() ? true : undefined}
                >
                  <summary>
                    <strong>
                      {p.color || "No colour option"} · {p.condition}
                    </strong>
                    <span>
                      {p.available} available · {cash(p.sellingPrice)}
                    </span>
                  </summary>
                  <div className="inventory-variant-body">
                    <p className="staff-hint">
                      Stock cost {cash(p.stockValue ?? 0)} · Website:{" "}
                      {p.published ? "Published" : "Hidden"}
                    </p>
                    <div className="staff-row-actions">
                      <button
                        className="staff-danger"
                        disabled={busy}
                        onClick={() => onDelete(p)}
                      >
                        Delete item
                      </button>
                      <button onClick={() => onEdit(p)}>Edit product</button>
                      <button onClick={() => onReceive(p)}>
                        Receive stock
                      </button>
                      {p.groupName && (
                        <button onClick={() => onOption(p)}>Add option</button>
                      )}
                      <Link target="_blank" href={`/staff/labels/${p.barcode}`}>
                        QR stickers
                      </Link>
                    </div>
                    {p.units.map((u) => (
                      <div key={u.id} className="inventory-device">
                        <strong>{u.imei || u.serial}</strong>
                        <p>
                          {[
                            p.category !== "Phones" && u.serial !== u.imei
                              ? `Serial: ${u.serial}`
                              : "",
                            u.imei2 ? `IMEI 2: ${u.imei2}` : "",
                            u.osVersion || "OS version unknown",
                            u.batteryHealth == null
                              ? "Battery health unknown"
                              : `Battery ${u.batteryHealth}%`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        <div className="staff-row-actions">
                          <span className="staff-code">{u.barcode}</span>
                          <Link
                            target="_blank"
                            href={`/staff/labels/${u.barcode}`}
                          >
                            Device QR sticker
                          </Link>
                          <button
                            onClick={() =>
                              setEditing(editing === u.id ? null : u.id)
                            }
                          >
                            {editing === u.id
                              ? "Cancel editing"
                              : "Edit device details"}
                          </button>
                        </div>
                        {editing === u.id && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              await onDevice(
                                u.id,
                                readDeviceFields(new FormData(e.currentTarget)),
                              );
                            }}
                          >
                            <DeviceFields prefix="" unit={u} />
                            <button
                              className="button secondary"
                              disabled={busy}
                            >
                              Save device details
                            </button>
                          </form>
                        )}
                      </div>
                    ))}
                    {p.serialized && !p.units.length && (
                      <p className="staff-hint">
                        No available devices. Receive stock to create individual
                        QR stickers.
                      </p>
                    )}
                  </div>
                </details>
              ))}
            </details>
          ))}
        </details>
      ))}
      {!groups.length && (
        <p className="staff-hint">
          {items.length
            ? "No matching models or device identifiers."
            : "Add your first product, then receive its devices."}
        </p>
      )}
    </section>
  );
}
