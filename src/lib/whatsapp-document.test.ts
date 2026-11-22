import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { decodeAttachment, extractWhatsappContent, FILE_MAX_BYTES } from "./whatsapp-document";

describe("recebimento de comprovantes PDF", () => {
  test("não descarta PDF sem legenda", () => {
    const result = extractWhatsappContent({ documentMessage: { fileName: "comprovante.pdf", mimetype: "application/pdf", fileLength: "1250" } });
    assert.equal(result.attachment?.name, "comprovante.pdf");
    assert.equal(result.attachment?.size, 1250);
    assert.equal(result.attachment?.error, null);
    assert.ok(result.text.length > 0);
  });
  test("preserva legenda completa de documento encapsulado", () => {
    const caption = "Segue comprovante " + "x".repeat(12000);
    const result = extractWhatsappContent({ ephemeralMessage: { message: { documentWithCaptionMessage: { message: { documentMessage: { fileName: "pago.pdf", mimetype: "application/pdf", caption } } } } } });
    assert.equal(result.text, caption);
    assert.equal(result.attachment?.mime, "application/pdf");
  });
  test("preserva o texto comum sem criar anexo", () => {
    assert.deepEqual(extractWhatsappContent({ conversation: "Olá" }), { text: "Olá", attachment: null });
  });
  test("avisa limite de 20 MB sem cortar o documento", () => {
    const result = extractWhatsappContent({ documentMessage: { fileName: "grande.pdf", mimetype: "application/pdf", fileLength: FILE_MAX_BYTES + 1 } });
    assert.equal(result.attachment?.size, 20971521);
    assert.ok(result.attachment?.error?.includes("20 MB"));
  });
  test("valida bytes reais e preserva integralmente o PDF", () => {
    const pdf = "%PDF-1.4\nComprovante de teste\n%%EOF";
    assert.equal(new TextDecoder().decode(decodeAttachment(btoa(pdf))), pdf);
    assert.throws(() => decodeAttachment("???"));
    assert.throws(() => decodeAttachment(""));
  });
  for (const [type, mime] of [["imageMessage", "image/jpeg"], ["videoMessage", "video/mp4"], ["audioMessage", "audio/ogg"], ["stickerMessage", "image/webp"], ["documentMessage", "application/zip"]]) {
    test(`recebe ${type} integralmente sem exigir legenda`, () => {
      if (!type || !mime) throw new Error("Invalid test case");
      const result = extractWhatsappContent({ [type]: { mimetype: mime, fileLength: 100 } });
      assert.equal(result.attachment?.mime, mime);
      assert.equal(result.attachment?.error, null);
      assert.ok(result.text.length > 0);
      const bytes = new Uint8Array([0, 255, 12, 128]);
      assert.deepEqual(decodeAttachment(btoa(String.fromCharCode(...bytes))), bytes);
    });
  }
});