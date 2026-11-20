// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { matchAgentCommand } from "./whatsapp-commands";

describe("comandos do agente no WhatsApp", () => {
  it("reconhece o comando pausar configurado na Boxbot", () => {
    expect(matchAgentCommand("  PAUSAR  ", "pausar", "reativar")).toBe("pause");
  });

  it("reconhece o comando reativar configurado na Boxbot", () => {
    expect(matchAgentCommand("Reativar", "pausar", "reativar")).toBe("resume");
  });

  it("mantém os comandos padrão com barra", () => {
    expect(matchAgentCommand("/pausar", "/pausar", "/despausar")).toBe("pause");
    expect(matchAgentCommand("/despausar", "/pausar", "/despausar")).toBe("resume");
  });

  it("não pausa quando pausar faz parte de uma frase comum", () => {
    expect(matchAgentCommand("pode pausar?", "pausar", "reativar")).toBeNull();
    expect(matchAgentCommand("pausar agora", "pausar", "reativar")).toBeNull();
  });
});
