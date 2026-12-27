import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canDeleteCompanyContact } from "./contact-delete";
import { z } from "zod";

async function resolveCompanyId(supabase: any, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("company_user")
    .select("company_id")
    .eq("user_id", userId)
    .eq("ativo", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Sem empresa.");
  return data.company_id as string;
}

export const getPlanUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ companyId: z.string().uuid().optional() }))
  .handler(async ({ context, data }) => {
    const { resolveSelectedCompanyId } = await import("./selected-company.server");
    const companyId = await resolveSelectedCompanyId(context.supabase, context.userId, data.companyId);
    const { getCompanyPlanUsage } = await import("./plan-limits.server");
    return getCompanyPlanUsage(companyId);
  });

export const createContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { numero: string; nome?: string | null }) => {
    const numero = String(d.numero || "").replace(/\D/g, "");
    if (numero.length < 8) throw new Error("Número inválido.");
    return { numero, nome: (d.nome ?? "").toString().trim() || null };
  })
  .handler(async ({ context, data }) => {
    const companyId = await resolveCompanyId(context.supabase, context.userId);
    const { assertWithinLimit } = await import("./plan-limits.server");

    // se já existe um card com esse número não conta como novo
    const { data: existing } = await context.supabase
      .from("crm_cards")
      .select("id")
      .eq("company_id", companyId)
      .eq("numero", data.numero)
      .maybeSingle();
    if (!existing) await assertWithinLimit(companyId, "contatos");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: firstStage } = await supabaseAdmin
      .from("crm_stage")
      .select("id, nome")
      .eq("company_id", companyId)
      .order("ordem", { ascending: true })
      .limit(1)
      .maybeSingle();

    const { error } = await supabaseAdmin.from("crm_cards").upsert(
      {
        company_id: companyId,
        user_id: context.userId,
        numero: data.numero,
        nome: data.nome,
        status: firstStage?.nome ?? "Conversas",
        stage_id: firstStage?.id ?? null,
        ultima_em: new Date().toISOString(),
      },
      { onConflict: "company_id,numero" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; numero: string }) => {
    const companyId = String(d.companyId || "").trim();
    const numero = String(d.numero || "").replace(/\D/g, "");
    if (!/^[0-9a-f-]{36}$/i.test(companyId)) throw new Error("Empresa inválida.");
    if (numero.length < 8 || numero.length > 20) throw new Error("Número inválido.");
    return { companyId, numero };
  })
  .handler(async ({ context, data }) => {
    const [membershipResult, superAdminResult] = await Promise.all([
      context.supabase
        .from("company_user")
        .select("company_id, ativo")
        .eq("user_id", context.userId)
        .eq("company_id", data.companyId)
        .maybeSingle(),
      context.supabase.rpc("is_super_admin"),
    ]);
    if (membershipResult.error || superAdminResult.error) {
      throw new Error("Não foi possível validar seu acesso.");
    }
    if (!canDeleteCompanyContact(membershipResult.data, data.companyId, superAdminResult.data)) {
      throw new Error("Você não tem acesso a esta empresa.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { removeWhatsappAttachments } = await import("./whatsapp-document.server");
    await removeWhatsappAttachments(supabaseAdmin, data.companyId, data.numero);
    const { error } = await context.supabase.rpc("delete_company_contact", {
      _company_id: data.companyId,
      _numero: data.numero,
    });
    if (error) throw new Error("Não foi possível excluir o contato. Tente novamente.");

    const { writeAudit } = await import("./audit.server");
    await writeAudit({
      companyId: data.companyId,
      userId: context.userId,
      actorEmail: (context.claims as any)?.email ?? null,
      acao: "contact.delete",
      recurso: "crm_cards",
      detalhes: { numero: data.numero },
    });
    return { ok: true };
  });

export const deleteAllConversations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ companyId: z.string().uuid(), confirmation: z.literal("EXCLUIR") }))
  .handler(async ({ context, data }) => {
    const [membership, master] = await Promise.all([
      context.supabase.from("company_user").select("company_id, ativo")
        .eq("user_id", context.userId).eq("company_id", data.companyId).maybeSingle(),
      context.supabase.rpc("is_super_admin"),
    ]);
    if (membership.error || master.error) throw new Error("Não foi possível validar seu acesso.");
    if (!canDeleteCompanyContact(membership.data, data.companyId, master.data === true)) {
      throw new Error("Você não tem acesso a esta empresa.");
    }
    const before = new Date().toISOString();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { deleteConversationHistory } = await import("./conversation-delete.server");
    const result = await deleteConversationHistory(supabaseAdmin, data.companyId, before);
    const { writeAudit } = await import("./audit.server");
    await writeAudit({ companyId: data.companyId, userId: context.userId,
      actorEmail: (context.claims as any)?.email ?? null, acao: "conversations.delete_all",
      recurso: "mensagens", detalhes: { deleted: result.deleted, before } });
    return result;
  });

export const importContacts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { contatos: Array<{ numero: string; nome?: string | null }> }) => {
    const list = Array.isArray(d.contatos) ? d.contatos : [];
    const clean = list
      .map((c) => ({ numero: String(c.numero || "").replace(/\D/g, ""), nome: (c.nome ?? "")?.toString().trim() || null }))
      .filter((c) => c.numero.length >= 8);
    return { contatos: clean };
  })
  .handler(async ({ context, data }) => {
    const companyId = await resolveCompanyId(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getCompanyPlanUsage } = await import("./plan-limits.server");

    const numeros = data.contatos.map((c) => c.numero);
    let existingNumeros = new Set<string>();
    if (numeros.length) {
      const { data: ex } = await supabaseAdmin
        .from("crm_cards")
        .select("numero")
        .eq("company_id", companyId)
        .in("numero", numeros);
      existingNumeros = new Set((ex ?? []).map((r: any) => r.numero));
    }
    const novos = data.contatos.filter((c) => !existingNumeros.has(c.numero));

    if (novos.length > 0) {
      const { plan, usage } = await getCompanyPlanUsage(companyId);
      if (usage.contatos + novos.length > plan.limites.contatos) {
        const restante = Math.max(0, plan.limites.contatos - usage.contatos);
        throw new Error(
          `Importação excede o limite do plano ${plan.nome} (${plan.limites.contatos.toLocaleString("pt-BR")} contatos). Você ainda pode adicionar ${restante.toLocaleString("pt-BR")}.`,
        );
      }
    }

    const { data: firstStage } = await supabaseAdmin
      .from("crm_stage")
      .select("id, nome")
      .eq("company_id", companyId)
      .order("ordem", { ascending: true })
      .limit(1)
      .maybeSingle();

    const payload = data.contatos.map((c) => ({
      company_id: companyId,
      user_id: context.userId,
      numero: c.numero,
      nome: c.nome,
      status: firstStage?.nome ?? "Conversas",
      stage_id: firstStage?.id ?? null,
      ultima_em: new Date().toISOString(),
    }));
    if (payload.length === 0) return { ok: true, inseridos: 0 };

    const { error } = await supabaseAdmin
      .from("crm_cards")
      .upsert(payload, { onConflict: "company_id,numero" });
    if (error) throw new Error(error.message);
    return { ok: true, inseridos: novos.length };
  });
