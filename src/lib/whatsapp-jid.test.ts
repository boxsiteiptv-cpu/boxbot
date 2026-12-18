// @ts-nocheck
import { expect, test } from "bun:test";
import { presenceTarget, readReceiptJids } from "./whatsapp-jid";

const lidKey = { remoteJid: "111@lid", remoteJidAlt: "5511999990000@s.whatsapp.net" };

test("digitando vai para o endereço @lid da conversa quando ele existe", () => {
  expect(presenceTarget(lidKey, "5511999990000")).toBe("111@lid");
  expect(presenceTarget({ remoteJid: "5511999990000@s.whatsapp.net", senderLid: "111@lid" }, "5511999990000")).toBe("111@lid");
});
test("sem @lid, digitando vai para o telefone", () => {
  expect(presenceTarget({ remoteJid: "5511999990000@s.whatsapp.net" }, "5511999990000")).toBe("5511999990000");
});
test("leitura confirma os endereços da conversa sem repetir e ignora grupos", () => {
  expect(readReceiptJids(lidKey)).toEqual(["111@lid", "5511999990000@s.whatsapp.net"]);
  expect(readReceiptJids({ remoteJid: "a@g.us" })).toEqual([]);
});
