import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { slugify } from "@/lib/tenant";
import { allowsFinanceiro } from "@/lib/plan-features";
import { companyAccountsToDelete, isCompanyDeletionConfirmed } from "@/lib/company-delete";
import { manualCreditReference, shouldTopupManualSubscription } from "@/lib/plan-credits";

async function assertSuper(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Acesso negado");
}

export const masterKpis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: companies }, { count: msgCount }, { count: cardsCount }, { data: subscriptions }] = await Promise.all([
      supabaseAdmin.from("company").select("id, status_cobranca, trial_ate, created_at"),
      supabaseAdmin.from("mensagens").select("id", { count: "exact", head: true }),
      supabaseAdmin.from("crm_cards").select("id", { count: "exact", head: true }),
      supabaseAdmin.from("subscription").select("status, plan:plan(preco_cents)"),
    ]);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const all = companies ?? [];
    const subs = subscriptions ?? [];
    const stats = {
      total: all.length,
      ativas: all.filter((c: any) => c.status_cobranca === "ativo").length,
      trial: all.filter((c: any) => c.status_cobranca === "trial").length,
      suspensas: all.filter((c: any) => c.status_cobranca === "suspenso").length,
      novasMes: all.filter((c: any) => new Date(c.created_at).getTime() >= monthStart).length,
      mensagens: msgCount ?? 0,
      cards: cardsCount ?? 0,
      assinaturasAtivas: subs.filter((s: any) => s.status === "active").length,
      assinaturasTrial: subs.filter((s: any) => s.status === "trialing").length,
      mrr: subs.filter((s: any) => s.status === "active").reduce((sum: number, s: any) => sum + (s.plan?.preco_cents ?? 0), 0),
    };
    // Crescimento (últimos 12 meses)
    const series: { mes: string; total: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const count = all.filter((c: any) => {
        const t = new Date(c.created_at).getTime();
        return t < next.getTime();
      }).length;
      series.push({ mes: d.toLocaleDateString("pt-BR", { month: "short" }), total: count });
    }
    return { stats, series };
  });

export const listMasterSubscriptions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("subscription")
      .select("*, plan:plan(nome,preco_cents,moeda,intervalo), company:company(nome,status_cobranca,email_corporativo)")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return { rows: data ?? [] };
  });

export const listCompanies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { search?: string; page?: number }) => ({
    search: (d.search ?? "").trim().toLowerCase(),
    page: Math.max(0, d.page ?? 0),
  }))
  .handler(async ({ context, data }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const pageSize = 20;
    let q = supabaseAdmin
      .from("company")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(data.page * pageSize, data.page * pageSize + pageSize - 1);
    if (data.search) q = q.ilike("nome", `%${data.search}%`);
    const { data: rows, count, error } = await q;
    if (error) throw error;
    const ids = (rows ?? []).map((c: any) => c.id);
    let ultByCompany: Record<string, string> = {};
    if (ids.length) {
      const { data: msgs } = await supabaseAdmin
        .from("mensagens")
        .select("company_id, created_at")
        .in("company_id", ids)
        .order("created_at", { ascending: false })
        .limit(500);
      for (const m of msgs ?? []) {
        if (!ultByCompany[(m as any).company_id]) ultByCompany[(m as any).company_id] = (m as any).created_at;
      }
    }
    const list = (rows ?? []).map((c: any) => ({ ...c, ultima_atividade: ultByCompany[c.id] ?? null }));
    return { rows: list, total: count ?? 0, pageSize };
  });

export const suspendCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; suspend: boolean }) => d)
  .handler(async ({ context, data }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("company")
      .update({ status_cobranca: data.suspend ? "suspenso" : "ativo" })
      .eq("id", data.companyId);
    if (error) throw error;
    return { ok: true };
  });

export const extendTrial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; days: number }) => ({
    companyId: d.companyId,
    days: Math.max(1, Math.min(365, Math.floor(d.days))),
  }))
  .handler(async ({ context, data }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: c } = await supabaseAdmin.from("company").select("trial_ate").eq("id", data.companyId).maybeSingle();
    const base = c?.trial_ate ? new Date(c.trial_ate as string) : new Date();
    const next = new Date(Math.max(base.getTime(), Date.now()) + data.days * 86400000);
    const { error } = await supabaseAdmin
      .from("company")
      .update({ trial_ate: next.toISOString(), status_cobranca: "trial" })
      .eq("id", data.companyId);
    if (error) throw error;
    return { trial_ate: next.toISOString() };
  });

