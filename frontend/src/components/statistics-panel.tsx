"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { cash, staffApi } from "@/lib/staff-api";
import type { statistics } from "../../../backend/src/modules/statistics";
type Statistics = Awaited<ReturnType<typeof statistics>>;
const compact = (value: number) =>
  new Intl.NumberFormat("en-LK", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value / 100);
const date = (value: string) =>
  new Date(value).toLocaleDateString("en-LK", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "short",
    day: "numeric",
  });

type PieDatum = {
  id: string;
  name: string;
  detail?: string;
  quantity: number;
  revenue: number;
  value: number;
};
const shortMoney = (value: number) =>
  `LKR ${new Intl.NumberFormat("en-LK", { notation: "compact", maximumFractionDigits: 2 }).format(value / 100)}`;
const pieColors = [
  "#1a1a1a",
  "#777777",
  "#b9b9b9",
  "#4e4e4e",
  "#dedede",
  "#969696",
  "#303030",
  "#c9c9c9",
  "#ececec",
];
function SalesPie({
  rows,
  title,
  basis,
}: {
  rows: PieDatum[];
  title: string;
  basis: string;
}) {
  const total = rows.reduce((sum, row) => sum + Math.max(0, row.value), 0);
  let angle = -Math.PI / 2;
  const point = (a: number, r = 100) => [
    120 + Math.cos(a) * r,
    120 + Math.sin(a) * r,
  ];
  return (
    <div className="statistics-pie-layout">
      <div className="statistics-pie-figure">
        <svg
          viewBox="0 0 240 240"
          role="img"
          aria-label={`${title}. Share by ${basis}. Income and percentages are listed in the legend.`}
        >
          <title>
            {title} — share by {basis}
          </title>
          {total ? (
            rows.map((row, index) => {
              if (row.value <= 0) return null;
              const share = row.value / total,
                end = angle + share * Math.PI * 2;
              const [x1, y1] = point(angle),
                [x2, y2] = point(end),
                [labelX, labelY] = point(angle + share * Math.PI, 65);
              angle = end;
              const color = pieColors[index % pieColors.length];
              const label = `${row.name}: ${row.quantity} sold, income ${cash(row.revenue)}, ${(share * 100).toFixed(1)}% of ${basis}`;
              return (
                <g key={row.id} tabIndex={0} aria-label={label}>
                  <title>{label}</title>
                  {row.value === total ? (
                    <circle
                      cx="120"
                      cy="120"
                      r="100"
                      fill={color}
                      stroke="white"
                      strokeWidth="2"
                    />
                  ) : (
                    <path
                      d={`M 120 120 L ${x1} ${y1} A 100 100 0 ${share > 0.5 ? 1 : 0} 1 ${x2} ${y2} Z`}
                      fill={color}
                      stroke="white"
                      strokeWidth="2"
                    />
                  )}
                  {share >= 0.04 && (
                    <text
                      x={labelX}
                      y={labelY}
                      dy=".35em"
                      textAnchor="middle"
                      fill={
                        parseInt(color.slice(1, 3), 16) > 116
                          ? "#1a1a1a"
                          : "#fff"
                      }
                    >
                      {index + 1}
                    </text>
                  )}
                </g>
              );
            })
          ) : (
            <>
              <circle cx="120" cy="120" r="100" fill="#f0f0f0" />
              <text x="120" y="120" dy=".35em" textAnchor="middle">
                No income
              </text>
            </>
          )}
        </svg>
        <p>Share of {basis}</p>
      </div>
      <ol className="statistics-pie-legend">
        {rows.map((row, index) => (
          <li key={row.id}>
            <span
              className="statistics-pie-key"
              style={{
                backgroundColor: pieColors[index % pieColors.length],
                color:
                  parseInt(
                    pieColors[index % pieColors.length].slice(1, 3),
                    16,
                  ) > 116
                    ? "#1a1a1a"
                    : "#fff",
              }}
              aria-hidden="true"
            >
              {index + 1}
            </span>
            <span className="statistics-pie-label">
              {row.name}{" "}
              <strong title={cash(row.revenue)}>
                ({shortMoney(row.revenue)})
              </strong>
              <small>
                {row.detail ||
                  `${row.quantity} ${row.quantity === 1 ? "item" : "items"} sold`}
              </small>
            </span>
            <strong className="statistics-pie-percent">
              {new Intl.NumberFormat("en-LK", {
                style: "percent",
                maximumFractionDigits: 1,
              }).format(total ? row.value / total : 0)}
            </strong>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Trend({ rows }: { rows: Statistics["trend"] }) {
  const ceiling = Math.max(1, ...rows.flatMap((r) => [r.income, r.expenses]));
  const width = 660,
    left = 60,
    top = 15,
    height = 185,
    plot = width - left - 12;
  const slot = plot / rows.length;
  const bar = Math.min(18, slot * 0.3);
  const labelStep = Math.max(1, Math.ceil(rows.length / 6));
  return (
    <>
      <div className="statistics-legend">
        <span>
          <i />
          Income
        </span>
        <span>
          <i className="expense" />
          Expenses + salaries
        </span>
        <span>LKR</span>
      </div>
      <svg
        className="statistics-trend"
        viewBox={`0 0 ${width} 240`}
        role="img"
        aria-label="Recorded sales income and operating expenses by time. Exact values are available in the chart data table below."
      >
        <title>Income and operating expenses</title>
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
          <g key={fraction}>
            <line
              x1={left}
              x2={width - 12}
              y1={top + height * (1 - fraction)}
              y2={top + height * (1 - fraction)}
              stroke="#e6e6e6"
            />
            <text
              x={left - 8}
              y={top + height * (1 - fraction) + 4}
              textAnchor="end"
            >
              {compact(ceiling * fraction)}
            </text>
          </g>
        ))}
        {rows.map((row, i) => (
          <g
            key={row.key}
            tabIndex={0}
            aria-label={`${row.label}: income ${cash(row.income)}, expenses and salaries ${cash(row.expenses)}`}
          >
            <title>
              {row.label}: Income {cash(row.income)}; expenses + salaries{" "}
              {cash(row.expenses)}
            </title>
            <rect
              x={left + slot * (i + 0.5) - bar - 1}
              y={top + height * (1 - row.income / ceiling)}
              width={bar}
              height={(height * row.income) / ceiling}
              fill="#1a1a1a"
            />
            <rect
              x={left + slot * (i + 0.5) + 1}
              y={top + height * (1 - row.expenses / ceiling)}
              width={bar}
              height={(height * row.expenses) / ceiling}
              fill="#9a9a9a"
            />
            {((i % labelStep === 0 &&
              (i === 0 || rows.length - 1 - i >= labelStep)) ||
              i === rows.length - 1) && (
              <text
                x={left + slot * (i + 0.5)}
                y={top + height + 23}
                textAnchor="middle"
              >
                {row.label}
              </text>
            )}
          </g>
        ))}
      </svg>
      <details className="statistics-chart-data">
        <summary>View chart data</summary>
        <div className="staff-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Income</th>
                <th>Expenses + salaries</th>
                <th>Exchange balances</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}</td>
                  <td>{cash(row.income)}</td>
                  <td>{cash(row.expenses)}</td>
                  <td>{cash(row.exchangeCollected)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
export function StatisticsPanel({
  shopId,
  revision,
}: {
  shopId: string;
  revision: number;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const selectedPeriod = params.get("statsPeriod") ?? "month";
  const period = ["day", "week", "month"].includes(selectedPeriod)
    ? selectedPeriod
    : "month";
  const [data, setData] = useState<Statistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [measure, setMeasure] = useState<"quantity" | "revenue">("quantity");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    staffApi(`statistics?shop=${encodeURIComponent(shopId)}&period=${period}`)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shopId, period, revision, retry]);
  const items = (data?.items ?? [])
    .filter(
      (item) =>
        (category === "all" || item.category === category) &&
        `${item.name} ${item.option} ${item.category}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        b[measure] - a[measure] ||
        b.quantity - a.quantity ||
        a.name.localeCompare(b.name),
    );
  const top = items.slice(0, 8);
  const pieItems: PieDatum[] = top.map((item) => ({
    id: item.productId,
    name: item.name,
    detail: [item.option, `${item.quantity} sold`].filter(Boolean).join(" · "),
    quantity: item.quantity,
    revenue: item.revenue,
    value: item[measure],
  }));
  if (items.length > top.length) {
    const other = items.slice(top.length);
    pieItems.push({
      id: "other",
      name: "Other items",
      detail: `${other.length} other items / variants`,
      quantity: other.reduce((sum, item) => sum + item.quantity, 0),
      revenue: other.reduce((sum, item) => sum + item.revenue, 0),
      value: other.reduce((sum, item) => sum + item[measure], 0),
    });
  }
  return (
    <div className="statistics-panel" aria-busy={loading}>
      <div className="statistics-toolbar">
        <div>
          <h2>Sales and business performance</h2>
        </div>
        <label className="staff-field">
          <span>Period</span>
          <select
            aria-label="Period"
            value={period}
            onChange={(e) => {
              const next = new URLSearchParams(params.toString());
              next.set("statsPeriod", e.target.value);
              router.push(`/staff?${next}`, { scroll: false });
            }}
          >
            <option value="day">Today</option>
            <option value="week">This week</option>
            <option value="month">This month</option>
          </select>
        </label>
      </div>
      {loading ? (
        <p role="status" className="statistics-state">
          Loading statistics…
        </p>
      ) : error ? (
        <div className="statistics-state">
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
      ) : (
        data && (
          <>
            <p className="statistics-period">
              {date(data.start)} – {date(data.end)} · Sri Lanka time ·{" "}
              {data.totals.paidBills} paid bills
            </p>
            <dl className="statistics-totals">
              {[
                ["Shop sales value", cash(data.totals.income)],
                ["Payments collected", cash(data.totals.cashCollected)],
                ["Cost of sold stock", cash(data.totals.stockCost)],
                ["Shop expenses", cash(data.totals.expenses)],
                ["Salary payments", cash(data.totals.salaries)],
                ["Shop phone / item margin", cash(data.totals.phoneMargin)],
                ["Exchange balances", cash(data.totals.exchangeCollected)],
                ["Total recorded profit", cash(data.totals.profit)],
                ["Items sold", data.totals.units.toLocaleString("en-LK")],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <div className="statistics-secondary">
              <span>
                Average bill <strong>{cash(data.totals.averageBill)}</strong>
              </span>
              <span>
                Discounts given <strong>{cash(data.totals.discount)}</strong>
              </span>
              <span>
                Gross profit <strong>{cash(data.totals.grossProfit)}</strong>
              </span>
            </div>
            {!data.totals.paidBills && (
              <p className="statistics-note">
                No paid sales in this period. Any recorded expenses and salaries
                are still included.
              </p>
            )}
            <section className="statistics-section">
              <h3>Income and expenses over time</h3>
              <p className="staff-hint">
                Operating expenses include shop expenses and salary payments.
                Total recorded profit adds exchange balances to the shop phone
                margin, then deducts expenses and salaries. Sales value includes
                the customer phone’s agreed value; payments collected shows the
                amount received.
              </p>
              <Trend rows={data.trend} />
            </section>
            <section className="statistics-section">
              <div className="statistics-heading">
                <div>
                  <h3>Best-selling items</h3>
                  <p className="staff-hint">
                    Rank by units sold or sales income. Prices use the amount
                    actually billed.
                  </p>
                </div>
                <label className="staff-field">
                  <span>Rank by</span>
                  <select
                    aria-label="Rank by"
                    value={measure}
                    onChange={(e) =>
                      setMeasure(e.target.value as "quantity" | "revenue")
                    }
                  >
                    <option value="quantity">Units sold</option>
                    <option value="revenue">Sales income</option>
                  </select>
                </label>
              </div>
              <div className="statistics-filters">
                <label className="staff-search">
                  <Search size={18} />
                  <input
                    type="search"
                    aria-label="Search statistics items"
                    placeholder="Search item or model"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <label className="staff-field">
                  <span>Category</span>
                  <select
                    aria-label="Category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="all">All categories</option>
                    {["Phones", "Laptops", "Accessories", "Other"].map(
                      (name) => (
                        <option key={name}>{name}</option>
                      ),
                    )}
                  </select>
                </label>
              </div>
              {items.length ? (
                <>
                  <SalesPie
                    rows={pieItems}
                    title="Best-selling items"
                    basis={
                      measure === "quantity" ? "units sold" : "sales income"
                    }
                  />
                </>
              ) : (
                <p className="statistics-note">
                  {data.items.length
                    ? "No sold items match these filters."
                    : "Best sellers will appear after a paid sale is recorded."}
                </p>
              )}
            </section>
            <div className="statistics-split">
              <section className="statistics-section">
                <h3>Sales by category</h3>
                {data.categories.length ? (
                  <SalesPie
                    rows={data.categories.map((row) => ({
                      id: row.name,
                      name: row.name,
                      quantity: row.quantity,
                      revenue: row.revenue,
                      value: row.revenue,
                    }))}
                    title="Sales by category"
                    basis="sales income"
                  />
                ) : (
                  <p className="staff-hint">
                    No sales to compare in this period.
                  </p>
                )}
              </section>
              <section className="statistics-section">
                <h3>Selling items to restock</h3>
                <p className="staff-hint">
                  Items sold this period that are now at or below their stock
                  alert.
                </p>
                {data.restock.length ? (
                  <ul className="statistics-list">
                    {data.restock.slice(0, 10).map((item) => (
                      <li key={item.productId}>
                        <span>
                          {item.name}
                          <small>{item.option}</small>
                        </span>
                        <strong>{item.available} left</strong>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="staff-hint">
                    No low-stock sellers in this period.
                  </p>
                )}
              </section>
            </div>
            <section className="statistics-section">
              <h3>Available items with no sales this period</h3>
              <p className="staff-hint">
                Up to 10 items with the most units still available.
              </p>
              {data.noSales.length ? (
                <ul className="statistics-list">
                  {data.noSales.map((item) => (
                    <li key={item.productId}>
                      <span>{item.name}</span>
                      <strong>{item.available} available</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="staff-hint">
                  No available items without a sale in this period.
                </p>
              )}
            </section>
            <p className="statistics-footnote">
              Unpaid bills are excluded. These figures reflect recorded activity
              in this system.
            </p>
          </>
        )
      )}
    </div>
  );
}
