// O WhatsApp pode endereçar a conversa por um identificador interno (@lid) em vez do telefone.
// "Digitando…" e confirmação de leitura só aparecem quando vão para o endereço real da conversa.

type MessageKey = Record<string, unknown>;

// O servidor muda o nome do campo que traz o @lid conforme a versão; por isso todos os campos são lidos.
function jids(key: MessageKey): string[] {
  return Object.values(key)
    .filter((v): v is string => typeof v === "string" && v.includes("@"))
    .filter((v, i, all) => all.indexOf(v) === i);
}

/** Destinos do aviso de digitação: o endereço @lid quando existir e sempre o telefone. */
export function presenceTargets(key: MessageKey, number: string): string[] {
  const lid = jids(key).find((j) => j.endsWith("@lid"));
  return lid && lid !== number ? [lid, number] : [number];
}

/** Endereços da conversa a confirmar como lidos, com o @lid primeiro. */
export function readReceiptJids(key: MessageKey): string[] {
  const all = jids(key).filter((j) => !j.endsWith("@g.us"));
  return [...all.filter((j) => j.endsWith("@lid")), ...all.filter((j) => !j.endsWith("@lid"))];
}
