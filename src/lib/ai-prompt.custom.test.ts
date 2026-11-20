// @ts-nocheck -- bun:test types are not installed in this project
import { describe, it, expect } from "bun:test";
import { buildSystemPrompt } from "./ai-prompt";

const long = "Regra A\n" + "x".repeat(50000) + "\nRegra final Z";

describe("prompt personalizado", () => {
  it("usa o texto integral quando ativo e não mistura com o gerado", () => {
    const out = buildSystemPrompt({ usar_prompt_personalizado: true, prompt_personalizado: long, sobre_empresa: "GERADO-ANTIGO", nome_agente: "Ana" });
    expect(out.startsWith(long)).toBe(true);
    expect(out).not.toContain("GERADO-ANTIGO");
    expect(out).not.toContain("MÉTODO DE ATENDIMENTO");
  });
  it("mantém o funcionamento atual quando desligado", () => {
    const out = buildSystemPrompt({ usar_prompt_personalizado: false, prompt_personalizado: long, sobre_empresa: "GERADO-ANTIGO" });
    expect(out).toContain("GERADO-ANTIGO");
    expect(out).not.toContain("Regra final Z");
  });
});
