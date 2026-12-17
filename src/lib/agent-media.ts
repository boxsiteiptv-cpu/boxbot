import { z } from "zod";

export const AGENT_MEDIA_BUCKET = "agent-media";
export const AGENT_MEDIA_MAX_BYTES = 16 * 1024 * 1024;
export const AGENT_MEDIA_MIMES = [
  "image/jpeg", "image/png", "image/webp", "video/mp4", "application/pdf", "text/plain",
  "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export function validateAgentMediaFile(size: number, mime: string): "image" | "video" | "document" {
  if (size <= 0) throw new Error("O arquivo está vazio.");
  if (size > AGENT_MEDIA_MAX_BYTES) throw new Error("O arquivo ultrapassa o limite de 16 MB. Nenhum conteúdo foi cortado.");
  if (!AGENT_MEDIA_MIMES.some((allowed) => allowed === mime)) {
    throw new Error("Formato não aceito. Use JPG, PNG, WebP, MP4, PDF, TXT, Word ou Excel.");
  }
  return mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : "document";
}

export function agentMediaPath(companyId: string, id: string, name: string): string {
  const safeName = name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "_") || "arquivo";
  return `${companyId}/${id}/${safeName}`;
}

export const mediaIdentitySchema = z.object({ companyId: z.string().uuid(), id: z.string().uuid() });
export const mediaDetailsSchema = mediaIdentitySchema.extend({
  nome: z.string().trim().min(1, "Informe o nome da mídia.").max(200, "O nome aceita até 200 caracteres."),
  quandoEnviar: z.string().trim().min(1, "Informe quando enviar a mídia.").max(10000, "A descrição aceita até 10.000 caracteres; o texto não foi cortado."),
  ativo: z.boolean(),
});
export const mediaCreateSchema = mediaDetailsSchema.extend({
  fileName: z.string().min(1).max(255),
  mimeType: z.string(),
  sizeBytes: z.number().int().positive(),
});

export type AgentMediaItem = {
  id: string; company_id: string; nome: string; quando_enviar: string; storage_path: string;
  file_name: string; media_type: string; mime_type: string; size_bytes: number; ativo: boolean;
};