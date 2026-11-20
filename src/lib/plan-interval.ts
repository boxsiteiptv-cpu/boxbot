export function planIntervalLabel(interval: string | null | undefined): string {
  if (interval === "month") return "mês";
  if (interval === "semester") return "semestre";
  if (interval === "year") return "ano";
  return "período";
}
