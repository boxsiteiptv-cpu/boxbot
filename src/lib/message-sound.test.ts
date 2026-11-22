// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { chatSoundStorageKey, shouldPlayMessageSound } from "./message-sound";

describe("aviso sonoro de mensagens", () => {
  it("toca uma mensagem recebida quando o som está habilitado", () => {
    expect(shouldPlayMessageSound({ enabled: true, direction: "entrada", alreadyPlayed: false })).toBe(true);
  });

  it("não toca quando o usuário desabilitou o som", () => {
    expect(shouldPlayMessageSound({ enabled: false, direction: "entrada", alreadyPlayed: false })).toBe(false);
  });

  it("não toca para mensagens enviadas pela empresa ou pela IA", () => {
    expect(shouldPlayMessageSound({ enabled: true, direction: "saida", alreadyPlayed: false })).toBe(false);
  });

  it("não repete o som se o mesmo evento chegar duplicado", () => {
    expect(shouldPlayMessageSound({ enabled: true, direction: "entrada", alreadyPlayed: true })).toBe(false);
  });

  it("separa a preferência de som por empresa", () => {
    expect(chatSoundStorageKey("empresa-a")).not.toBe(chatSoundStorageKey("empresa-b"));
  });
});
