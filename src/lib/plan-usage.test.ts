// @ts-expect-error Bun is the project's test runner; its types are not installed.
import { expect, test } from "bun:test";
import { planUsageLimits } from "./plan-usage";
import { canAddWhatsappInstance } from "./whatsapp-instances";

test("Mensal permite somente 1 número", () => {
  const limits = planUsageLimits({ instancias: 1 });
  expect(canAddWhatsappInstance(1, limits.instancias)).toBe(false);
});
test("Semestral preserva 6 números recebidos do plano", () => {
  const limits = planUsageLimits({ instancias: 6 });
  expect(limits.instancias).toBe(6);
  expect(canAddWhatsappInstance(1, limits.instancias)).toBe(true);
  expect(canAddWhatsappInstance(6, limits.instancias)).toBe(false);
});
test("Anual preserva 12 números e permite adicionar após o primeiro", () => {
  const limits = planUsageLimits({ instancias: 12 });
  expect(limits.instancias).toBe(12);
  expect(canAddWhatsappInstance(1, limits.instancias)).toBe(true);
  expect(canAddWhatsappInstance(12, limits.instancias)).toBe(false);
});