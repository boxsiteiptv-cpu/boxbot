import { test } from "node:test";
import assert from "node:assert/strict";
import { attachmentInput } from "./attachment-input";
import { loadAttachmentInputs } from "./attachment-input.server";
import { AttachmentAiError, lovableAiChat } from "./lovable-ai.server";
import type { DocumentAttachment } from "./whatsapp-document";

const pdf: DocumentAttachment = { name: "comprovante.pdf", mime: "application/pdf", size: 20, path: "company/message", error: null };

test("PDF is sent as a typed file with all bytes, never merely a filename", () => {
  const original = "%PDF-1.4\nsynthetic receipt\n%%EOF";
  const part = attachmentInput(pdf, new TextEncoder().encode(original));
  assert.equal(part.type, "file");
  if (part.type !== "file") throw new Error("Expected PDF");
  assert.equal(atob(part.file.file_data.split(",")[1] ?? ""), original);
  assert.equal(part.file.filename, "comprovante.pdf");
});

test("image, audio and video use distinct typed parts", () => {
  const bytes = new Uint8Array([0, 128, 255]);
  assert.equal(attachmentInput({ ...pdf, mime: "image/png" }, bytes).type, "image_url");
  const audio = attachmentInput({ ...pdf, mime: "audio/ogg" }, bytes);
  assert.equal(audio.type, "input_audio");
  if (audio.type !== "input_audio") throw new Error("Expected audio");
  assert.equal(audio.input_audio.format, "ogg");
  assert.equal(attachmentInput({ ...pdf, mime: "video/mp4" }, bytes).type, "video_url");
});

test("unsupported, invalid, oversized or empty content is rejected without truncation", () => {
  assert.throws(() => attachmentInput({ ...pdf, mime: "application/zip" }, new Uint8Array([1])));
  assert.throws(() => attachmentInput(pdf, new TextEncoder().encode("not PDF")));
  assert.throws(() => attachmentInput(pdf, new Uint8Array()));
  assert.throws(() => attachmentInput(pdf, new Uint8Array(20971521)));
  assert.throws(() => attachmentInput({ ...pdf, mime: "text/plain" }, new TextEncoder().encode("x".repeat(100001))));
});

test("loads only the company and message linked private path", async () => {
  const paths: string[] = [];
  const admin = { storage: { from: () => ({ download: async (path: string) => {
    paths.push(path);
    return { data: new Blob(["%PDF-1.4\n%%EOF"]), error: null };
  } }) } };
  const result = await loadAttachmentInputs(admin, "company", [{ id: "message", anexo: pdf }]);
  assert.equal(result[0]?.type, "file");
  assert.deepEqual(paths, ["company/message"]);
  await assert.rejects(loadAttachmentInputs(admin, "other-company", [{ id: "message", anexo: pdf }]));
  assert.equal(paths.length, 1);
});

test("existing Gemini request carries PDF bytes and preserves the full custom instructions", async () => {
  const previous = globalThis.fetch;
  const previousKey = process.env["LOVABLE_API_KEY"];
  process.env["LOVABLE_API_KEY"] = "test-only-not-a-real-key";
  let wire: any;
  globalThis.fetch = async (_input, init) => {
    wire = JSON.parse(String(init?.body));
    return Response.json({ choices: [{ message: { content: "Conferido" } }] });
  };
  try {
    const prompt = "Instruções completas " + "x".repeat(50000);
    const reply = await lovableAiChat([
      { role: "system", content: prompt },
      { role: "user", content: "Confira", mediaParts: [attachmentInput(pdf, new TextEncoder().encode("%PDF-1.4\n%%EOF"))] },
    ], { provider: "gemini", model: "existing-configured-model" });
    assert.equal(reply, "Conferido");
    assert.equal(wire.model, "existing-configured-model");
    assert.equal(wire.messages[0].content, prompt);
    assert.equal(wire.messages[1].content[1].type, "file");
    assert.ok(wire.messages[1].content[1].file.file_data.startsWith("data:application/pdf;base64,"));
  } finally {
    globalThis.fetch = previous;
    if (previousKey === undefined) delete process.env["LOVABLE_API_KEY"];
    else process.env["LOVABLE_API_KEY"] = previousKey;
  }
});

test("media denial preserves safe reason and status without retry", async () => {
  const previous = globalThis.fetch;
  const previousKey = process.env["LOVABLE_API_KEY"];
  process.env["LOVABLE_API_KEY"] = "test-only-not-a-real-key";
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return Response.json({ message: "Access denied by provider" }, { status: 403 });
  };
  try {
    await assert.rejects(lovableAiChat([
      { role: "user", content: "Read", mediaParts: [attachmentInput(pdf, new TextEncoder().encode("%PDF-1.4\n%%EOF"))] },
    ], { provider: "gemini", model: "existing-configured-model" }), (error: unknown) => {
      assert.ok(error instanceof AttachmentAiError);
      assert.equal(error.status, 403);
      assert.equal(error.message, "Access denied by provider");
      return true;
    });
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = previous;
    if (previousKey === undefined) delete process.env["LOVABLE_API_KEY"];
    else process.env["LOVABLE_API_KEY"] = previousKey;
  }
});