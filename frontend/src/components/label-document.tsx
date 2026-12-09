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
  async function download() {
    if (!allowReprint()) return;
    setDownloading(true);
    setError("");
    try {
      const response = await fetch(`/api/business/label-pdf?${params}`, {
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error((await response.json()).error ?? "PDF download failed");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `dences-qr-stickers-${offset + 1}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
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
          disabled={!batch?.labels.length}
          onClick={() => {
            if (allowReprint()) window.print();
          }}
        >
          <Printer size={17} />
          Print A4 stickers
        </button>
        <button
          className="button secondary"
          disabled={!batch?.labels.length || downloading}
          onClick={download}
        >
          <Download size={17} />
          {downloading ? "Preparing PDF…" : "Download A4 PDF"}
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
          Phones: 62 × 42 mm, 15 per A4 page. Accessories: 45 × 24 mm, 40 per
          page. Print at 100% / actual size with headers and footers off. Mark
          successful prints afterwards; downloading or cancelling the print
          dialog does not mark them.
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
      {batch &&
        [false, true].flatMap((compact) => {
          const labels = batch.labels.filter((l) => !!l.compact === compact),
            size = compact ? 40 : 15;
          return Array.from(
            { length: Math.ceil(labels.length / size) },
            (_, page) => (
              <div
                key={`${compact}-${page}`}
                className={`qr-a4-sheet ${compact ? "accessory-sheet" : "phone-sheet"}`}
              >
                {labels.slice(page * size, page * size + size).map((label) => (
                  <article
                    className={`qr-device-label ${compact ? "accessory-label" : "phone-label"}`}
                    key={label.barcode}
                  >
                    <strong>DENCES COMPUTERS &amp; MOBILE</strong>
                    <h2>{label.name}</h2>
                    {compact ? (
                      <img
                        src={`/api/business/qrs/${encodeURIComponent(label.barcode)}`}
                        width={60}
                        height={60}
                        alt="Product QR"
                      />
                    ) : (
                      <>
                        <div className="qr-label-body">
                          <dl>
                            <div>
                              <dt>Storage</dt>
                              <dd>{label.storage || "—"}</dd>
                            </div>
                            <div>
                              <dt>OS</dt>
                              <dd>{label.osVersion || "Unknown"}</dd>
                            </div>
                            <div>
                              <dt>Condition</dt>
                              <dd>{label.condition}</dd>
                            </div>
                            <div>
                              <dt>Colour</dt>
                              <dd>{label.color || "—"}</dd>
                            </div>
                            <div>
                              <dt>Battery</dt>
                              <dd>
                                {label.batteryHealth == null
                                  ? "Unknown"
                                  : `${label.batteryHealth}%`}
                              </dd>
                            </div>
                          </dl>
                          <img
                            src={`/api/business/qrs/${encodeURIComponent(label.barcode)}`}
                            width={90}
                            height={90}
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
            ),
          );
        })}
    </div>
  );
}
