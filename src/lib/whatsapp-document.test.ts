/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { decodePdf, extractWhatsappContent, PDF_MAX_BYTES } from "./whatsapp-document";

describe("recebimento de comprovantes PDF", () => {
  test("não descarta PDF sem legenda", () => {
    const result = extractWhatsappContent({ documentMessage: { fileName: "comprovante.pdf", mimetype: "application/pdf", fileLength: "1250" } });
    expect(result.attachment?.name).toBe("comprovante.pdf");
    expect(result.attachment?.size).toBe(1250);
    expect(result.attachment?.error).toBeNull();
    expect(result.text.length).toBeGreaterThan(0);
  });
  test("preserva legenda completa de documento encapsulado", () => {
    const caption = "Segue comprovante " + "x".repeat(12000);
    const result = extractWhatsappContent({ ephemeralMessage: { message: { documentWithCaptionMessage: { message: { documentMessage: { fileName: "pago.pdf", mimetype: "application/pdf", caption } } } } } });
    expect(result.text).toBe(caption);
    expect(result.attachment?.mime).toBe("application/pdf");
  });
  test("preserva o texto comum sem criar anexo", () => {
    expect(extractWhatsappContent({ conversation: "Olá" })).toEqual({ text: "Olá", attachment: null });
  });
  test("avisa limite de 20 MB sem cortar o documento", () => {
    const result = extractWhatsappContent({ documentMessage: { fileName: "grande.pdf", mimetype: "application/pdf", fileLength: PDF_MAX_BYTES + 1 } });
    expect(result.attachment?.size).toBe(20971521);
    expect(result.attachment?.error).toContain("20 MB");
  });
  test("valida bytes reais e preserva integralmente o PDF", () => {
    const pdf = "%PDF-1.4\nComprovante de teste\n%%EOF";
    expect(new TextDecoder().decode(decodePdf(btoa(pdf)))).toBe(pdf);
    expect(() => decodePdf(btoa("não é PDF"))).toThrow();
    expect(() => decodePdf("???")).toThrow();
  });
});