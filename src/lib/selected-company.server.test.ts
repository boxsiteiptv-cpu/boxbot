// @ts-expect-error Bun is the project's test runner; its types are not installed.
import { describe, expect, it } from "bun:test";
import { resolveSelectedCompanyId } from "./selected-company.server";

function fakeDb(master: boolean, memberCompany: string | null, fail = false) {
  const filters: Record<string, unknown> = {};
  const query = {
    select() { return query; },
    eq(k: string, v: unknown) { filters[k] = v; return query; },
    order() { return query; }, limit() { return query; },
    async maybeSingle() { return { data: memberCompany ? { company_id: memberCompany } : null, error: null }; },
  };
  return { filters, db: { async rpc() { return { data: master, error: fail ? {} : null }; }, from() { return query; } } };
}

describe("empresa exibida pelo Master", () => {
  it("Master consulta a empresa selecionada e não seu vínculo antigo", async () => {
    const { db } = fakeDb(true, "empresa-antiga");
    expect(await resolveSelectedCompanyId(db, "master", "empresa-cliente")).toBe("empresa-cliente");
  });
  it("membro consulta somente sua empresa ativa selecionada", async () => {
    const { db, filters } = fakeDb(false, "empresa-cliente");
    expect(await resolveSelectedCompanyId(db, "usuario", "empresa-cliente")).toBe("empresa-cliente");
    expect(filters).toEqual({ user_id: "usuario", ativo: true, company_id: "empresa-cliente" });
  });
  it("recusa outra empresa sem autorização", async () => {
    const { db } = fakeDb(false, "empresa-antiga");
    await expect(resolveSelectedCompanyId(db, "usuario", "empresa-cliente")).rejects.toThrow("acesso");
  });
  it("recusa usuário sem vínculo ativo", async () => {
    await expect(resolveSelectedCompanyId(fakeDb(false, null).db, "usuario", "empresa-cliente")).rejects.toThrow("acesso");
  });
  it("não trata falha de permissão como autorização", async () => {
    await expect(resolveSelectedCompanyId(fakeDb(true, null, true).db, "master", "empresa-cliente")).rejects.toThrow("verificar");
  });
});