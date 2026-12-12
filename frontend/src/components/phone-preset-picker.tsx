"use client";
import { useEffect, useRef, useState } from "react";
import {
  phonePresets,
  findPhonePreset,
  commonPhoneStorages,
  type PhoneBrand,
} from "@/lib/phone-presets";
export function PhonePresetPicker({
  canApply,
  initialModel,
  initialBrand,
  onPhoneSelected,
}: {
  canApply: boolean;
  initialModel: string;
  initialBrand: string;
  onPhoneSelected?: () => void;
}) {
  const [brand, setBrand] = useState<PhoneBrand>(
    ["Apple", "Samsung", "Xiaomi"].includes(initialBrand)
      ? (initialBrand as PhoneBrand)
      : "Apple",
  );
  const [model, setModel] = useState("");
  const preset = findPhonePreset(
    model || initialModel,
    model ? brand : initialBrand,
  );
  const storages = preset?.storages ?? commonPhoneStorages;
  return (
    <>
      <datalist id="phone-storage-options">
        {storages.map((size) => (
          <option key={size} value={size} />
        ))}
      </datalist>
      {canApply && (
        <fieldset className="phone-preset-picker">
          <legend>Start with a phone model (optional)</legend>
          <div className="staff-form-row">
            <label className="staff-field">
              <span>Suggested brand</span>
              <select
                value={brand}
                onChange={(e) => {
                  setBrand(e.target.value as PhoneBrand);
                  setModel("");
                }}
              >
                {["Apple", "Samsung", "Xiaomi"].map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <label className="staff-field">
              <span>Suggested phone model</span>
              <input
                list="phone-model-options"
                placeholder="Search device model, e.g. iPhone 14"
                value={model}
                onChange={(e) => {
                  const value = e.target.value;
                  setModel(value);
                  const chosen = findPhonePreset(value, brand);
                  const form = e.currentTarget.form;
                  if (!chosen || !form) return;
                  onPhoneSelected?.();
                  for (const [name, next] of Object.entries({
                    name: chosen.model,
                    brand: chosen.brand,
                    groupName: chosen.model,
                    category: "Phones",
                  })) {
                    const field = form.elements.namedItem(name);
                    if (
                      field instanceof HTMLInputElement ||
                      field instanceof HTMLSelectElement
                    ) {
                      field.value = next;
                      field.dispatchEvent(
                        new Event("change", { bubbles: true }),
                      );
                    }
                  }
                  const storage = form.elements.namedItem("storage");
                  if (storage instanceof HTMLInputElement) storage.value = "";
                  const tracking = form.elements.namedItem("serialized");
                  if (
                    tracking instanceof HTMLInputElement &&
                    !tracking.disabled
                  )
                    tracking.checked = true;
                }}
              />
              <datalist id="phone-model-options">
                {phonePresets
                  .filter((p) => p.brand === brand)
                  .map((p) => (
                    <option key={p.model} value={p.model} />
                  ))}
              </datalist>
            </label>
          </div>
          <p className="staff-hint">
            Suggestions fill the model, brand and phone category. Choose the
            actual colour and storage when receiving each device. Models and
            storage can always be entered manually; regional options may differ.
            Prices and stock are never filled automatically.
          </p>
        </fieldset>
      )}
    </>
  );
}

export function PhoneColorField({
  model,
  brand,
  initialColor,
  name = "color",
  required = false,
}: {
  model: string;
  brand: string;
  initialColor: string;
  name?: string;
  required?: boolean;
}) {
  const ref = useRef<HTMLLabelElement>(null);
  const [identity, setIdentity] = useState({ model, brand });
  const [color, setColor] = useState(initialColor);
  const [manual, setManual] = useState(!findPhonePreset(model, brand));
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const update = (event: Event) => {
      const target = event.target as HTMLInputElement;
      if (!["name", "groupName", "brand"].includes(target.name)) return;
      const value = (name: string) =>
        (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "";
      const next = {
        model: value("groupName") || value("name"),
        brand: value("brand"),
      };
      setIdentity(next);
      setManual(!findPhonePreset(next.model, next.brand));
    };
    form.addEventListener("change", update);
    form.addEventListener("input", update);
    return () => {
      form.removeEventListener("change", update);
      form.removeEventListener("input", update);
    };
  }, []);
  const colors = findPhonePreset(identity.model, identity.brand)?.colors ?? [];
  return (
    <label className="staff-field" ref={ref}>
      <span>Colour</span>
      {manual ? (
        <>
          <input
            name={name}
            aria-label="Colour"
            required={required}
            maxLength={100}
            value={color}
            onChange={(e) => setColor(e.target.value)}
            placeholder="Enter colour"
          />
          {colors.length > 0 && (
            <button
              type="button"
              className="text-link"
              onClick={() => setManual(false)}
            >
              Choose a suggested colour
            </button>
          )}
        </>
      ) : (
        <select
          name={name}
          aria-label="Colour"
          required={required}
          value={color}
          onChange={(e) => {
            if (e.target.value === "__manual") setManual(true);
            else setColor(e.target.value);
          }}
        >
          <option value="">Choose colour</option>
          {Array.from(new Set([...colors, ...(color ? [color] : [])])).map(
            (c) => (
              <option key={c}>{c}</option>
            ),
          )}
          <option value="__manual">Other / enter manually</option>
        </select>
      )}
    </label>
  );
}
