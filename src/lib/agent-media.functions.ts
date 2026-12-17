import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { AGENT_MEDIA_BUCKET, agentMediaPath, mediaCreateSchema, mediaDetailsSchema, mediaIdentitySchema, validateAgentMediaFile } from "./agent-media";

export const listAgentMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid(), offset: z.number().int().nonnegative().default(0) }).parse(input))
  .handler(async ({ context, data }) => {
    const { assertAgentMediaAccess } = await import("./agent-media.server");
    await assertAgentMediaAccess(context.supabase, data.companyId);
    const { data: rows, error, count } = await context.supabase.from("agent_media_items")
      .select("id,company_id,nome,quando_enviar,storage_path,file_name,media_type,mime_type,size_bytes,ativo", { count: "exact" })
      .eq("company_id", data.companyId).order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(data.offset, data.offset + 19);
    if (error) throw new Error("Não foi possível carregar as mídias. Tente novamente.");
    return { items: rows ?? [], total: count ?? 0 };
  });

export const createAgentMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => mediaCreateSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assertAgentMediaAccess } = await import("./agent-media.server");
    await assertAgentMediaAccess(context.supabase, data.companyId, true);
    const mediaType = validateAgentMediaFile(data.sizeBytes, data.mimeType);
    const path = agentMediaPath(data.companyId, data.id, data.fileName);
    const fileName = path.split("/").at(-1);
    const { data: files, error: storageError } = await context.supabase.storage.from(AGENT_MEDIA_BUCKET)
      .list(`${data.companyId}/${data.id}`, { limit: 1, search: fileName ?? "" });
    const file = files?.find((entry) => entry.name === fileName);
    if (storageError || !file || Number(file.metadata?.['size']) !== data.sizeBytes || file.metadata?.['mimetype'] !== data.mimeType) {
      throw new Error("O arquivo não foi guardado integralmente. Selecione-o novamente.");
    }
    const { data: saved, error } = await context.supabase.from("agent_media_items").insert({
      id: data.id, company_id: data.companyId, created_by: context.userId, nome: data.nome,
      quando_enviar: data.quandoEnviar, ativo: data.ativo, storage_path: path, file_name: data.fileName,
      media_type: mediaType, mime_type: data.mimeType, size_bytes: data.sizeBytes,
    }).select("id").single();
    if (error || !saved) throw new Error("Não foi possível salvar o cadastro da mídia.");
    return { id: saved.id };
  });

export const updateAgentMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => mediaDetailsSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assertAgentMediaAccess } = await import("./agent-media.server");
    await assertAgentMediaAccess(context.supabase, data.companyId, true);
    const { data: saved, error } = await context.supabase.from("agent_media_items")
      .update({ nome: data.nome, quando_enviar: data.quandoEnviar, ativo: data.ativo })
      .eq("id", data.id).eq("company_id", data.companyId).select("id").single();
    if (error || !saved) throw new Error("Não foi possível atualizar a mídia.");
    return { ok: true };
  });

export const downloadAgentMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => mediaIdentitySchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assertAgentMediaAccess } = await import("./agent-media.server");
    await assertAgentMediaAccess(context.supabase, data.companyId);
    const { data: item, error } = await context.supabase.from("agent_media_items").select("storage_path,file_name")
      .eq("id", data.id).eq("company_id", data.companyId).single();
    if (error || !item) throw new Error("Mídia não encontrada ou sem permissão.");
    const { data: signed, error: downloadError } = await context.supabase.storage.from(AGENT_MEDIA_BUCKET)
      .createSignedUrl(item.storage_path, 60, { download: item.file_name.replace(/[\\/\r\n]/g, "_") });
    if (downloadError || !signed) throw new Error("Não foi possível baixar o arquivo.");
    return { url: signed.signedUrl };
  });

export const deleteAgentMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => mediaIdentitySchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assertAgentMediaAccess } = await import("./agent-media.server");
    await assertAgentMediaAccess(context.supabase, data.companyId, true);
    const { data: item, error } = await context.supabase.from("agent_media_items").select("storage_path")
      .eq("id", data.id).eq("company_id", data.companyId).single();
    if (error || !item) throw new Error("Mídia não encontrada ou sem permissão.");
    const { error: removeError } = await context.supabase.storage.from(AGENT_MEDIA_BUCKET).remove([item.storage_path]);
    if (removeError) throw new Error("Não foi possível excluir o arquivo. Tente novamente.");
    const { error: rowError } = await context.supabase.from("agent_media_items").delete().eq("id", data.id).eq("company_id", data.companyId);
    if (rowError) throw new Error("O arquivo foi removido, mas o cadastro precisa ser excluído novamente.");
    return { ok: true };
  });