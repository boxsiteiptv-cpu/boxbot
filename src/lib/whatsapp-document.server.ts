import { decodeAttachment, DOCUMENT_BUCKET, type DocumentAttachment } from "./whatsapp-document";

export async function saveWhatsappAttachment(admin: any, companyId: string, messageId: string, instanceName: string, source: any, attachment: DocumentAttachment): Promise<DocumentAttachment> {
  if (attachment.error) return attachment;
  try {
    const { evoGetMediaBase64 } = await import("./evolution.server");
    const messageBase64 = source?.base64 || source?.message?.base64;
    const base64 = typeof messageBase64 === "string" && messageBase64
      ? messageBase64 : await evoGetMediaBase64(instanceName, source);
    const bytes = decodeAttachment(base64);
    const path = `${companyId}/${messageId}`;
    // Force binary download: untrusted files (including HTML/SVG) are never executed or embedded.
    const { error } = await admin.storage.from(DOCUMENT_BUCKET).upload(path, bytes, { contentType: "application/octet-stream", upsert: true });
    if (error) throw new Error("Não foi possível guardar o arquivo. Tente baixar novamente.");
    return { ...attachment, path, size: bytes.length, error: null };
  } catch (error) {
    // Do not expose provider responses, download URLs, encryption keys or document contents.
    const reason = error instanceof Error && /^(O arquivo|Não foi possível guardar)/.test(error.message)
      ? error.message : "Não foi possível obter o arquivo na Evolution. Tente baixar novamente ou solicite o reenvio.";
    console.warn("[whatsapp.attachment] download unavailable");
    return { ...attachment, path: null, error: reason };
  }
}

export async function removeWhatsappAttachments(admin: any, companyId: string, numero?: string, before?: string): Promise<void> {
  // Paths are deterministic; rows must still exist while collecting the files to remove.
  let lastId: string | null = null;
  for (;;) {
    let query = admin.from("mensagens").select("id,anexo").eq("company_id", companyId).not("anexo", "is", null).order("id").limit(100);
    if (numero) query = query.eq("numero", numero);
    if (before) query = query.lte("created_at", before);
    if (lastId) query = query.gt("id", lastId);
    const { data, error } = await query;
    if (error) throw new Error("Não foi possível consultar os documentos para exclusão.");
    if (!data?.length) break;
    const paths = data.flatMap((row: any) => [`${companyId}/${row.id}`, `${companyId}/${row.id}.pdf`]);
    for (let i = 0; i < paths.length; i += 100) {
      const { error: removalError } = await admin.storage.from(DOCUMENT_BUCKET).remove(paths.slice(i, i + 100));
      if (removalError) throw new Error("Não foi possível excluir os documentos. Tente novamente.");
    }
    lastId = data[data.length - 1].id;
  }
}