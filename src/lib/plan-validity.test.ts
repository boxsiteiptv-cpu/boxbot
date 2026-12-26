// @ts-expect-error Bun is the project's test runner; its types are not installed.
import { describe, expect, it } from "bun:test";
import { planValidUntil } from "./plan-validity";

describe("validade ao ativar um plano pelo Master", () => {
  const from = new Date(2026, 11, 26);
  it("Mensal vale 1 mês", () => expect(planValidUntil("month", from)).toBe("2027-01-26"));
  it("Semestral vale 6 meses", () => expect(planValidUntil("semester", from)).toBe("2027-06-26"));
  it("Anual vale 1 ano", () => expect(planValidUntil("year", from)).toBe("2027-12-26"));
  it("não pula o mês quando o dia não existe", () => expect(planValidUntil("month", new Date(2027, 0, 31))).toBe("2027-02-28"));
  it("período desconhecido fica sem data", () => expect(planValidUntil("outro", from)).toBe(""));
});
