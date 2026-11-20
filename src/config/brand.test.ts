// @ts-nocheck -- bun:test types are not installed in this project
import { test, expect } from "bun:test";
import { supportWhatsapp, supportWhatsappUrl, supportWhatsappDisplay } from "./brand";

// O contato de suporte é o WhatsApp do dono da cópia. Trocar aqui exige atualizar este teste.
test("suporte aponta para o WhatsApp 11 98036-6145", () => {
  expect(supportWhatsapp).toBe("5511980366145");
  expect(supportWhatsappUrl).toBe("https://wa.me/5511980366145");
  expect(supportWhatsappDisplay).toBe("(11) 98036-6145");
});

test("número antigo de suporte não aparece mais na configuração", () => {
  expect(supportWhatsapp).not.toContain("982913030");
  expect(supportWhatsappDisplay).not.toContain("98291-3030");
});
