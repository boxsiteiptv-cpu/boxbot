// O WhatsApp pode endereçar a conversa por um identificador interno (@lid) em vez do telefone.
// "Digitando…" e confirmação de leitura só aparecem quando vão para o endereço real da conversa.

type MessageKey = { remoteJid?: unknown; remoteJidAlt?: unknown; senderLid?: unknown; participant?: unknown };

function jids(key: MessageKey): string[] {
  return [key.remoteJid, key.remoteJidAlt, key.senderLid]
    .filter((v): v is string => typeof v === "string" && v.includes("@"))
    .filter((v, i, all) => all.indexOf(v) === i);
}

/** Destino do aviso de digitação: o endereço @lid quando existir, senão o telefone. */
export function presenceTarget(key: MessageKey, number: string): string {
  return jids(key).find((j) => j.endsWith("@lid")) ?? number;
}

/** Endereços da conversa a confirmar como lidos, com o @lid primeiro. */
export function readReceiptJids(key: MessageKey): string[] {
  const all = jids(key).filter((j) => !j.endsWith("@g.us"));
  return [...all.filter((j) => j.endsWith("@lid")), ...all.filter((j) => !j.endsWith("@lid"))];
}
