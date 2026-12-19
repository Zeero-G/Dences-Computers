// Group digits without converting to floating point or losing typed decimal zeros.
export function formatMoneyInput(value: string | number) {
  const [whole, fraction] = String(value).replaceAll(",", "").split(".");
  return (
    whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
    (fraction === undefined ? "" : `.${fraction}`)
  );
}
export function moneyInputValue(value: string) {
  const raw = value.replaceAll(",", "");
  return /^\d{0,7}(?:\.\d{0,2})?$/.test(raw) ? raw : null;
}
