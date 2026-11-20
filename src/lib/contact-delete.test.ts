// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { canDeleteCompanyContact } from "./contact-delete";

describe("exclusão de contato por empresa", () => {
  test("permite membro ativo excluir somente na empresa selecionada", () => {
    expect(canDeleteCompanyContact({ company_id: "empresa-a", ativo: true }, "empresa-a")).toBe(true);
    expect(canDeleteCompanyContact({ company_id: "empresa-a", ativo: true }, "empresa-b")).toBe(false);
  });

  test("bloqueia membro inativo ou sem vínculo com a empresa", () => {
    expect(canDeleteCompanyContact({ company_id: "empresa-a", ativo: false }, "empresa-a")).toBe(false);
    expect(canDeleteCompanyContact(null, "empresa-a")).toBe(false);
  });

  test("mantém o acesso Master durante a impersonação", () => {
    expect(canDeleteCompanyContact(null, "empresa-a", true)).toBe(true);
    expect(canDeleteCompanyContact(null, "empresa-a", false)).toBe(false);
  });
});
