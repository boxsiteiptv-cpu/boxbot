import { DOCUMENT_BUCKET, FILE_MAX_BYTES, type DocumentAttachment } from "./whatsapp-document";
import { attachmentInput, type ChatMediaPart } from "./attachment-input";

export async function loadAttachmentInputs(
  admin: any, companyId: string,
  rows: Array<{ id: string; anexo: DocumentAttachment }>,
): Promise<ChatMediaPart[]> {
  if (rows.length > 5) throw new Error("Recebi os arquivos, mas consigo conferir até 5 por atendimento. Envie em grupos menores; nenhum original foi cortado.");
  let total = 0;
  const parts: ChatMediaPart[] = [];
  for (const row of rows) {
    const attachment = row.anexo;
    if (attachment.error) throw new Error(attachment.error);
    // Only the authenticated webhook's message-linked paths, never a client-supplied URL.
    if (!attachment.path || ![`${companyId}/${row.id}`, `${companyId}/${row.id}.pdf`].includes(attachment.path)) {
      throw new Error("Não consegui obter o arquivo para leitura. Envie novamente.");
    }
    const { data, error } = await admin.storage.from(DOCUMENT_BUCKET).download(attachment.path);
    if (error || !data) throw new Error("Não consegui obter o arquivo para leitura. Envie novamente.");
    total += data.size;
    if (total > FILE_MAX_BYTES) throw new Error("O limite de leitura é de 20 MB por atendimento. Envie os arquivos separadamente; os originais não foram cortados.");
    parts.push(attachmentInput(attachment, new Uint8Array(await data.arrayBuffer())));
  }
  return parts;
}