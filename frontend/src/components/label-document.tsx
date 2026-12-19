"use client";
import { labelColor } from "../../../backend/src/lib/label-color";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Printer } from "lucide-react";
import { staffApi } from "@/lib/staff-api";
type DeviceLabel = {
  name: string;
  barcode: string;
  serial: string;
  imei: string;
  imei2: string;
  condition: string;
  storage: string;
  color: string;
  osVersion: string;
  batteryHealth: number | null;
  warranty: string;
  device: boolean;
  compact: boolean;
  printedAt: string | null;
};
export function LabelDocument({
  barcode,
  shop,
  lot,
}: {
  barcode: string;
  shop?: string;
  lot?: string;
}) {
  const [batch, setBatch] = useState<{
    labels: DeviceLabel[];
    total: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("unprinted");
  const includePrinted = status !== "unprinted";
  const [category, setCategory] = useState("");
  const [group, setGroup] = useState("");
  const [groups, setGroups] = useState<string[]>([]);
  const [copies, setCopies] = useState("1");
  const validCopies = /^[1-9]\d{0,2}$/.test(copies) && Number(copies) <= 500;
  useEffect(() => {
    if (shop)
      staffApi(`inventory?shop=${encodeURIComponent(shop)}`)
        .then((items: { stockGroup: string }[]) =>
          setGroups(
            [...new Set(items.map((p) => p.stockGroup).filter(Boolean))].sort(),
          ),
        )
        .catch((e) => setError(e.message));
  }, [shop]);
  const [revision, setRevision] = useState(0);
  const [markedMessage, setMarkedMessage] = useState("");
  const [offset, setOffset] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const params = new URLSearchParams({
    offset: String(offset),
    status,
    ...(category ? { category } : {}),
    ...(group ? { group } : {}),
    ...(includePrinted ? { reprint: "true" } : {}),
    ...(barcode === "all" ? { shop: shop ?? "" } : { barcode }),
    ...(lot ? { lot } : {}),
  }).toString();
  useEffect(() => {
    let active = true;
    setBatch(null);
    setError("");
    staffApi(`label-batch?${params}`)
      .then((data) => {
        if (active) setBatch(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [params, revision]);
  function allowReprint() {
    return (
      !batch?.labels.some((l) => l.printedAt) ||
      window.confirm(
        "These stickers include previously printed items. Reprint them intentionally?",
      )
    );
  }
  async function download(openForPrint = false, word = false) {
    if (!validCopies) {
      setError("Enter between 1 and 500 copies");
      return;
    }
    if (!allowReprint()) return;
    const printTab = openForPrint ? window.open("about:blank", "_blank") : null;
    if (openForPrint && !printTab) {
      setError("Allow the print PDF to open, or use Download roll PDF.");
      return;
    }
    setDownloading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/business/${word ? "label-docx" : "label-pdf"}?${params}&copies=${copies}`,
        {
          cache: "no-store",
        },
      );
      if (!response.ok)
        throw new Error((await response.json()).error ?? "PDF download failed");
      const url = URL.createObjectURL(await response.blob());
      if (printTab) printTab.location.replace(url);
      else {
        const link = document.createElement("a");
        link.href = url;
        link.download = `dences-qr-stickers-${offset + 1}.${word ? "docx" : "pdf"}`;
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 300000);
    } catch (e) {
      printTab?.close();
      setError((e as Error).message);
    } finally {
      setDownloading(false);
    }
  }
  return (
    <div className="label-page">
      <div className="bill-controls">
        <Link href="/staff">Back to workspace</Link>
        <button
          className="button primary"
          disabled={!batch?.labels.length || downloading || !validCopies}
          onClick={() => void download(true)}
        >
          <Printer size={17} />
          Open print-ready PDF
        </button>
        <button
          className="button secondary"
          disabled={!batch?.labels.length || downloading || !validCopies}
          onClick={() => void download()}
        >
          <Download size={17} />
          {downloading ? "Preparing download…" : "Download roll PDF"}
        </button>
        <button
          className="button secondary"
          disabled={!batch?.labels.length || downloading || !validCopies}
          onClick={() => void download(false, true)}
        >
          Download Word labels
        </button>
        <div className="staff-form-grid">
          <label className="staff-field">
            <span>Category</span>
            <select
              value={category}
              disabled={downloading}
              onChange={(e) => {
                setCategory(e.target.value);
                setGroup("");
                setOffset(0);
              }}
            >
              <option value="">All categories (mixed paper sizes)</option>
              {["Accessories", "Phones", "Laptops"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {(!category || category === "Accessories") && (
            <label className="staff-field">
              <span>Accessory group</span>
              <select
                value={group}
                disabled={downloading}
                onChange={(e) => {
                  setGroup(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">All groups</option>
                {groups.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
          )}
          <label className="staff-field">
            <span>Printed status</span>
            <select
              value={status}
              disabled={downloading}
              onChange={(e) => {
                setStatus(e.target.value);
                setOffset(0);
              }}
            >
              <option value="unprinted">Not printed</option>
              <option value="printed">Already printed</option>
              <option value="all">All (including printed)</option>
            </select>
          </label>
          <label className="staff-field">
            <span>Copies per item type / device</span>
            <input
              type="number"
              min={1}
              max={500}
              value={copies}
              disabled={downloading}
              onChange={(e) => setCopies(e.target.value)}
            />
          </label>
        </div>
        <button
          className="button secondary"
          disabled={!batch?.labels.length || downloading}
          onClick={async () => {
            if (
              !window.confirm(
                "Confirm these stickers were printed successfully? They will be excluded from normal batches.",
              )
            )
              return;
            try {
              setDownloading(true);
              await staffApi("labels-printed", "POST", {
                barcodes: batch!.labels.map((l) => l.barcode),
                reprint: includePrinted,
              });
              setMarkedMessage(
                "Marked printed. Normal batches now skip these stickers.",
              );
              setRevision((v) => v + 1);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setDownloading(false);
            }
          }}
        >
          Mark these stickers printed
        </button>
        {markedMessage && <p role="status">{markedMessage}</p>}
        <p>
          Accessories: 30 × 20 mm, name, QR and SYS number. Phones and laptops:
          40 × 45 mm. One sticker per PDF page. Choose one category for a single
          paper size. Select the same paper size in your label printer and print
          at 100% / actual size, with no margins or headers and footers. Mark
          successful prints afterwards; downloading or cancelling does not mark
          them.
        </p>
        {batch && (
          <p>
            {batch.total
              ? `${offset + 1}–${Math.min(offset + batch.labels.length, batch.total)} of ${batch.total} stickers`
              : "No items match this selection. Change the filters or receive stock."}
          </p>
        )}
        {batch && batch.total > 500 && (
          <div className="staff-row-actions">
            <button disabled={!offset} onClick={() => setOffset(offset - 500)}>
              Previous 500
            </button>
            <button
              disabled={offset + 500 >= batch.total}
              onClick={() => setOffset(offset + 500)}
            >
              Next 500
            </button>
            <span>Download each batch for all devices.</span>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="staff-error">
          {error}
        </p>
      )}
      {!batch && !error && (
        <p className="bill-controls" role="status">
          Loading device stickers…
        </p>
      )}
      {batch && (
        <div className="qr-roll-preview">
          {batch.labels.map((label) => (
            <article
              className={`qr-roll-label ${label.compact ? "roll-accessory" : "roll-phone"}`}
              key={label.barcode}
            >
              {!label.compact && <strong>DENCES COMPUTERS &amp; MOBILE</strong>}
              <h2>{label.name}</h2>
              {label.compact ? (
                <>
                  <img
                    src={`/api/business/qrs/${encodeURIComponent(label.barcode)}`}
                    width={42}
                    height={42}
                    alt="Product QR"
                  />
                  <p className="accessory-sys">SYS : {label.barcode}</p>
                </>
              ) : (
                <>
                  <div className="qr-roll-body">
                    <dl>
                      {[
                        ["STORAGE", label.storage || "—"],
                        ["CON", label.condition],
                        ["COLOUR", labelColor(label.color)],
                        [
                          "BATTRY",
                          label.batteryHealth == null
                            ? "Unknown"
                            : `${label.batteryHealth}%`,
                        ],
                        ["SYS", label.barcode],
                      ].map(([name, value]) => (
                        <div key={name}>
                          <dt>{name}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <img
                      src={`/api/business/qrs/${encodeURIComponent(label.barcode)}`}
                      width={57}
                      height={57}
                      alt="Device QR"
                    />
                  </div>
                  <div
                    className={`qr-roll-imeis ${label.imei2 ? "has-second-imei" : ""}`}
                  >
                    <p>IMEI : {label.imei || "—"}</p>
                    {label.imei2 && <p>IMEI 2 : {label.imei2}</p>}
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
