import { decodePdf, DOCUMENT_BUCKET, type DocumentAttachment } from "./whatsapp-document";

export async function saveWhatsappPdf(admin: any, companyId: string, messageId: string, instanceName: string, source: any, attachment: DocumentAttachment): Promise<DocumentAttachment> {
  if (attachment.error) return attachment;
  try {
    const { evoGetMediaBase64 } = await import("./evolution.server");
    const messageBase64 = source?.base64 || source?.message?.base64;
    const base64 = typeof messageBase64 === "string" && messageBase64
      ? messageBase64 : await evoGetMediaBase64(instanceName, source);
    const bytes = decodePdf(base64);
    const path = `${companyId}/${messageId}.pdf`;
    const { error } = await admin.storage.from(DOCUMENT_BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: true });
    if (error) throw new Error("Não foi possível guardar o PDF. Tente baixar novamente.");
    return { ...attachment, path, size: bytes.length, error: null };
  } catch (error) {
    // Do not expose provider responses, download URLs, encryption keys or document contents.
    const reason = error instanceof Error && /^(O PDF|O arquivo|Não foi possível guardar)/.test(error.message)
      ? error.message : "Não foi possível obter o PDF na Evolution. Tente baixar novamente ou solicite o reenvio.";
    console.warn("[whatsapp.pdf] download unavailable");
    return { ...attachment, path: null, error: reason };
  }
}

export async function removeWhatsappPdfs(admin: any, companyId: string, numero?: string): Promise<void> {
  // Paths are deterministic; rows must still exist while collecting the files to remove.
  let query = admin.from("mensagens").select("id,anexo").eq("company_id", companyId).not("anexo", "is", null);
  if (numero) query = query.eq("numero", numero);
  const { data, error } = await query;
  if (error) throw new Error("Não foi possível consultar os documentos para exclusão.");
  const paths = (data ?? []).map((row: any) => `${companyId}/${row.id}.pdf`);
  for (let i = 0; i < paths.length; i += 100) {
    const { error: removalError } = await admin.storage.from(DOCUMENT_BUCKET).remove(paths.slice(i, i + 100));
    if (removalError) throw new Error("Não foi possível excluir os documentos. Tente novamente.");
  }
}