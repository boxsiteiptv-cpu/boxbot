// @ts-nocheck
import { describe, expect, it } from "bun:test";
import { isPlausibleOpenAiKey, pickOpenAiKey } from "./platform-ai-key";

describe("chave do GPT da plataforma", () => {
  it("usa a chave própria da empresa quando ela preferir", () => {
    expect(pickOpenAiKey(" sk-empresa ", "sk-master")).toEqual({ key: "sk-empresa", source: "empresa" });
  });
  it("usa a chave do Master quando a empresa não tem chave própria", () => {
    expect(pickOpenAiKey("", "sk-master")).toEqual({ key: "sk-master", source: "plataforma" });
    expect(pickOpenAiKey(null, "sk-master")).toEqual({ key: "sk-master", source: "plataforma" });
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
