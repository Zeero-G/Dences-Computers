"use client";
import { useRef, useState, type FormEvent } from "react";
import { asMinor, staffApi } from "@/lib/staff-api";
import { operationId } from "@/lib/operation-id";
export type FinanceRecord = {
  id: string;
  version: number;
  amount: number;
  method: string;
  reference: string;
  title?: string;
  description?: string;
  employeeId?: string;
  period?: string;
};
export function FinanceCorrectionForm({
  kind,
  record: initialRecord,
  employees,
  onSaved,
  onCancel,
}: {
  kind: "expenses" | "salaries";
  record: FinanceRecord;
  employees: { id: string; name: string; userId: string | null }[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [record] = useState(initialRecord);
  const [method, setMethod] = useState(record.method);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const operation = useRef({ signature: "", id: "" });
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const payload = {
        version: record.version,
        reason: form.get("reason"),
        amount: asMinor(form.get("amount")),
        method,
        reference: method === "TRANSFER" ? form.get("reference") : "",
        ...(kind === "expenses"
          ? { title: form.get("title"), description: form.get("description") }
          : { employeeId: form.get("employeeId"), period: form.get("period") }),
      };
      const signature = JSON.stringify(payload);
      if (operation.current.signature !== signature)
        operation.current = { signature, id: operationId() };
      await staffApi(`${kind}/${record.id}`, "PATCH", {
        ...payload,
        operationId: operation.current.id,
      });
      onSaved();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Correction could not be saved",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="staff-editor compact correction-editor" onSubmit={save}>
      <h4>Correct {kind === "expenses" ? "expense" : "salary payment"}</h4>
      {kind === "expenses" ? (
        <>
          <label className="staff-field">
            <span>Expense title *</span>
            <input
              name="title"
              defaultValue={record.title}
              maxLength={200}
              required
            />
          </label>
          <label className="staff-field">
            <span>Description</span>
            <textarea
              name="description"
              defaultValue={record.description}
              maxLength={2000}
            />
          </label>
        </>
      ) : (
        <>
          <label className="staff-field">
            <span>Employee *</span>
            <select name="employeeId" defaultValue={record.employeeId} required>
              {employees
                .filter(
                  (employee) =>
                    employee.userId || employee.id === record.employeeId,
                )
                .map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="staff-field">
            <span>Salary month *</span>
            <input
              type="month"
              name="period"
              defaultValue={record.period}
              required
            />
          </label>
        </>
      )}
      <label className="staff-field">
        <span>Amount (LKR) *</span>
        <input
          type="number"
          name="amount"
          min="0.01"
          step="0.01"
          defaultValue={(record.amount / 100).toFixed(2)}
          required
        />
      </label>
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
            defaultValue={record.reference}
            required
          />
        </label>
      )}
      <label className="staff-field">
        <span>Reason for correction *</span>
        <textarea
          name="reason"
          minLength={3}
          maxLength={500}
          placeholder="Explain what was entered incorrectly"
          required
        />
      </label>
      <p className="staff-hint">
        The original record and this correction are kept in System activity. The
        recorded payment date stays the same.
      </p>
      {error && (
        <p className="staff-error" role="alert">
          {error}
        </p>
      )}
      <div className="staff-row-actions">
        <button className="button primary" disabled={busy}>
          Save correction
        </button>
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
