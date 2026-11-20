// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { scopeTemplatesToUser } from "./message-template-access";

function fakeQuery() {
  const filters: Array<[string, string]> = [];
  const query = {
    eq(column: string, value: string) {
      filters.push([column, value]);
      return query;
    },
  };
  return { query, filters };
}

describe("respostas rápidas pessoais", () => {
  test("limita a consulta ao usuário autenticado", () => {
    const { query, filters } = fakeQuery();
    scopeTemplatesToUser(query, "usuario-a");
    expect(filters).toEqual([["user_id", "usuario-a"]]);
  });

  test("não reutiliza o usuário de outra consulta", () => {
    const first = fakeQuery();
    const second = fakeQuery();
    scopeTemplatesToUser(first.query, "usuario-a");
    scopeTemplatesToUser(second.query, "usuario-b");
    expect(first.filters).toEqual([["user_id", "usuario-a"]]);
    expect(second.filters).toEqual([["user_id", "usuario-b"]]);
  });
});
