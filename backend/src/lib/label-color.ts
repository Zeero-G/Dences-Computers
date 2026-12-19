// This changes sticker text only; the full inventory colour stays unchanged.
export function labelColor(value: string | null | undefined) {
  return value?.trim().split(/\s+/)[0]?.toUpperCase() || "-";
}
