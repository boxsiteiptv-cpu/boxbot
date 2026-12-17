import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { AGENT_MEDIA_BUCKET } from "./agent-media";

export async function assertAgentMediaAccess(db: SupabaseClient<Database>, companyId: string, edit = false) {
  const [master, company] = await Promise.all([
    db.rpc("is_super_admin"),
    edit ? db.rpc("has_company_role", { _company_id: companyId, _roles: ["owner", "admin"] })
      : db.rpc("has_company_access", { _company_id: companyId }),
  ]);
  if (master.error || company.error || (!master.data && !company.data)) {
    throw new Error("Você não tem permissão para acessar as mídias desta empresa.");
  }
}

/** Called only after the caller authorized permanent company deletion. */
export async function removeCompanyAgentMedia(db: SupabaseClient<Database>, companyId: string) {
  // Every item has a dedicated folder; include unfinished uploads as well as registered rows.
  for (;;) {
    const { data: folders, error } = await db.storage.from(AGENT_MEDIA_BUCKET).list(companyId, { limit: 100, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error("Não foi possível consultar as mídias da empresa para exclusão.");
    if (!folders?.length) return;
    for (const folder of folders) {
      if (folder.id) {
        const { error: removeError } = await db.storage.from(AGENT_MEDIA_BUCKET).remove([`${companyId}/${folder.name}`]);
        if (removeError) throw new Error("Não foi possível excluir as mídias da empresa.");
        continue;
      }
      const prefix = `${companyId}/${folder.name}`;
      const { data: files, error: filesError } = await db.storage.from(AGENT_MEDIA_BUCKET).list(prefix, { limit: 100 });
      if (filesError || !files?.length) throw new Error("Não foi possível consultar os arquivos da empresa.");
      const { error: removeError } = await db.storage.from(AGENT_MEDIA_BUCKET).remove(files.map((file) => `${prefix}/${file.name}`));
      if (removeError) throw new Error("Não foi possível excluir as mídias da empresa.");
    }
  }
}