export const createCompanyWithOwner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    nome: string; ownerEmail: string;
    planId?: string | null; trialDays?: number; password?: string | null;
  }) => {
    const nome = String(d.nome || "").trim();
    const ownerEmail = String(d.ownerEmail || "").trim().toLowerCase();
    if (nome.length < 2) throw new Error("Nome inválido");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) throw new Error("Email inválido");
    const password = d.password ? String(d.password) : null;
    if (password && password.length < 8) throw new Error("Senha mínima de 8 caracteres");
    return {
      nome, ownerEmail,
      planId: d.planId || null,
      trialDays: Math.max(0, Math.min(90, Math.floor(d.trialDays ?? 3))),
      password,
    };
  })
  .handler(async ({ context, data }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { prepareCompanyOwner } = await import("./orphan-accounts.server");
    const { ownerId, tempPassword } = await prepareCompanyOwner(supabaseAdmin, data.ownerEmail, data.password);

    // company com slug único
    let baseSlug = slugify(data.nome);
    let slug = baseSlug;
    for (let i = 1; i < 20; i++) {
      const { data: ex } = await supabaseAdmin.from("company").select("id").eq("slug", slug).maybeSingle();
      if (!ex) break;
      slug = `${baseSlug}-${i}`;
    }
    const trialMs = data.trialDays * 86400000;
    const trialEnd = new Date(Date.now() + trialMs).toISOString();
    const { data: comp, error: cErr } = await supabaseAdmin
      .from("company")
      .insert({
        nome: data.nome,
        slug,
        created_by: ownerId,
        status_cobranca: data.trialDays > 0 ? "trial" : "ativo",
        trial_ate: trialEnd,
      })
      .select("id")
      .single();
    if (cErr || !comp) throw new Error(cErr?.message || "Falha ao criar empresa");

    const { error: memberError } = await supabaseAdmin.from("company_user").insert({
      company_id: comp.id, user_id: ownerId, role: "owner", ativo: true, forcar_troca_senha: !data.password && !!tempPassword,
    });
    if (memberError) {
      // Sem o vínculo a empresa ficaria inacessível: desfaz para o e-mail poder ser usado de novo.
      console.error("[master.createCompany.member]", memberError.message);
      await supabaseAdmin.from("company").delete().eq("id", comp.id);
      throw new Error("Não foi possível vincular o responsável à empresa. Tente novamente.");
    }

    // Cria subscription em trialing já com o plano selecionado
    if (data.planId) {
      await supabaseAdmin.from("subscription").insert({
        company_id: comp.id,
        plan_id: data.planId,
        status: data.trialDays > 0 ? "trialing" : "active",
        trial_ends_at: trialEnd,
        current_period_end: trialEnd,
      });
      const { data: p } = await supabaseAdmin.from("plan").select("slug").eq("id", data.planId).maybeSingle();
      if (p?.slug) {
        const financeiroAtivo = allowsFinanceiro(p.slug);
        const { error } = await supabaseAdmin.from("company")
          .update({ selected_plan_slug: p.slug, financeiro_ativo: financeiroAtivo })
          .eq("id", comp.id);
        if (error) throw error;
        if (financeiroAtivo) {
          const { error: categoriesError } = await supabaseAdmin.rpc("seed_fin_categorias", { _company_id: comp.id });
          if (categoriesError) throw categoriesError;
        }
      }
    }

    return { ok: true, companyId: comp.id, tempPassword };
  });

export const listAccountsWithoutCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { listOrphanAccounts } = await import("./orphan-accounts.server");
    return { rows: await listOrphanAccounts(supabaseAdmin) };
  });

export const deleteAccountWithoutCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) => {
    const userId = String(d.userId || "");
    if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error("Cadastro inválido.");
    return { userId };
  })
  .handler(async ({ context, data }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { deleteOrphanAccount } = await import("./orphan-accounts.server");
    await deleteOrphanAccount(supabaseAdmin, data.userId);
    return { ok: true };
  });

