import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMediaPrompt, extractMediaTags, type SendableMedia } from "./agent-media-send";

const item = (id: string, nome: string): SendableMedia => ({
  id, nome, quando_enviar: "Quando o cliente receber uma mensagem pedindo usuario e senha",
  storage_path: `c/${id}/${nome}`, file_name: nome, media_type: "image", mime_type: "image/jpeg",
});
const items = [item("a", "newerro.jfif"), item("b", "tabela.pdf")];

test("a instrução torna o envio obrigatório quando a situação corresponde", () => {
  const p = buildMediaPrompt(items);
  assert.match(p, /OBRIGATÓRIO/);
  assert.match(p, /Quando enviar: Quando o cliente receber uma mensagem pedindo usuario e senha/);
});
test("agente sem mídia disponível não recebe instrução de envio", () => {
  assert.equal(buildMediaPrompt([]), "");
  assert.match(buildMediaPrompt(items), /M1 — newerro\.jfif[\s\S]*M2 — tabela\.pdf/);
});
test("o marcador escolhe a mídia e não aparece no texto do cliente", () => {
  const r = extractMediaTags("Segue a orientação.\n[MIDIA: M1]\n[ESTAGIO: Conversas]", items);
  assert.deepEqual(r.chosen.map((m) => m.id), ["a"]);
  assert.equal(r.text, "Segue a orientação.\n\n[ESTAGIO: Conversas]");
});
test("aceita o nome do arquivo, ignora código inexistente e não repete a mídia", () => {
  const r = extractMediaTags("[Mídia: NewErro.jfif] [MIDIA: M1] [MIDIA: M9] [Mídia enviada: tabela.pdf]", items);
  assert.deepEqual(r.chosen.map((m) => m.id), ["a", "b"]);
  assert.equal(r.text, "");
});
test("resposta sem marcador não envia mídia", () => {
  const r = extractMediaTags("Olá, tudo bem?", items);
  assert.deepEqual(r.chosen, []);
  assert.equal(r.text, "Olá, tudo bem?");
});
