"use client";
import { asMinor } from "@/lib/staff-api";
import type { Item } from "@/lib/staff-api";
export function DeviceFields({
  prefix,
  unit,
}: {
  prefix: string;
  unit?: Item["units"][number];
}) {
  return (
    <div className="staff-form-grid device-fields">
      <label className="staff-field">
        <span>Selling price (LKR) *</span>
        <input
          name={`${prefix}sellingPrice`}
          type="number"
          min="0.01"
          step="0.01"
          required
          defaultValue={
            unit?.sellingPrice == null ? "" : unit.sellingPrice / 100
          }
        />
      </label>
      <label className="staff-field">
        <span>iOS / Android version</span>
        <input
          name={`${prefix}osVersion`}
          maxLength={50}
          defaultValue={unit?.osVersion ?? ""}
          list="device-os-versions"
          placeholder="Version shown on this device"
        />
      </label>
      <label className="staff-field">
        <span>Battery health (%)</span>
        <input
          name={`${prefix}batteryHealth`}
          type="number"
          min={0}
          max={100}
          step={1}
          defaultValue={unit?.batteryHealth ?? ""}
          placeholder="Unknown"
        />
      </label>
    </div>
  );
}
export function DeviceSuggestions({ versions = [] }: { versions?: string[] }) {
  return (
    <>
      <datalist id="device-os-versions">
        {Array.from(new Set(versions.filter(Boolean))).map((v) => (
          <option key={v}>{v}</option>
        ))}
      </datalist>
      <datalist id="device-warranties">
        {[
          "No warranty",
          "7 days",
          "1 month",
          "3 months",
          "6 months",
          "12 months",
        ].map((v) => (
          <option key={v}>{v}</option>
        ))}
      </datalist>
    </>
  );
}
export function readDeviceFields(form: FormData, prefix = "") {
  const health = String(form.get(`${prefix}batteryHealth`) ?? "").trim();
  const price = form.get(`${prefix}sellingPrice`);
  return {
    ...(price != null && String(price).trim()
      ? { sellingPrice: asMinor(price) }
      : {}),
    osVersion: String(form.get(`${prefix}osVersion`) ?? ""),
    batteryHealth: health === "" ? null : Number(health),
  };
}
