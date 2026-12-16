// @ts-nocheck
import { test, expect } from "bun:test";
import { parseRouterChoice, applySpecialist, buildRouterPrompt, splitDistributor, findDirectSpecialist } from "./agent-router";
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

test("distribuidor coordena sem ocupar o lugar do especialista", () => {
  const distributor = { id: "d", nome: "Distribuidor", quando_usar: "recebe tudo", prompt: "PROMPT DISTRIBUIDOR COMPLETO" };
  const result = splitDistributor([distributor, ...specs]);
  expect(result.distributor?.id).toBe("d");
  expect(result.specialists.map((s) => s.id)).toEqual(["a", "b"]);
  const prompt = buildRouterPrompt(result.specialists, null, distributor);
  expect(prompt).toContain("PROMPT DISTRIBUIDOR COMPLETO");
  expect(prompt).toContain("1. Vendas");
  expect(prompt).not.toContain("1. Distribuidor");
});

test("regra direta reconhece usuário e senha com ou sem acento", () => {
  const agente03 = { id: "a03", nome: "AGENTE 03 --- ACESSO", quando_usar: "Acesso e cadastro", prompt: "PROMPT 03" };
  const agente10 = { id: "a10", nome: "AGENTE 10 --- Envia midia", quando_usar: "DIRETO: usuário, usuario, senha; enviar mídia", prompt: "PROMPT 10" };
  expect(findDirectSpecialist([agente03, agente10], "Recebi uma mensagem pedindo usuario e senha")?.id).toBe("a10");
  expect(findDirectSpecialist([agente03, agente10], "Preciso do meu usuário")?.id).toBe("a10");
  expect(findDirectSpecialist([agente03, agente10], "Quero renovar")).toBeNull();
});
