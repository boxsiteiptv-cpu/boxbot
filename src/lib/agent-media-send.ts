// Regras puras do envio automático de mídias cadastradas (sem acesso a banco ou rede).

export type SendableMedia = {
  id: string; nome: string; quando_enviar: string; storage_path: string;
  file_name: string; media_type: string; mime_type: string;
};

export const MEDIA_PER_REPLY_LIMIT = 3;
export const MEDIA_OFFER_LIMIT = 30;

const TYPE_LABEL: Record<string, string> = { image: "imagem", video: "vídeo", document: "documento" };

/** Bloco anexado às instruções do agente; não altera o prompt da empresa. */
export function buildMediaPrompt(items: SendableMedia[]): string {
  if (!items.length) return "";
  const lista = items
    .map((m, i) => `M${i + 1} — ${m.nome} (${TYPE_LABEL[m.media_type] ?? "arquivo"}, ${m.file_name}) — Quando enviar: ${m.quando_enviar}`)
    .join("\n");
  return `MÍDIAS CADASTRADAS DA EMPRESA (envio automático):
Você pode enviar ao cliente os arquivos listados abaixo. Antes de responder, compare a última mensagem do cliente com o "Quando enviar" de cada mídia.
- Se o cliente descreve essa mesma situação, ainda que com outras palavras, o envio é OBRIGATÓRIO nesta mesma resposta: escreva em uma nova linha exatamente o marcador [MIDIA: código], por exemplo [MIDIA: M1]. Faça isso antes de pedir dados ao cliente ou de encaminhar o atendimento, e siga o restante das suas instruções normalmente.
- Se a mensagem trata de outro assunto (por exemplo preço, pagamento, saudação ou outra dúvida), NÃO use o marcador. Na dúvida, não envie.
O sistema anexa o arquivo real logo depois do seu texto. O marcador é interno e NÃO aparece pro cliente.
Sem o marcador nenhum arquivo é enviado: nunca diga que enviou algo sem usar o marcador, não invente códigos e não repita a mesma mídia sem o cliente pedir.
${lista}`;
}

function norm(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

/** Remove os marcadores da resposta e devolve as mídias escolhidas, sem repetição. */
export function extractMediaTags(raw: string, items: SendableMedia[]): { text: string; chosen: SendableMedia[] } {
  const chosen: SendableMedia[] = [];
  const text = (raw || "").replace(/\[\s*m[ií]dia(?:\s+enviada)?\s*:\s*([^\]]+)\]/gi, (_all, ref: string) => {
    const value = norm(ref);
    const code = value.match(/^m?\s*(\d+)$/);
    const item = code
      ? items[Number(code[1]) - 1]
      : items.find((m) => norm(m.nome) === value || norm(m.file_name) === value);
    if (item && !chosen.some((c) => c.id === item.id) && chosen.length < MEDIA_PER_REPLY_LIMIT) chosen.push(item);
    return "";
  }).replace(/\n{3,}/g, "\n\n").trim();
  return { text, chosen };
}

export function mediaKindFromMime(mime: string): "image" | "video" | "document" {
  return mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : "document";
}

/** Identifica, no retorno do WhatsApp, uma mídia enviada pela própria plataforma. */
export function mediaEchoText(kind: string): string {
  return `[midia-app:${kind}]`;
}

export function mediaSentText(nome: string): string {
  return `[Mídia enviada: ${nome}]`;
}
