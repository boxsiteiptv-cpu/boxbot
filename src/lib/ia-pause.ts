export const IA_PAUSE_MINUTES = [10, 20, 30, 60] as const;
export type IaPauseMinutes = (typeof IA_PAUSE_MINUTES)[number];

export function normalizeIaPauseMinutes(value: unknown): IaPauseMinutes {
  const minutes = Number(value);
  return IA_PAUSE_MINUTES.includes(minutes as IaPauseMinutes)
    ? (minutes as IaPauseMinutes)
    : 30;
}

export function calculatePauseUntil(value: unknown, now = new Date()): string {
  const minutes = normalizeIaPauseMinutes(value);
  return new Date(now.getTime() + minutes * 60_000).toISOString();
}

export function isPauseActive(
  pausado: boolean | null | undefined,
  pausadoAte: string | null | undefined,
  now = new Date(),
): boolean {
  if (!pausado) return false;
  if (!pausadoAte) return true;
  const expiresAt = new Date(pausadoAte).getTime();
  if (!Number.isFinite(expiresAt)) return true;
  return expiresAt > now.getTime();
}

export function pauseMinutesLabel(value: unknown): string {
  const minutes = normalizeIaPauseMinutes(value);
  return minutes === 60 ? "1 hora" : `${minutes} minutos`;
}
