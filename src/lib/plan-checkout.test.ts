// @ts-nocheck -- bun:test types are not installed in this project
import { describe, expect, it } from "bun:test";
import { planCheckoutUrl } from "./plan-checkout";

describe("link de pagamento do plano", () => {
  it("usa o link configurado no Master sem inventar outro endereço", () => {
    expect(planCheckoutUrl("https://pagamento.exemplo.com/mensal")).toBe("https://pagamento.exemplo.com/mensal");
  });

  it("informa a ausência quando o plano atual não tem link", () => {
    expect(planCheckoutUrl("  ")).toBeNull();
    expect(planCheckoutUrl(null)).toBeNull();
  });
});
