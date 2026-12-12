"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { cash, staffApi } from "@/lib/staff-api";
import type { exchanges } from "../../../backend/src/modules/exchanges";
type History = Awaited<ReturnType<typeof exchanges>>;
type Phone = {
  kind?: string;
  name: string;
  brand?: string;
  imei: string;
  imei2?: string;
  color?: string;
  storage?: string;
  grade?: string;
  osVersion?: string;
  batteryHealth?: number | null;
  importCountry?: string;
  value: number;
  balance: number;
  notes?: string;
};
export function ExchangeHistory({
  shopId,
  revision,
}: {
  shopId: string;
  revision: number;
}) {
  const [period, setPeriod] = useState("all");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<History | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query);
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      shop: shopId,
      period,
      q: search,
      offset: String(offset),
    });
    staffApi(`exchanges?${params}`)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shopId, period, search, offset, revision, retry]);
  return (
    <section aria-label="Exchange history" aria-busy={loading}>
      <div className="staff-form-row exchange-history-tools">
        <label className="staff-field">
          <span>Search exchanges</span>
          <input
            type="search"
            placeholder="Bill, customer, model or IMEI"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="staff-field">
          <span>Exchange period</span>
          <select
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setOffset(0);
            }}
          >
            <option value="all">All time</option>
            <option value="day">Today</option>
            <option value="week">This week</option>
            <option value="month">This month</option>
            <option value="year">This year</option>
          </select>
        </label>
      </div>
      {loading ? (
        <p role="status">Loading exchanges…</p>
      ) : error ? (
        <div>
          <p className="staff-error" role="alert">
            {error}
          </p>
          <button
            className="button secondary"
            onClick={() => setRetry((n) => n + 1)}
          >
            Try again
          </button>
        </div>
      ) : !data?.items.length ? (
        <p>No completed exchanges match this view.</p>
      ) : (
        <>
          {data.canViewProfit && (
            <p className="staff-hint">
              Total profit = shop phone margin + exchange balance collected.
              This same total is included in Money and Statistics.
            </p>
          )}
          <div className="exchange-history-list">
            {data.items.map((row) => {
              const phone = row.exchange as unknown as Phone;
              return (
                <article key={row.id} className="exchange-history-record">
                  <div className="exchange-history-heading">
                    <div>
                      <h3>
                        <Link href={`/staff/bills/${row.id}`}>
                          {row.number}
                        </Link>
                      </h3>
                      <p>
                        {row.customer} · {row.phone} ·{" "}
                        {row.paidAt
                          ? new Date(row.paidAt).toLocaleString("en-LK", {
                              timeZone: "Asia/Colombo",
                            })
                          : ""}
                      </p>
                    </div>
                    <Link className="text-link" href={`/staff/bills/${row.id}`}>
                      Open bill
                    </Link>
                  </div>
                  <div className="exchange-phones">
                    <div>
                      <h4>Shop phone</h4>
                      {row.lines.map((line, i) => (
                        <p key={i}>
                          {line.name}
                          <br />
                          <span>{line.barcode}</span>
                          <br />
                          {(
                            line.identifiers as {
                              imei?: string;
                              serial?: string;
                              batteryHealth?: number | null;
                            }[]
                          ).map((id, j) => (
                            <span key={j}>
                              IMEI / serial: {id.imei || id.serial}
                              <br />
                              Battery health:{" "}
                              {id.batteryHealth != null
                                ? `${id.batteryHealth}%`
                                : "Not recorded"}
                              <br />
                            </span>
                          ))}
                        </p>
                      ))}
                    </div>
                    <div>
                      <h4>Customer phone</h4>
                      <p>
                        {phone.name} ·{" "}
                        {[phone.color, phone.storage]
                          .filter(Boolean)
                          .join(" · ")}
                        <br />
                        <span>
                          IMEI: {phone.imei}
                          {phone.imei2 ? ` / ${phone.imei2}` : ""}
                        </span>
                      </p>
                      <p>
                        {[
                          phone.grade ? `Grade ${phone.grade}` : "",
                          phone.osVersion,
                          phone.batteryHealth != null
                            ? `Battery ${phone.batteryHealth}%`
                            : "",
                          phone.importCountry,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {phone.notes && <p>{phone.notes}</p>}
                    </div>
                  </div>
                  <dl className="exchange-amounts">
                    <div>
                      <dt>Shop phone price</dt>
                      <dd>{cash(row.total)}</dd>
                    </div>
                    <div>
                      <dt>Customer phone value</dt>
                      <dd>{cash(phone.value)}</dd>
                    </div>
                    <div>
                      <dt>
                        {phone.balance < 0
                          ? "Refund paid"
                          : "Balance collected"}
                      </dt>
                      <dd>{cash(Math.abs(phone.balance))}</dd>
                    </div>
                    {data.canViewProfit && (
                      <>
                        <div>
                          <dt>Shop phone margin</dt>
                          <dd>{cash(row.phoneMargin ?? 0)}</dd>
                        </div>
                        <div>
                          <dt>Total profit</dt>
                          <dd>{cash(row.profit ?? 0)}</dd>
                        </div>
                      </>
                    )}
                  </dl>
                  <p className="staff-hint">
                    {row.paymentMethod}
                    {row.paymentReference ? ` · ${row.paymentReference}` : ""}
                    {phone.kind !== "BILL_ONLY"
                      ? " · Previous exchange with inventory receipt; original margin-only calculation retained."
                      : ""}
                  </p>
                </article>
              );
            })}
          </div>
          <div className="staff-actions">
            <button
              className="button secondary"
              disabled={offset === 0}
              onClick={() => setOffset((n) => Math.max(0, n - 25))}
            >
              Previous
            </button>
            <span>Page {Math.floor(offset / 25) + 1}</span>
            <button
              className="button secondary"
              disabled={!data.hasMore}
              onClick={() => setOffset((n) => n + 25)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
