import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { DOCUMENT_BUCKET, FILE_MAX_BYTES, type DocumentAttachment } from "./whatsapp-document";
import { pickPreferredInstance } from "./whatsapp-instances";

export const downloadWhatsappAttachment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { messageId: string; companyId: string }) => z.object({ messageId: z.string().uuid(), companyId: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    // Authorize against the selected company through the same RLS as the conversation.
    const { data: message, error } = await context.supabase.from("mensagens")
      .select("id,company_id,numero,whatsapp_message_id,anexo,instance_name")
      .eq("id", data.messageId).eq("company_id", data.companyId).maybeSingle();
    if (error || !message?.anexo) throw new Error("Documento não encontrado ou sem permissão.");
    let attachment = message.anexo as unknown as DocumentAttachment;
    if (attachment.size && attachment.size > FILE_MAX_BYTES) throw new Error(attachment.error || "O arquivo ultrapassa o limite de 20 MB.");
    if (!attachment.path) {
      const { data: instances } = await context.supabase.from("whatsapp_instances").select("instance_name,status").eq("company_id", data.companyId).order("created_at", { ascending: true });
      const instance = pickPreferredInstance((instances ?? []) as Array<{ instance_name: string; status: string }>, (message as any).instance_name);
      if (!instance || !message.whatsapp_message_id) throw new Error(attachment.error || "Solicite o reenvio do documento.");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { saveWhatsappAttachment } = await import("./whatsapp-document.server");
      attachment = await saveWhatsappAttachment(supabaseAdmin, data.companyId, message.id, instance.instance_name,
        { key: { id: message.whatsapp_message_id, remoteJid: `${message.numero}@s.whatsapp.net`, fromMe: false } },
        { ...attachment, error: null });
      const { error: updateError } = await supabaseAdmin.from("mensagens").update({ anexo: attachment as any }).eq("id", message.id).eq("company_id", data.companyId);
      if (updateError) throw new Error("Não foi possível registrar o documento. Tente novamente.");
    }
    if (!attachment.path) throw new Error(attachment.error || "Documento indisponível. Solicite o reenvio.");
    const { data: signed, error: signedError } = await context.supabase.storage.from(DOCUMENT_BUCKET)
      .createSignedUrl(attachment.path, 60, { download: attachment.name.replace(/[\\/\r\n]/g, "_") });
    if (signedError || !signed) throw new Error("Não foi possível baixar o arquivo.");
    return { url: signed.signedUrl };
  });