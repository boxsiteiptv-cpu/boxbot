// @ts-expect-error Bun is the project's test runner; its types are not installed.
import { describe, expect, it } from "bun:test";
import { resolveOpenAiKey } from "./platform-ai-key.server";

function adminFor(enabled: boolean, error: object | null = null) {
  const reads: string[] = [];
  const companies: string[] = [];
  const admin = {
    from(table: string) {
      reads.push(table);
      return {
        select() {
          return {
            eq(column: string, value: string | boolean) {
              if (column === "company_id") companies.push(String(value));
              return { async maybeSingle() {
                return table === "company_platform_gpt_access"
                  ? { data: { enabled }, error }
                  : { data: null, error: null };
              } };
            },
          };
        },
      };
    },
  };
  return { admin, reads, companies };
}

describe("autorização individual da chave do servidor", () => {
  it("não lê a chave do Master quando a empresa não foi autorizada", async () => {
    const fake = adminFor(false);
    expect(await resolveOpenAiKey(fake.admin, "", "empresa-a")).toBe("");
    expect(fake.reads).toEqual(["company_platform_gpt_access"]);
    expect(fake.companies).toEqual(["empresa-a"]);
  });
  it("confere exatamente a empresa solicitada antes de acessar a chave", async () => {
    const fake = adminFor(true);
    await resolveOpenAiKey(fake.admin, null, "empresa-b");
    expect(fake.companies).toEqual(["empresa-b"]);
    expect(fake.reads).toEqual(["company_platform_gpt_access", "platform_ai_key"]);
  });
  it("preserva chave própria sem acessar a chave do Master", async () => {
    const fake = adminFor(true);
    expect(await resolveOpenAiKey(fake.admin, " sk-empresa ", "empresa-a")).toBe("sk-empresa");
    expect(fake.reads).toEqual([]);
  });
  it("falha fechado quando não consegue conferir a autorização", async () => {
    const fake = adminFor(true, { message: "falha" });
    await expect(resolveOpenAiKey(fake.admin, "", "empresa-a")).rejects.toThrow("autorização");
    expect(fake.reads).toEqual(["company_platform_gpt_access"]);
  });
});