export const deleteCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; companyName: string }) => {
    const companyId = String(d.companyId || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(companyId)) throw new Error("Empresa inválida.");
    return { companyId, companyName: String(d.companyName || "").trim() };
  })
  .handler(async ({ context, data }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: company, error: companyError }, { data: instances }] = await Promise.all([
      supabaseAdmin.from("company").select("id,nome,created_by").eq("id", data.companyId).maybeSingle(),
      supabaseAdmin.from("whatsapp_instances").select("instance_name").eq("company_id", data.companyId),
    ]);
    if (companyError) throw new Error("Não foi possível validar a empresa.");
    if (!company) throw new Error("Empresa não encontrada.");
    if (!isCompanyDeletionConfirmed(company.nome, data.companyName)) {
      throw new Error("Digite o nome exato da empresa para confirmar.");
    }

    const { data: memberships, error: membershipsError } = await supabaseAdmin
      .from("company_user")
      .select("user_id, company_id, role")
      .eq("company_id", data.companyId);
    if (membershipsError) throw new Error("Não foi possível validar os acessos da empresa.");

    const memberIds = [...new Set([
      ...(memberships ?? []).map((membership: any) => membership.user_id as string),
      ...(company.created_by ? [company.created_by] : []),
    ])];
    const protectedUserIds = new Set<string>([context.userId]);
    if (memberIds.length > 0) {
      const { data: masterRoles, error: masterRolesError } = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .in("user_id", memberIds)
        .eq("role", "super_admin");
      if (masterRolesError) throw new Error("Não foi possível validar as contas Master.");
      for (const role of masterRoles ?? []) protectedUserIds.add(role.user_id);
    }

    // Vínculos dos mesmos logins em qualquer empresa: quem ainda acessa outra empresa não perde o login.
    let allMemberships: any[] = memberships ?? [];
    if (memberIds.length > 0) {
      const { data: everyMembership, error: everyMembershipError } = await supabaseAdmin
        .from("company_user")
        .select("user_id, company_id, role")
        .in("user_id", memberIds);
      if (everyMembershipError) throw new Error("Não foi possível validar os acessos da empresa.");
      allMemberships = everyMembership ?? [];
    }

    const accountsToDelete = companyAccountsToDelete({
      companyId: data.companyId,
      memberships: allMemberships,
      protectedUserIds: [...protectedUserIds],
      createdBy: company.created_by,
    });
    const contasPreservadas = memberIds.filter((userId) => !accountsToDelete.includes(userId)).length;

    const { removeWhatsappAttachments } = await import("./whatsapp-document.server");
    await removeWhatsappAttachments(supabaseAdmin, data.companyId);
    const { removeCompanyAgentMedia } = await import("./agent-media.server");
    await removeCompanyAgentMedia(supabaseAdmin, data.companyId);
    const { error } = await context.supabase.rpc("delete_company_permanently", {
      _company_id: data.companyId,
      _company_name: data.companyName,
    });
    if (error) throw new Error("Não foi possível excluir a empresa. Nenhum acesso foi removido.");

    const avisos: string[] = [];
    const instanceList = (instances ?? []).filter((i: any) => Boolean(i?.instance_name));
    if (instanceList.length > 0) {
      const { evoDelete } = await import("./evolution.server");
      for (const inst of instanceList) {
        try {
          await evoDelete(inst.instance_name);
        } catch (e: any) {
          console.error("[master.deleteCompany.evolution]", e?.message);
          avisos.push("A empresa foi excluída, mas uma ou mais instâncias externas do WhatsApp precisam ser removidas manualmente.");
        }
      }
    }

    let contasExcluidas = 0;
    for (const userId of accountsToDelete) {
      const { error: accountError } = await supabaseAdmin.auth.admin.deleteUser(userId);
      if (accountError) {
        console.error("[master.deleteCompany.auth]", accountError.message);
        avisos.push("Um cadastro de acesso da empresa não pôde ser removido.");
        continue;
      }
      contasExcluidas += 1;

      // O login pode ter acesso a outras empresas: remove somente esses vínculos, preservando os dados delas.
      const { error: remainingMembershipsError } = await supabaseAdmin
        .from("company_user")
        .delete()
        .eq("user_id", userId);
      if (remainingMembershipsError) {
        console.error("[master.deleteCompany.memberships]", remainingMembershipsError.message);
        avisos.push("O login foi excluído, mas um vínculo antigo com outra empresa precisa ser removido manualmente.");
      }
    }

    return {
      ok: true,
      aviso: avisos.length > 0 ? avisos.join(" ") : null,
      contasExcluidas,
      contasPreservadas,
    };
  });

