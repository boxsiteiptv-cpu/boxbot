import { removeWhatsappAttachments } from "./whatsapp-document.server";

// Keep newer messages, CRM records, pauses and outbound echo tracking intact.
export async function deleteConversationHistory(admin: any, companyId: string, before: string) {
  await removeWhatsappAttachments(admin, companyId, undefined, before);
  const { error, count } = await admin.from("mensagens")
    .delete({ count: "exact" }).eq("company_id", companyId).lte("created_at", before);
  if (error) throw new Error("Não foi possível excluir as conversas. Tente novamente.");
  return { ok: true, deleted: count ?? 0, before };
}