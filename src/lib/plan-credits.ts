export type PlanInterval = "month" | "semester" | "year";

export const PAYMENT_CREDITS_BY_INTERVAL: Record<PlanInterval, number> = {
  month: 200,
  semester: 1600,
  year: 4000,
};

export function defaultCreditsForInterval(interval: string): number {
  return PAYMENT_CREDITS_BY_INTERVAL[interval as PlanInterval] ?? PAYMENT_CREDITS_BY_INTERVAL.month;
}

export function manualCreditReference(input: {
  companyId: string;
  planId: string;
  validadeIso: string | null;
}): string {
  return `manual:${input.companyId}:${input.planId}:${input.validadeIso ?? "sem-validade"}`;
}

export function shouldTopupManualSubscription(input: {
  status: string;
  planId: string | null;
  referenceAlreadyApplied: boolean;
}): boolean {
  return input.status === "ativo" && !!input.planId && !input.referenceAlreadyApplied;
}
