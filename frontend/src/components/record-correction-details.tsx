"use client";
import { cash } from "@/lib/staff-api";
type Snapshot = {
  number?: string;
  version?: number;
  customer?: string;
  customerAddress?: string;
  phone?: string;
  total?: number;
  cost?: number;
  paymentMethod?: string;
  paymentReference?: string;
  title?: string;
  description?: string;
  amount?: number;
  method?: string;
  reference?: string;
  period?: string;
  employeeId?: string;
  employee?: { name?: string };
  lines?: {
    name: string;
    quantity: number;
    unitPrice: number;
    warranty: string;
    batteryWarranty?: string;
    identifiers?: { imei?: string; serial?: string }[];
  }[];
};
function Record({ value }: { value: Snapshot }) {
  const rows: [string, string][] = [];
  if (value.number) rows.push(["Invoice", value.number]);
  if (value.customer != null)
    rows.push(
      ["Customer", value.customer],
      ["Address", value.customerAddress || "Not recorded"],
      ["Phone", value.phone || "Not recorded"],
    );
  if (value.title)
    rows.push(
      ["Expense", value.title],
      ["Description", value.description || "—"],
    );
  if (value.employee || value.employeeId)
    rows.push(
      ["Employee", value.employee?.name || value.employeeId || ""],
      ["Salary month", value.period || ""],
    );
  if (value.total != null) rows.push(["Total", cash(value.total)]);
  if (value.cost != null && value.total != null)
    rows.push(
      ["Cost of sold stock", cash(value.cost)],
      ["Gross profit", cash(value.total - value.cost)],
    );
  if (value.amount != null) rows.push(["Amount", cash(value.amount)]);
  rows.push(
    ["Payment", value.paymentMethod || value.method || "Not paid"],
    ["Reference", value.paymentReference || value.reference || "—"],
    ["Revision", String(value.version ?? 0)],
  );
  return (
    <>
      <dl>
        {rows.map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      {value.lines && (
        <ul>
          {value.lines.map((line, i) => (
            <li key={i}>
              <strong>{line.name}</strong>
              <span>
                {line.quantity} × {cash(line.unitPrice)} · {line.warranty}
              </span>
              {line.batteryWarranty && (
                <small>Battery warranty: {line.batteryWarranty}</small>
              )}
              {line.identifiers?.map((unit, index) => (
                <small key={index}>
                  {unit.imei
                    ? `IMEI: ${unit.imei}`
                    : unit.serial
                      ? `Serial: ${unit.serial}`
                      : ""}
                </small>
              ))}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
export function CorrectionDetails({
  details,
}: {
  details: Record<string, unknown>;
}) {
  return (
    <details className="correction-details">
      <summary>View correction</summary>
      <p>
        <strong>Reason:</strong> {String(details.reason ?? "")}
      </p>
      {details.actorName != null && (
        <p>Changed by {String(details.actorName)}</p>
      )}
      <div className="correction-comparison">
        <section>
          <h4>Before</h4>
          <Record value={details.before as Snapshot} />
        </section>
        <section>
          <h4>After</h4>
          <Record value={details.after as Snapshot} />
        </section>
      </div>
    </details>
  );
}
