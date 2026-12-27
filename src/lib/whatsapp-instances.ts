export type WhatsappInstanceSummary = {
  id?: string;
  instance_name: string;
  label?: string | null;
  numero?: string | null;
  status: string;
};

export function normalizeInstanceLimit(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.floor(n);
}

export function canAddWhatsappInstance(currentCount: number, limit: number): boolean {
  return currentCount < normalizeInstanceLimit(limit);
}

export function aggregateWhatsappStatus(
  rows: Array<{ status?: string | null }>,
): "connected" | "connecting" | "disconnected" {
  if (rows.some((r) => r.status === "connected" || r.status === "open")) return "connected";
  if (rows.some((r) => r.status === "connecting")) return "connecting";
  return "disconnected";
}

export function pickPreferredInstance<T extends { instance_name: string; status: string }>(
  rows: T[],
  preferredInstanceName?: string | null,
): T | null {
  if (!rows.length) return null;
  const isConnected = (r: T) => r.status === "connected" || r.status === "open";
  if (preferredInstanceName) {
    const exact = rows.find((r) => r.instance_name === preferredInstanceName);
    if (exact && isConnected(exact)) return exact;
    const anyConnected = rows.find(isConnected);
    if (anyConnected) return anyConnected;
    if (exact) return exact;
  }
  return rows.find(isConnected) ?? rows[0] ?? null;
}

export function deriveWhatsappInstanceName(
  companyId: string,
  existingNames: string[],
  randomSuffix?: () => string,
): string {
  const clean = companyId.replace(/-/g, "");
  const existing = new Set(existingNames);
  const legacy = `atendezap_${clean.slice(0, 16)}`;
  if (!existing.has(legacy)) return legacy;
  const makeSuffix = randomSuffix ?? (() => crypto.randomUUID().replace(/-/g, "").slice(0, 6));
  for (let i = 0; i < 10; i++) {
    const candidate = `atendezap_${clean.slice(0, 12)}_${makeSuffix()}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `atendezap_${clean.slice(0, 10)}_${Date.now().toString(36)}`;
}