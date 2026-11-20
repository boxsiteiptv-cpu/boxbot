// @ts-nocheck -- bun:test types are not installed in this project
import { describe, expect, it } from "bun:test";
import { allowsFinanceiro, PLAN_LABEL, planLabel } from "./plan-features";

describe("disponibilidade do módulo financeiro", () => {
  it("bloqueia o financeiro no plano Mensal/Bronze", () => {
    expect(allowsFinanceiro("bronze")).toBe(false);
  });

  it("libera o financeiro no plano Prata semestral", () => {
    expect(allowsFinanceiro("prata")).toBe(true);
  });

  it("libera o financeiro no plano Ouro anual", () => {
    expect(allowsFinanceiro("ouro")).toBe(true);
  });

  it("usa somente os nomes Mensal, Prata semestral e Ouro anual", () => {
    expect(Object.values(PLAN_LABEL)).toEqual(["Mensal", "Prata semestral", "Ouro anual"]);
    expect(planLabel("bronze")).toBe("Mensal");
  });
});
