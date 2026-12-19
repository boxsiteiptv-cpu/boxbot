// @ts-nocheck
import { expect, test } from "bun:test";
import { presenceTargets, readReceiptJids } from "./whatsapp-jid";

const lidKey = { remoteJid: "111@lid", remoteJidAlt: "5511999990000@s.whatsapp.net" };

test("digitando vai para o endereço @lid da conversa e também para o telefone", () => {
  expect(presenceTargets(lidKey, "5511999990000")).toEqual(["111@lid", "5511999990000"]);
  expect(presenceTargets({ remoteJid: "5511999990000@s.whatsapp.net", previousRemoteJid: "111@lid" }, "5511999990000")).toEqual(["111@lid", "5511999990000"]);
});
test("sem @lid, digitando vai só para o telefone", () => {
  expect(presenceTargets({ remoteJid: "5511999990000@s.whatsapp.net" }, "5511999990000")).toEqual(["5511999990000"]);
});
test("leitura confirma os endereços da conversa sem repetir e ignora grupos", () => {
  expect(readReceiptJids(lidKey)).toEqual(["111@lid", "5511999990000@s.whatsapp.net"]);
  expect(readReceiptJids({ remoteJid: "a@g.us" })).toEqual([]);
});
