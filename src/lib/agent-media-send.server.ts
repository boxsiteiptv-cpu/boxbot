import { AGENT_MEDIA_BUCKET } from "./agent-media";
import { MEDIA_OFFER_LIMIT, mediaKindFromMime, type SendableMedia } from "./agent-media-send";

/** Mídias ativas da empresa informada; o chamador já validou o acesso à empresa. */
export async function loadSendableMedia(db: any, companyId: string): Promise<SendableMedia[]> {
  const { data, error } = await db.from("agent_media_items")
    .select("id,nome,quando_enviar,storage_path,file_name,media_type,mime_type")
    .eq("company_id", companyId).eq("ativo", true)
    .order("created_at", { ascending: true }).order("id", { ascending: true })
    .limit(MEDIA_OFFER_LIMIT);
  if (error) throw new Error("Não foi possível carregar as mídias cadastradas.");
  return (data ?? []) as SendableMedia[];
}

/** Envia o arquivo privado da empresa ao contato por um link temporário. */
export async function sendAgentMedia(admin: any, companyId: string, instanceName: string, number: string, item: SendableMedia) {
  if (!item.storage_path.startsWith(`${companyId}/`)) throw new Error("Mídia de outra empresa.");
  const { data, error } = await admin.storage.from(AGENT_MEDIA_BUCKET).createSignedUrl(item.storage_path, 300);
  if (error || !data?.signedUrl) throw new Error("Não foi possível preparar a mídia para envio.");
  const { evoSendMedia } = await import("./evolution.server");
  await evoSendMedia(instanceName, number, {
    kind: mediaKindFromMime(item.mime_type), mime: item.mime_type, fileName: item.file_name, url: data.signedUrl,
  });
}
