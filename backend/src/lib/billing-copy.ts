export const DEFAULT_MOBILE_TERMS = [
  "This invoice is generated with the understanding and their full agreement to the following.",
  "",
  "* Customer has inspected, checked and found the product in good condition. No refund and/or exchange is allowed.",
  "* The sale-person has upon request shown and explained the features of the product and pointed out defects and limitation, if any.",
  "* No warranty is provided for display, touch , physical damage, water damage, or lightning strikes.",
  "* No items will be accepted for return without presenting the original receipt & Products are sold with the warranties that are granted by the manufacturer, or local distributor.",
  "* Details on product warranty are available on manufacturer's website or the produc's warranty guide found on the product packaging.",
].join("\n");

export function splitBillTerms(value: string) {
  const rows = value
    .split("\n")
    .map((row) => row.trim())
    .filter(Boolean);
  const hasIntroduction =
    rows.length > 1 &&
    !/^[*•]\s/.test(rows[0]) &&
    rows.slice(1).every((row) => /^[*•]\s/.test(row));
  return {
    introduction: hasIntroduction ? rows[0] : "",
    clauses: (hasIntroduction ? rows.slice(1) : rows).map((row) =>
      row.replace(/^[*•]\s*/, ""),
    ),
  };
}
