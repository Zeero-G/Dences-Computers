"use client";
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
  const [includePrinted, setIncludePrinted] = useState(false);
  const [revision, setRevision] = useState(0);
  const [markedMessage, setMarkedMessage] = useState("");
  const [offset, setOffset] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const params = new URLSearchParams({
    offset: String(offset),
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
        `/api/business/${word ? "label-docx" : "label-pdf"}?${params}`,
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
        link.download = `dences-qr-stickers-40x46-${offset + 1}.${word ? "docx" : "pdf"}`;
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
          disabled={!batch?.labels.length || downloading}
          onClick={() => void download(true)}
        >
          <Printer size={17} />
          Open print-ready PDF
        </button>
        <button
          className="button secondary"
          disabled={!batch?.labels.length || downloading}
          onClick={() => void download()}
        >
          <Download size={17} />
          {downloading ? "Preparing download…" : "Download roll PDF"}
        </button>
        <button
          className="button secondary"
          disabled={!batch?.labels.length || downloading}
          onClick={() => void download(false, true)}
        >
          Download Word labels
        </button>
        <label className="staff-check">
          <input
            type="checkbox"
            checked={includePrinted}
            onChange={(e) => {
              setIncludePrinted(e.target.checked);
              setOffset(0);
            }}
          />
          Include already printed stickers (reprint)
        </label>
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
          Roll labels: 40 mm wide × 46 mm high, one sticker per page. Select the
          same paper size in your label printer and print at 100% / actual size,
          with no margins or headers and footers. Mark successful prints
          afterwards; downloading or cancelling does not mark them.
        </p>
        {batch && (
          <p>
            {batch.total
              ? `${offset + 1}–${Math.min(offset + batch.labels.length, batch.total)} of ${batch.total} stickers`
              : "No unprinted items in this selection. Include already printed stickers to reprint, or receive new stock."}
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
              <strong>DENCES COMPUTERS &amp; MOBILE</strong>
              <h2>{label.name}</h2>
              {label.compact ? (
                <img
                  src={`/api/business/qrs/${encodeURIComponent(label.barcode)}`}
                  width={84}
                  height={84}
                  alt="Product QR"
                />
              ) : (
                <>
                  <div className="qr-roll-body">
                    <dl>
                      {[
                        ["Storage", label.storage || "—"],
                        ["OS", label.osVersion || "Unknown"],
                        ["Condition", label.condition],
                        ["Colour", label.color || "—"],
                        [
                          "Battery",
                          label.batteryHealth == null
                            ? "Unknown"
                            : `${label.batteryHealth}%`,
                        ],
                      ].map(([name, value]) => (
                        <div key={name}>
                          <dt>{name}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <img
                      src={`/api/business/qrs/${encodeURIComponent(label.barcode)}`}
                      width={68}
                      height={68}
                      alt="Device QR"
                    />
                  </div>
                  <p>IMEI: {label.imei || "—"}</p>
                  {label.imei2 && <p>IMEI 2: {label.imei2}</p>}
                </>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
