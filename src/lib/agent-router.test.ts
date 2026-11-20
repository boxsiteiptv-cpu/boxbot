// @ts-nocheck
import { test, expect } from "bun:test";
import { parseRouterChoice, applySpecialist } from "./agent-router";
const specs = [
  { id: "a", nome: "Vendas", quando_usar: "", prompt: "PROMPT VENDAS" },
  { id: "b", nome: "Suporte", quando_usar: "", prompt: "PROMPT SUPORTE" },
];
test("número escolhe o especialista", () => expect(parseRouterChoice("2", specs)?.id).toBe("b"));
test("nome escolhe o especialista", () => expect(parseRouterChoice("Vendas", specs)?.id).toBe("a"));
test("NENHUM não escolhe", () => expect(parseRouterChoice("NENHUM", specs)).toBeNull());
test("prompt do especialista usado inteiro", () => {
  const c = applySpecialist({ usar_prompt_personalizado: false, prompt_personalizado: "X" }, specs[1]);
  expect(c.prompt_personalizado).toBe("PROMPT SUPORTE");
  expect(c.usar_prompt_personalizado).toBe(true);
});
