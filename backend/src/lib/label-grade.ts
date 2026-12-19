export function labelGrade(value: string | null | undefined) {
  return value && ["AA", "A", "AB", "B"].includes(value) ? value : "-";
}
