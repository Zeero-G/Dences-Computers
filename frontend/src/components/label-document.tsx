"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { staffApi, cash } from "@/lib/staff-api";
export function LabelDocument({ barcode }: { barcode: string }) {
  const [label, setLabel] = useState<{
    name: string;
    barcode: string;
    price: number;
    serial: string;
    condition: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [quantity, setQuantity] = useState(1);
  useEffect(() => {
    staffApi(`labels/${encodeURIComponent(barcode)}`)
      .then(setLabel)
      .catch((e) => setError(e.message));
  }, [barcode]);
  return (
    <div className="label-page">
      <div className="bill-controls">
        <Link href="/staff">Back to workspace</Link>
        <label>
          Copies
          <input
            type="number"
            min={1}
            max={100}
            value={quantity}
            onChange={(e) =>
              setQuantity(
                Math.max(1, Math.min(100, Number(e.target.value) || 1)),
              )
            }
          />
        </label>
        <button
          className="button primary"
          disabled={!label}
          onClick={() => window.print()}
        >
          <Printer size={17} />
          Print labels
        </button>
        <p>
          50 × 30 mm labels. Print at 100% scale with browser headers/footers
          off. Test a label with your scanner before a full run.
        </p>
      </div>
      {error && (
        <p role="alert" className="staff-error">
          {error}
        </p>
      )}
      {label && (
        <div className="label-sheet">
          {Array.from({ length: quantity }, (_, i) => (
            <article className="barcode-label" key={i}>
              <strong>DENCES · {label.condition}</strong>
              <span>{label.name}</span>
              <img
                src={`/api/business/barcodes/${encodeURIComponent(barcode)}`}
                width={180}
                height={70}
                alt={`Code 128 barcode ${barcode}`}
              />
              <small>{label.serial || cash(label.price)}</small>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
