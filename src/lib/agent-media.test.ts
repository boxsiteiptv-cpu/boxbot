import { test } from "node:test";
import assert from "node:assert/strict";
import { agentMediaPath, validateAgentMediaFile, mediaDetailsSchema } from "./agent-media";
import { assertAgentMediaAccess } from "./agent-media.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

test("arquivos até 16 MB são aceitos e arquivos maiores são recusados sem corte", () => {
  assert.equal(validateAgentMediaFile(16 * 1024 * 1024, "application/pdf"), "document");
  assert.throws(() => validateAgentMediaFile(16 * 1024 * 1024 + 1, "application/pdf"), /16 MB/);
});
test("imagem, vídeo e documento recebem o tipo correspondente", () => {
  assert.equal(validateAgentMediaFile(100, "image/png"), "image");
  assert.equal(validateAgentMediaFile(100, "video/mp4"), "video");
  assert.equal(validateAgentMediaFile(100, "application/pdf"), "document");
});
test("arquivos executáveis e vazios são recusados", () => {
  assert.throws(() => validateAgentMediaFile(100, "text/html"), /Formato/);
  assert.throws(() => validateAgentMediaFile(0, "image/png"), /vazio/);
});
test("o caminho é separado por empresa e nomes não podem escapar da pasta", () => {
  assert.equal(agentMediaPath("empresa-a", "midia-1", "../../foto.png"), "empresa-a/midia-1/__.._foto.png");
  assert.equal(agentMediaPath("empresa-b", "midia-1", "foto.png"), "empresa-b/midia-1/foto.png");
});
test("Quando enviar mantém texto completo até o limite e recusa excesso", () => {
  const input = { companyId: "ff39dbe8-acc9-427b-aa33-e9e09e22b46b", id: "389fedbc-17d7-4d0e-8374-cb9691efd731", nome: "Imagem de acesso", quandoEnviar: "x".repeat(10000), ativo: true };
  assert.equal(mediaDetailsSchema.parse(input).quandoEnviar, input.quandoEnviar);
  assert.throws(() => mediaDetailsSchema.parse({ ...input, quandoEnviar: "x".repeat(10001) }));
});
test("somente administrador da empresa ou Master pode editar a biblioteca", async () => {
  const requests: string[] = [];
  const db = { rpc: async (name: string) => { requests.push(name); return { data: false, error: null }; } } as unknown as SupabaseClient<Database>;
  await assert.rejects(assertAgentMediaAccess(db, "empresa-a", true), /permissão/);
  assert.deepEqual(requests, ["is_super_admin", "has_company_role"]);
});