export const listPlansBasic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("plan")
      .select("id, nome, slug, preco_cents, moeda, intervalo, trial_days")
      .eq("ativo", true)
      .order("preco_cents", { ascending: true });
    return { plans: data ?? [] };
  });

export const getSuperAdminEmails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("app_config").select("super_admin_emails").eq("id", true).maybeSingle();
    return { emails: (data?.super_admin_emails ?? []) as string[] };
  });

export const setSuperAdminEmails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { emails: string[] }) => {
    const clean = Array.from(new Set((d.emails ?? []).map((e) => String(e).trim().toLowerCase()).filter(Boolean)));
    for (const e of clean) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error(`Email inválido: ${e}`);
    }
    return { emails: clean };
  })
  .handler(async ({ context, data }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("app_config")
      .upsert({ id: true, super_admin_emails: data.emails });
    if (error) throw error;
    // promove novos super_admin existentes
    if (data.emails.length) {
      const { data: profs } = await supabaseAdmin.from("profiles").select("user_id, email").in("email", data.emails);
      for (const p of profs ?? []) {
        await supabaseAdmin.from("user_roles").upsert(
          { user_id: p.user_id, role: "super_admin" as any },
          { onConflict: "user_id,role" } as any,
        );
      }
    }
    return { ok: true };
  });

export const resetCompanyOwnerPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; newPassword?: string }) => ({
    companyId: String(d.companyId),
    newPassword: d.newPassword ? String(d.newPassword) : undefined,
  }))
  .handler(async ({ context, data }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Descobre o owner ativo
    const { data: cu } = await supabaseAdmin
      .from("company_user")
      .select("user_id, role")
      .eq("company_id", data.companyId)
      .eq("ativo", true)
      .order("created_at", { ascending: true });
    const owner = (cu ?? []).find((r: any) => r.role === "owner") ?? (cu ?? [])[0];
    if (!owner) throw new Error("Empresa sem usuário responsável");

    const password =
      data.newPassword && data.newPassword.length >= 8
        ? data.newPassword
        : Math.random().toString(36).slice(2, 10) + "A1!";

    const { error: uErr } = await supabaseAdmin.auth.admin.updateUserById(owner.user_id, {
      password,
      email_confirm: true,
    });
    if (uErr) throw uErr;

    // Força troca no próximo login (se foi senha auto-gerada)
    if (!data.newPassword) {
      await supabaseAdmin
        .from("company_user")
        .update({ forcar_troca_senha: true })
        .eq("company_id", data.companyId)
        .eq("user_id", owner.user_id);
    }

    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("email")
      .eq("user_id", owner.user_id)
      .maybeSingle();

    return { ok: true, tempPassword: data.newPassword ? null : password, ownerEmail: prof?.email ?? null };
  });

export const getCompanyDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => ({ companyId: String(d.companyId) }))
  .handler(async ({ context, data }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: company, error } = await supabaseAdmin
      .from("company")
      .select("*")
      .eq("id", data.companyId)
      .maybeSingle();
    if (error) throw error;
    if (!company) throw new Error("Empresa não encontrada");

    const { data: members } = await supabaseAdmin
      .from("company_user")
      .select("user_id, role, ativo, created_at")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: true });

    const userIds = (members ?? []).map((m: any) => m.user_id);
    let profilesById: Record<string, any> = {};
    if (userIds.length) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("user_id, email, nome, telefone")
        .in("user_id", userIds);
      for (const p of profs ?? []) profilesById[(p as any).user_id] = p;
    }
    const membersFull = (members ?? []).map((m: any) => ({
      ...m,
      profile: profilesById[m.user_id] ?? null,
    }));

    const { data: subscription } = await supabaseAdmin
      .from("subscription")
      .select("*, plan:plan(nome, preco_cents, moeda, intervalo)")
      .eq("company_id", data.companyId)
      .maybeSingle();

    const [{ count: msgCount }, { count: contactsCount }, { count: cardsCount }] = await Promise.all([
      supabaseAdmin.from("mensagens").select("id", { count: "exact", head: true }).eq("company_id", data.companyId),
      supabaseAdmin.from("crm_cards").select("id", { count: "exact", head: true }).eq("company_id", data.companyId),
      supabaseAdmin.from("crm_cards").select("id", { count: "exact", head: true }).eq("company_id", data.companyId),
    ]);

    return {
      company,
      members: membersFull,
      subscription,
      stats: {
        mensagens: msgCount ?? 0,
        contatos: contactsCount ?? 0,
        cards: cardsCount ?? 0,
      },
    };
  });

