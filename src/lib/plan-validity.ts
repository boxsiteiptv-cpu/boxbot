/** Meses de acesso que cada período de plano concede a partir da ativação. */
const MONTHS: Record<string, number> = { month: 1, semester: 6, year: 12 };

/** Data (AAAA-MM-DD) até quando o plano vale se ativado em `from`; "" para período desconhecido. */
export function planValidUntil(intervalo: string | null | undefined, from: Date = new Date()): string {
  const months = MONTHS[intervalo ?? ""];
  if (!months) return "";
  const day = from.getDate();
  const end = new Date(from.getFullYear(), from.getMonth() + months, 1);
  // Mantém o dia do mês, sem pular para o mês seguinte em meses mais curtos.
  end.setDate(Math.min(day, new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate()));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${end.getFullYear()}-${p(end.getMonth() + 1)}-${p(end.getDate())}`;
}
