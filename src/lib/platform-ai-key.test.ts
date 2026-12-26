// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { isPlausibleOpenAiKey, pickOpenAiKey } from "./platform-ai-key";

describe("chave do GPT da plataforma", () => {
  it("usa a chave própria da empresa quando ela preferir", () => {
    expect(pickOpenAiKey(" sk-empresa ", "sk-master")).toEqual({ key: "sk-empresa", source: "empresa" });
  });
  it("campo vazio não autoriza a chave do Master", () => {
    expect(pickOpenAiKey("", "sk-master")).toEqual({ key: "", source: "nenhuma" });
    expect(pickOpenAiKey(null, "sk-master", false)).toEqual({ key: "", source: "nenhuma" });
  });
  it("usa a chave do servidor somente com autorização salva", () => {
    expect(pickOpenAiKey("", "sk-master", true)).toEqual({ key: "sk-master", source: "plataforma" });
  });
  it("preserva a chave própria mesmo com autorização", () => {
    expect(pickOpenAiKey("sk-empresa", "sk-master", true)).toEqual({ key: "sk-empresa", source: "empresa" });
  });
  it("não inventa chave quando nenhuma existe", () => {
    expect(pickOpenAiKey("  ", null)).toEqual({ key: "", source: "nenhuma" });
  });
  it("recusa texto que não parece chave OpenAI", () => {
    expect(isPlausibleOpenAiKey("sk-proj-abcdefghijklmnopqrstuvwxyz123456")).toBe(true);
    expect(isPlausibleOpenAiKey("Bearer abc")).toBe(false);
    expect(isPlausibleOpenAiKey("")).toBe(false);
  });
});
