/** Resolve the displayed company only after verifying membership or Master on the server. */
export async function resolveSelectedCompanyId(db: any, userId: string, requestedCompanyId?: string): Promise<string> {
  if (requestedCompanyId) {
    const { data: master, error: roleError } = await db.rpc("is_super_admin");
    if (roleError) throw new Error("Não foi possível verificar o acesso à empresa.");
    if (master === true) return requestedCompanyId;
  }
  let query = db.from("company_user").select("company_id").eq("user_id", userId).eq("ativo", true);
  if (requestedCompanyId) query = query.eq("company_id", requestedCompanyId);
  const { data, error } = await query.order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (error) throw new Error("Não foi possível verificar o acesso à empresa.");
  if (!data || (requestedCompanyId && data.company_id !== requestedCompanyId)) throw new Error("Você não tem acesso a esta empresa.");
  return data.company_id as string;
}