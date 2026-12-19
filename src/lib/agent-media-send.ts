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
  return `MÍDIAS CADASTRADAS DA EMPRESA (envio automático) — REGRA PRIORITÁRIA, vale junto com todas as instruções acima:
Você pode enviar ao cliente os arquivos listados abaixo. O "Quando enviar" de cada mídia descreve o assunto ou a situação em que ela deve ser enviada.
ANTES de escrever qualquer resposta, compare a última mensagem do cliente e o assunto da sua resposta com o "Quando enviar" de cada mídia.
- Se tratam do mesmo assunto (mesma marca, aparelho, produto ou situação), ainda que com outras palavras, o envio é OBRIGATÓRIO nesta mesma resposta: termine a resposta com uma nova linha contendo exatamente o marcador [MIDIA: código], por exemplo [MIDIA: M1]. Envie mesmo que as suas outras instruções não mencionem a mídia e mesmo que ela já tenha sido enviada antes, se o cliente voltou a perguntar. Siga o restante das suas instruções normalmente.
- Escolha somente a mídia do assunto exato: marca, aparelho ou produto diferente do citado pelo cliente NÃO corresponde.
- Se a mensagem trata de outro assunto (por exemplo preço, pagamento, saudação ou outra dúvida), NÃO use o marcador. Na dúvida, não envie.
O sistema anexa o arquivo real logo depois do seu texto. O marcador é interno e NÃO aparece pro cliente.
Sem o marcador nenhum arquivo é enviado: nunca diga que enviou algo sem usar o marcador e não invente códigos.
${lista}`;
}

/** Instruções do seletor de mídia: decide o envio só pela conversa, sem depender do modelo que redige a resposta. */
export function buildMediaSelectorPrompt(items: SendableMedia[]): string {
  const lista = items.map((m, i) => `M${i + 1} — Quando enviar: ${m.quando_enviar}`).join("\n");
  return `Você decide quais mídias cadastradas uma empresa deve enviar ao cliente no WhatsApp.
Cada mídia tem um "Quando enviar", que descreve o assunto ou a situação em que ela deve ser enviada.
Compare a ÚLTIMA mensagem do cliente (use as anteriores só para entender o contexto) com o "Quando enviar" de cada mídia.
- Envie a mídia quando a última mensagem trata do mesmo assunto ou situação, ainda que com outras palavras, inclusive se o cliente voltou a perguntar algo já respondido.
- Marca, aparelho ou produto diferente do citado pelo cliente NÃO corresponde.
- Saudação, preço, pagamento ou outro assunto NÃO corresponde. Na dúvida, não envie.
Responda SOMENTE com os códigos separados por vírgula (exemplo: M2) ou com NENHUMA.
MÍDIAS:
${lista}`;
}

/** Lê a resposta do seletor; devolve null quando ela não é uma decisão válida. */
export function parseMediaSelection(raw: string, items: SendableMedia[]): SendableMedia[] | null {
  const value = norm(raw || "");
  if (!value) return null;
  const codes = [...value.matchAll(/\bm\s*(\d+)\b/g)].map((m) => Number(m[1]));
  if (!codes.length) return /nenhum/.test(value) ? [] : null;
  const chosen: SendableMedia[] = [];
  for (const code of codes) {
    const item = items[code - 1];
    if (item && !chosen.some((c) => c.id === item.id) && chosen.length < MEDIA_PER_REPLY_LIMIT) chosen.push(item);
  }
  return chosen;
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
