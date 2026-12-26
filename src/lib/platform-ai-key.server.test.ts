// @ts-expect-error Bun is the project's test runner; its types are not installed.
import { describe, expect, it } from "bun:test";
import { resolveOpenAiKey, useOpenAiForCompany } from "./platform-ai-key.server";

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
describe("ativar o GPT do servidor na configuração da empresa", () => {
  function configAdmin(hasConfig: boolean, takenUsers: string[] = []) {
    const updates: Record<string, unknown>[] = [];
    const inserts: Record<string, unknown>[] = [];
    const admin = {
      from(table: string) {
        return {
          select() {
            const chain = {
              eq() { return chain; },
              order: async () => ({ data: [{ user_id: "membro" }], error: null }),
              async maybeSingle() {
                if (table === "agent_config") return { data: hasConfig ? { company_id: "empresa-a" } : null, error: null };
                return { data: { created_by: "responsavel" }, error: null };
              },
            };
            return chain;
          },
          update(fields: Record<string, unknown>) { updates.push(fields); return { eq: async () => ({ error: null }) }; },
          async insert(row: Record<string, unknown>) {
            if (takenUsers.includes(String(row["user_id"]))) return { error: { code: "23505" } };
            inserts.push(row); return { error: null };
          },
        };
      },
    };
    return { admin, updates, inserts };
  }

  it("atualiza a configuração existente sem trocar o dono pelo Master", async () => {
    const fake = configAdmin(true);
    await useOpenAiForCompany(fake.admin, "empresa-a");
    expect(fake.inserts).toEqual([]);
    expect(fake.updates).toEqual([{ ai_provider: "openai", ai_model: "gpt-4o-mini", openai_api_key: "" }]);
  });
  it("cria a configuração em nome de alguém da própria empresa", async () => {
    const fake = configAdmin(false);
    await useOpenAiForCompany(fake.admin, "empresa-a");
    expect(fake.inserts[0]?.["user_id"]).toBe("responsavel");
  });
  it("usa outro membro quando o responsável já tem configuração em outra empresa", async () => {
    const fake = configAdmin(false, ["responsavel"]);
    await useOpenAiForCompany(fake.admin, "empresa-a");
    expect(fake.inserts[0]?.["user_id"]).toBe("membro");
  });
});
