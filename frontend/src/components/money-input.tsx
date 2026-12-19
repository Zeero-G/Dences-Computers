"use client";
import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { formatMoneyInput, moneyInputValue } from "@/lib/money-input";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "inputMode" | "value" | "defaultValue" | "onChange" | "step"
> & {
  value?: string;
  defaultValue?: string | number;
  onValueChange?: (value: string) => void;
};
export function MoneyInput({
  value,
  defaultValue = "",
  onValueChange,
  min = 0,
  max = "9999999.99",
  ...props
}: Props) {
  const [draft, setDraft] = useState(String(defaultValue));
  const input = useRef<HTMLInputElement>(null);
  const raw = value ?? draft;
  const formatted = formatMoneyInput(raw);
  useEffect(() => {
    const field = input.current;
    if (!field) return;
    const amount = Number(raw);
    field.setCustomValidity(
      raw &&
        (!/^\d{1,7}(\.\d{1,2})?$/.test(raw) ||
          amount < Number(min) ||
          amount > Number(max))
        ? `Enter an amount from ${formatMoneyInput(min)} to ${formatMoneyInput(max)}, with up to two decimal places.`
        : "",
    );
  }, [raw, min, max]);
  useEffect(() => {
    const form = input.current?.form;
    const reset = () => setDraft(String(defaultValue));
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [defaultValue]);
  return (
    <input
      {...props}
      ref={input}
      type="text"
      inputMode="decimal"
      value={formatted}
      onChange={(event) => {
        const field = event.currentTarget;
        const next = moneyInputValue(field.value);
        if (next === null) return;
        const logicalCaret = field.value
          .slice(0, field.selectionStart ?? field.value.length)
          .replaceAll(",", "").length;
        setDraft(next);
        onValueChange?.(next);
        requestAnimationFrame(() => {
          if (document.activeElement !== field) return;
          let position = 0,
            digits = 0;
          while (position < field.value.length && digits < logicalCaret) {
            if (field.value[position] !== ",") digits++;
            position++;
          }
          field.setSelectionRange(position, position);
        });
      }}
    />
  );
}
