// @ts-nocheck
import { expect, test } from "bun:test";
import { typingDelayMs } from "./response-speed";

test("mensagem curta tem apenas uma pausa breve de digitação", () => {
  expect(typingDelayMs("Olá, tudo bem?")).toBe(362);
});

test("mensagem de 285 caracteres espera no máximo 1,2 segundo", () => {
  expect(typingDelayMs("x".repeat(285))).toBe(1200);
});

test("mensagem muito longa nunca ultrapassa 1,2 segundo", () => {
  expect(typingDelayMs("x".repeat(5000))).toBe(1200);
});
