"use client";
import { isIPhone } from "../../../backend/src/lib/device-os";
import { asMinor } from "@/lib/staff-api";
import { PhoneColorField } from "./phone-preset-picker";
import { commonPhoneStorages } from "@/lib/phone-presets";
import type { Item } from "@/lib/staff-api";
export function DeviceFields({
  prefix,
  unit,
  receiving = false,
  showSellingPrice = true,
  detailsRequired = false,
  product,
}: {
  receiving?: boolean;
  showSellingPrice?: boolean;
  detailsRequired?: boolean;
  product?: Pick<
    Item,
    "name" | "groupName" | "brand" | "category" | "color" | "storage"
  >;
  prefix: string;
  unit?: Item["units"][number];
}) {
  return (
    <div className="staff-form-grid device-fields">
      {receiving && (
        <label className="staff-field">
          <span>Purchase cost (LKR) *</span>
          <input
            name={`${prefix}unitCost`}
            type="number"
            min="0"
            step="0.01"
            required
          />
        </label>
      )}
      <PhoneColorField
        name={`${prefix}color`}
        model={product?.groupName || product?.name || ""}
        brand={product?.brand || ""}
        initialColor={unit?.color ?? product?.color ?? ""}
        required={detailsRequired}
      />
      <label className="staff-field">
        <span>Storage</span>
        <input
          required={detailsRequired}
          name={`${prefix}storage`}
          maxLength={100}
          defaultValue={unit?.storage ?? product?.storage ?? ""}
          list="device-storage-options"
          placeholder="e.g. 128 GB"
        />
      </label>
      <label className="staff-field">
        <span>Import country</span>
        <input
          name={`${prefix}importCountry`}
          maxLength={100}
          defaultValue={unit?.importCountry ?? ""}
        />
      </label>
      <label className="staff-field">
        <span>Phone condition grade</span>
        <select
          name={`${prefix}grade`}
          required={detailsRequired}
          defaultValue={unit?.grade ?? ""}
        >
          <option value="">Not recorded</option>
          <option>A</option>
          <option>AB</option>
          <option>B</option>
        </select>
      </label>
      {showSellingPrice && (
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
      )}
      <label className="staff-field">
        <span>
          {isIPhone(product) ? "iOS version" : "iOS / Android version"}
        </span>
        <input
          name={`${prefix}osVersion`}
          maxLength={50}
          defaultValue={
            isIPhone(product)
              ? (unit?.osVersion ?? "").replace(/^ios\s*/i, "")
              : (unit?.osVersion ?? "")
          }
          list="device-os-versions"
          placeholder={
            isIPhone(product)
              ? "e.g. 27.1 — iOS is added automatically"
              : "Version shown on this device"
          }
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
      <datalist id="device-storage-options">
        {commonPhoneStorages.map((size) => (
          <option key={size} value={size} />
        ))}
      </datalist>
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
    ...(form.has(`${prefix}unitCost`)
      ? { unitCost: asMinor(form.get(`${prefix}unitCost`)) }
      : {}),
    color: String(form.get(`${prefix}color`) ?? ""),
    storage: String(form.get(`${prefix}storage`) ?? ""),
    importCountry: String(form.get(`${prefix}importCountry`) ?? ""),
    grade: String(form.get(`${prefix}grade`) ?? ""),
    osVersion: String(form.get(`${prefix}osVersion`) ?? ""),
    batteryHealth: health === "" ? null : Number(health),
  };
}
