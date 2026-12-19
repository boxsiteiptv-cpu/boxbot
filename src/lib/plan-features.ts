// Recursos da plataforma, iguais em todos os planos. Client-safe (sem segredos).
// Os limites numéricos vivem na tabela `plan` (limite_*); este arquivo cobre
// features booleanas que o front precisa ler para esconder/bloquear UI.

export type PlanSlug = "bronze" | "prata" | "ouro";

export type PlanFeatures = {
  providersIA: Array<"gemini" | "openai" | "anthropic">;
  googleCalendar: boolean;
  automacoes: boolean;
  apiWebhooks: boolean;
  relatoriosAvancados: boolean;
  suportePrioritario: boolean;
  financeiro: boolean;
};

// Todos os recursos e integrações valem para qualquer plano; o plano define só limites e créditos.
const ALL_FEATURES: PlanFeatures = {
  providersIA: ["gemini", "openai", "anthropic"],
  googleCalendar: true,
  automacoes: true,
  apiWebhooks: true,
  relatoriosAvancados: true,
  suportePrioritario: true,
  financeiro: true,
};

export const PLAN_LABEL: Record<PlanSlug, string> = {
  bronze: "Mensal",
  prata: "Prata semestral",
  ouro: "Ouro anual",
};

export function normalizePlanSlug(slug?: string | null): PlanSlug {
  const s = String(slug || "").toLowerCase().trim();
  if (s === "prata" || s === "semestral" || s === "pro") return "prata";
  if (s === "ouro" || s === "anual" || s === "business") return "ouro";
  return "bronze";
}

export function featuresFor(_slug?: string | null): PlanFeatures {
  return ALL_FEATURES;
}

export function planLabel(slug?: string | null): string {
  return PLAN_LABEL[normalizePlanSlug(slug)];
}

export function allowsFinanceiro(slug?: string | null): boolean {
  return featuresFor(slug).financeiro;
}

export function allowsProvider(slug: string | null | undefined, provider: string): boolean {
  const f = featuresFor(slug);
  return f.providersIA.includes(provider as any);
}
