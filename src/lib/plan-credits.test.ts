// @ts-nocheck -- bun:test types are not installed in this project
import { describe, expect, it } from "bun:test";
import {
  defaultCreditsForInterval,
  manualCreditReference,
  shouldTopupManualSubscription,
} from "./plan-credits";

describe("créditos por pagamento", () => {
  it("concede 200 créditos no plano de 1 mês", () => {
    expect(defaultCreditsForInterval("month")).toBe(200);
  });

  it("concede 1.600 créditos no plano de 6 meses", () => {
    expect(defaultCreditsForInterval("semester")).toBe(1600);
  });

  it("concede 4.000 créditos no plano de 1 ano", () => {
    expect(defaultCreditsForInterval("year")).toBe(4000);
  });

  it("recarrega ao confirmar uma assinatura paga com plano", () => {
    expect(shouldTopupManualSubscription({ status: "ativo", planId: "plano-1", referenceAlreadyApplied: false })).toBe(true);
  });

  it("não recarrega novamente a mesma confirmação", () => {
    expect(shouldTopupManualSubscription({ status: "ativo", planId: "plano-1", referenceAlreadyApplied: true })).toBe(false);
  });

  it("usa uma referência diferente para uma renovação com nova validade", () => {
    const base = { companyId: "empresa-1", planId: "plano-1" };
    expect(manualCreditReference({ ...base, validadeIso: "2026-11-22T23:59:59.000Z" })).not.toBe(
      manualCreditReference({ ...base, validadeIso: "2026-12-22T23:59:59.000Z" }),
    );
  });
});