// Ativação manual (pagamento por link conferido pelo Master). Não depende de webhook.
export const setManualSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; planId: string | null; status: string; validade: string | null }) => {
    const allowed = ["ativo", "pendente", "suspenso", "trial"];
    if (!allowed.includes(d.status)) throw new Error("Status inválido");
    if (d.status === "ativo" && !d.planId) throw new Error("Escolha o plano antes de confirmar o pagamento.");
    if (d.validade && isNaN(new Date(d.validade).getTime())) throw new Error("Validade inválida");
    return { companyId: String(d.companyId), planId: d.planId || null, status: d.status, validade: d.validade || null };
  })
  .handler(async ({ context, data }) => {
    await assertSuper(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const validadeIso = data.validade ? new Date(`${data.validade}T23:59:59`).toISOString() : null;
    const companyPatch: Record<string, unknown> = { status_cobranca: data.status };
    if (data.status === "trial" && validadeIso) companyPatch.trial_ate = validadeIso;
    const { error: cErr } = await supabaseAdmin.from("company").update(companyPatch as any).eq("id", data.companyId);
    if (cErr) throw cErr;
    const subStatus = { ativo: "active", pendente: "past_due", suspenso: "canceled", trial: "trialing" }[data.status]!;
    const { data: existing } = await supabaseAdmin
      .from("subscription").select("id").eq("company_id", data.companyId)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    const subPatch: Record<string, unknown> = {
      plan_id: data.planId,
      status: subStatus,
      current_period_end: validadeIso,
    };
    if (existing?.id) {
      const { error } = await supabaseAdmin.from("subscription").update(subPatch as any).eq("id", existing.id);
      if (error) throw error;
    } else {
      const { error } = await supabaseAdmin.from("subscription")
        .insert({ ...subPatch, company_id: data.companyId, provider: "manual" } as any);
      if (error) throw error;
    }
    let creditosRecarregados: number | null = null;
    if (data.planId) {
      const { data: p, error: planError } = await supabaseAdmin
        .from("plan").select("slug").eq("id", data.planId).maybeSingle();
      if (planError) throw planError;
      if (p?.slug) {
        const financeiroAtivo = allowsFinanceiro(p.slug);
        const { error } = await supabaseAdmin.from("company")
          .update({ selected_plan_slug: p.slug, financeiro_ativo: financeiroAtivo })
          .eq("id", data.companyId);
        if (error) throw error;
        if (financeiroAtivo) {
          const { error: categoriesError } = await supabaseAdmin.rpc("seed_fin_categorias", { _company_id: data.companyId });
          if (categoriesError) throw categoriesError;
        }

        const reference = manualCreditReference({ companyId: data.companyId, planId: data.planId, validadeIso });
        const { data: previousTopup, error: ledgerError } = await supabaseAdmin
          .from("credit_ledger").select("id")
          .eq("company_id", data.companyId).eq("motivo", "plan_topup").eq("ref", reference)
          .maybeSingle();
        if (ledgerError) throw ledgerError;

        if (shouldTopupManualSubscription({
          status: data.status,
          planId: data.planId,
          referenceAlreadyApplied: !!previousTopup,
        })) {
          const { data: saldo, error: topupError } = await supabaseAdmin.rpc("topup_plan_credits_once", {
            _company_id: data.companyId,
            _plan_slug: p.slug,
            _reference: reference,
            _resetam_em: validadeIso ?? undefined,
          });
          if (topupError) throw new Error("A assinatura foi salva, mas os créditos não foram recarregados. Salve novamente com os mesmos dados.");
          creditosRecarregados = saldo;
        }
      }
    }
    return { ok: true, creditosRecarregados };
  });
