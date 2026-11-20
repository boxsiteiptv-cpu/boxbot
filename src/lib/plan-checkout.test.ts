// @ts-nocheck -- bun:test types are not installed in this project
import { describe, expect, it } from "bun:test";
import { checkoutConfirmationMode, planCheckoutUrl } from "./plan-checkout";

describe("link de pagamento do plano", () => {
  it("usa o link configurado no Master sem inventar outro endereço", () => {
    expect(planCheckoutUrl("https://pagamento.exemplo.com/mensal")).toBe("https://pagamento.exemplo.com/mensal");
  });

  it("informa a ausência quando o plano atual não tem link", () => {
    expect(planCheckoutUrl("  ")).toBeNull();
    expect(planCheckoutUrl(null)).toBeNull();
  });

  it("mostra o pagamento na confirmação de uma empresa mesmo durante o trial", () => {
    expect(checkoutConfirmationMode(true)).toBe("payment");
  });

  it("mantém o início do trial para quem ainda não tem empresa", () => {
    expect(checkoutConfirmationMode(false)).toBe("trial");
  });
});
