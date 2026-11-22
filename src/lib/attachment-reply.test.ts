import { test } from "node:test";
import assert from "node:assert/strict";
import { acknowledgeAttachment } from "./attachment-reply";
import { extractWhatsappContent } from "./whatsapp-document";

function harness() {
  const sent: string[] = [];
  const recorded: string[] = [];
  return { sent, recorded, dependencies: {
    isPaused: async () => false,
    hasRecentHumanReply: async () => false,
    throttleReason: async (): Promise<string | null> => null,
    send: async (text: string) => { sent.push(text); },
    record: async (text: string) => { recorded.push(text); },
  } };
}

for (const type of ["documentMessage", "imageMessage", "videoMessage", "audioMessage", "stickerMessage"]) {
  test(`receives ${type} without caption, acknowledges and records the reply`, async () => {
    const { attachment } = extractWhatsappContent({ [type]: { fileLength: 128 } });
    assert.ok(attachment);
    const { dependencies, sent, recorded } = harness();
    assert.equal(await acknowledgeAttachment({ ...attachment, path: "tenant/message" }, dependencies), "attachment-acknowledged");
    assert.equal(sent.length, 1);
    assert.deepEqual(recorded, sent);
  });
}

test("paused contacts receive no automatic acknowledgement", async () => {
  const h = harness();
  h.dependencies.isPaused = async () => true;
  assert.equal(await acknowledgeAttachment({ name: "p.pdf", mime: "application/pdf", size: 1, path: "tenant/message", error: null }, h.dependencies), "paused-contact");
  assert.equal(h.sent.length, 0);
  assert.equal(h.recorded.length, 0);
});

test("pause during processing prevents sending", async () => {
  const h = harness();
  let checks = 0;
  h.dependencies.isPaused = async () => ++checks === 2;
  assert.equal(await acknowledgeAttachment({ name: "p.pdf", mime: "application/pdf", size: 1, path: "tenant/message", error: null }, h.dependencies), "paused-contact");
  assert.equal(h.sent.length, 0);
});

test("human handling and rate limits prevent automatic replies", async () => {
  for (const reason of ["human-active", "company-rate-limit"]) {
    const h = harness();
    h.dependencies.hasRecentHumanReply = async () => reason === "human-active";
    h.dependencies.throttleReason = async () => reason === "company-rate-limit" ? reason : null;
    assert.equal(await acknowledgeAttachment({ name: "p.pdf", mime: "application/pdf", size: 1, path: "tenant/message", error: null }, h.dependencies), reason);
    assert.equal(h.sent.length, 0);
  }
});

test("unavailable and oversized files return an explicit failure instead of success", async () => {
  for (const error of [null, "O arquivo ultrapassa o limite de 20 MB.", "Não foi possível obter o arquivo."]) {
    const h = harness();
    assert.equal(await acknowledgeAttachment({ name: "p.pdf", mime: "application/pdf", size: 1, path: null, error }, h.dependencies), "attachment-unavailable");
    assert.equal(h.sent.length, 1);
    assert.deepEqual(h.recorded, h.sent);
  }
});

test("failed delivery does not record a reply as sent", async () => {
  const h = harness();
  h.dependencies.send = async () => { throw new Error("delivery failed"); };
  await assert.rejects(acknowledgeAttachment({ name: "p.pdf", mime: "application/pdf", size: 1, path: "tenant/message", error: null }, h.dependencies));
  assert.equal(h.recorded.length, 0);
});