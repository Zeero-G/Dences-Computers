"use client";
import { useEffect, useState, type InputHTMLAttributes } from "react";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange" | "type" | "step"
> & {
  value: number;
  onValueChange: (value: number) => void;
};
export function QuantityInput({
  value,
  onValueChange,
  min = 1,
  max = 10000,
  ...props
}: Props) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return (
    <input
      {...props}
      type="number"
      inputMode="numeric"
      step={1}
      min={min}
      max={max}
      value={draft}
      onChange={(event) => {
        const next = event.target.value;
        if (!/^\d*$/.test(next)) return;
        setDraft(next);
        const quantity = Number(next);
        if (
          next &&
          Number.isSafeInteger(quantity) &&
          quantity >= Number(min) &&
          quantity <= Number(max)
        )
          onValueChange(quantity);
      }}
    />
  );
}
