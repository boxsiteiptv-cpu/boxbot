// @ts-expect-error Bun provides the test runtime; this app does not install Bun type declarations.
import { describe, expect, test } from "bun:test";
import { deleteConversationHistory } from "./conversation-delete.server";
import { canDeleteCompanyContact } from "./contact-delete";

type Row = { id: string; company_id: string; created_at: string; anexo: object | null };
function fixture(rows: Row[], storageFailure = false) {
  const state = { rows: [...rows], paths: [] as string[], tables: [] as string[] };
  const admin = {
    storage: { from: () => ({ remove: async (paths: string[]) => {
      state.paths.push(...paths);
      return { error: storageFailure ? new Error("storage") : null };
    } }) },
    from: (table: string) => {
      state.tables.push(table);
      let deleting = false;
      let limit = Infinity;
      const filters: Array<(r: Row) => boolean> = [];
      const builder = {
        select: () => builder,
        delete: () => { deleting = true; return builder; },
        eq: (key: keyof Row, value: string) => { filters.push((r) => r[key] === value); return builder; },
        lte: (_key: string, value: string) => { filters.push((r) => r.created_at <= value); return builder; },
        gt: (_key: string, value: string) => { filters.push((r) => r.id > value); return builder; },
        not: () => { filters.push((r) => r.anexo !== null); return builder; },
        order: () => builder,
        limit: (n: number) => { limit = Math.min(n, 7); return builder; },
        then: (resolve: (v: { data: Row[]; count: number; error: null }) => unknown) => {
          const data = state.rows.filter((r) => filters.every((f) => f(r))).sort((a, b) => a.id.localeCompare(b.id)).slice(0, limit);
          if (deleting) state.rows = state.rows.filter((r) => !data.includes(r));
          return Promise.resolve(resolve({ data, count: data.length, error: null }));
        },
      };
      return builder;
    },
  };
  return { admin, state };
}
const before = "2026-12-18T23:00:00.000Z";
const row = (id: string, company_id = "a", created_at = before, anexo: object | null = {}) => ({ id, company_id, created_at, anexo });

describe("excluir todas as conversas", () => {
  test("remove todo o histórico selecionado, preserva outras empresas e novas mensagens", async () => {
    const { admin, state } = fixture([row("1"), row("2", "b"), row("3", "a", "2026-12-18T23:01:00.000Z"), row("4", "a", before, null)]);
    const result = await deleteConversationHistory(admin, "a", before);
    expect(result.deleted).toBe(2);
    expect(state.rows.map((r) => r.id)).toEqual(["2", "3"]);
    expect(state.paths).toEqual(["a/1", "a/1.pdf"]);
    expect(new Set(state.tables)).toEqual(new Set(["mensagens"]));
  });
  test("limpa todos os anexos mesmo quando cada consulta retorna menos que o limite", async () => {
    const { admin, state } = fixture(Array.from({ length: 1100 }, (_, i) => row(String(i).padStart(5, "0"))));
    await deleteConversationHistory(admin, "a", before);
    expect(state.paths.length).toBe(2200);
    expect(state.rows).toEqual([]);
  });
  test("falha de arquivos impede apagar as mensagens e informa o erro", async () => {
    const { admin, state } = fixture([row("1")], true);
    await expect(deleteConversationHistory(admin, "a", before)).rejects.toThrow("Não foi possível excluir os documentos");
    expect(state.rows.length).toBe(1);
  });
  test("exige vínculo ativo na empresa solicitada ou acesso Master", () => {
    expect(canDeleteCompanyContact({ company_id: "a", ativo: true }, "a")).toBe(true);
    expect(canDeleteCompanyContact({ company_id: "a", ativo: true }, "b")).toBe(false);
    expect(canDeleteCompanyContact({ company_id: "a", ativo: false }, "a")).toBe(false);
    expect(canDeleteCompanyContact(null, "a")).toBe(false);
    expect(canDeleteCompanyContact(null, "a", true)).toBe(true);
  });
});