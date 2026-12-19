// @ts-nocheck -- bun:test types are not installed in this project
import { describe, expect, it } from "bun:test";
import { allowsFinanceiro, allowsProvider, featuresFor, PLAN_LABEL, planLabel } from "./plan-features";

describe("disponibilidade do módulo financeiro", () => {
  it("libera o financeiro no plano Mensal/Bronze", () => {
    expect(allowsFinanceiro("bronze")).toBe(true);
  });

  it("libera o financeiro no plano Prata semestral", () => {
    expect(allowsFinanceiro("prata")).toBe(true);
  });

  it("libera o financeiro no plano Ouro anual", () => {
    expect(allowsFinanceiro("ouro")).toBe(true);
  });

  it("libera o financeiro sem assinatura ou com um identificador legado", () => {
    for (const slug of [null, undefined, "", "mensal", "semestral", "anual", "outro"]) {
      expect(allowsFinanceiro(slug)).toBe(true);
    }
  });

  it("usa somente os nomes Mensal, Prata semestral e Ouro anual", () => {
    expect(Object.values(PLAN_LABEL)).toEqual(["Mensal", "Prata semestral", "Ouro anual"]);
    expect(planLabel("bronze")).toBe("Mensal");
  });
});

describe("provedores de IA sem restrição por plano", () => {
  for (const slug of ["bronze", "prata", "ouro", null]) {
    it(`libera GPT no plano ${slug ?? "não definido"}`, () => {
      expect(allowsProvider(slug, "openai")).toBe(true);
      expect(featuresFor(slug).providersIA).toContain("openai");
    });

    it(`libera Claude no plano ${slug ?? "não definido"}`, () => {
      expect(allowsProvider(slug, "anthropic")).toBe(true);
      expect(featuresFor(slug).providersIA).toContain("anthropic");
    });
  }

  it("preserva Gemini e rejeita provedores desconhecidos", () => {
    expect(allowsProvider("bronze", "gemini")).toBe(true);
    expect(allowsProvider("bronze", "desconhecido")).toBe(false);
  });
});

describe("integrações sem restrição por plano", () => {
  for (const slug of ["bronze", "prata", "ouro", null, "outro"]) {
    it(`libera Google Agenda, API pública, webhooks e automações no plano ${slug ?? "não definido"}`, () => {
      const f = featuresFor(slug);
      expect(f.googleCalendar).toBe(true);
      expect(f.apiWebhooks).toBe(true);
      expect(f.automacoes).toBe(true);
      expect(f.relatoriosAvancados).toBe(true);
    });
  }
});
