// Feature flags por plano. Client-safe (sem segredos).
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

export const PLAN_FEATURES: Record<PlanSlug, PlanFeatures> = {
  bronze: {
    providersIA: ["gemini", "openai", "anthropic"],
    googleCalendar: false,
    automacoes: false,
    apiWebhooks: false,
    relatoriosAvancados: false,
    suportePrioritario: false,
    financeiro: false,
  },
  prata: {
    providersIA: ["gemini", "openai", "anthropic"],
    googleCalendar: true,
    automacoes: true,
    apiWebhooks: false,
    relatoriosAvancados: true,
    suportePrioritario: true,
    financeiro: true,
  },
  ouro: {
    providersIA: ["gemini", "openai", "anthropic"],
    googleCalendar: true,
    automacoes: true,
    apiWebhooks: true,
    relatoriosAvancados: true,
    suportePrioritario: true,
    financeiro: true,
  },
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

export function featuresFor(slug?: string | null): PlanFeatures {
  return PLAN_FEATURES[normalizePlanSlug(slug)];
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
