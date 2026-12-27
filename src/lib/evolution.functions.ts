import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getRequest } from "@tanstack/react-start/server";
import { calculatePauseUntil } from "./ia-pause";
import { z } from "zod";
import { aggregateWhatsappStatus, deriveWhatsappInstanceName, pickPreferredInstance } from "./whatsapp-instances";
import { becameWhatsappConnected } from "./whatsapp-alert";

function buildWebhookUrl(token?: string | null) {
  try {
    const req = getRequest();
    const url = new URL(req.url);
    const tokenQuery = token ? `?t=${encodeURIComponent(token)}` : "";
    return `${url.protocol}//${url.host}/api/public/whatsapp-webhook${tokenQuery}`;
  } catch {
    return "";
  }
}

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
  if (!data) throw new Error("Você ainda não possui uma empresa. Finalize o onboarding.");
  return data.company_id as string;
}

async function resolveTestCompanyId(supabase: any, userId: string, requestedCompanyId?: string): Promise<string> {
  if (!requestedCompanyId) return resolveCompanyId(supabase, userId);
  const { data: membership, error } = await supabase
    .from("company_user")
    .select("company_id")
    .eq("user_id", userId)
    .eq("company_id", requestedCompanyId)
    .eq("ativo", true)
    .maybeSingle();
  if (error) throw error;
  if (membership) return requestedCompanyId;
  const { data: masterRole, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .maybeSingle();
  if (roleError) throw roleError;
  if (masterRole) return requestedCompanyId;
  throw new Error("Você não tem acesso ao teste desta empresa.");
}

export const connectWhatsapp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      companyId: z.string().uuid().optional(),
      instanceName: z.string().min(1).max(120).optional(),
      label: z.string().max(60).optional(),
      createNew: z.boolean().optional(),
    }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { resolveSelectedCompanyId } = await import("./selected-company.server");
    const companyId = await resolveSelectedCompanyId(supabase, userId, data.companyId);
    const {
      evoCreateInstance,
      evoGetQr,
      evoSetWebhook,
      evoState,
    } = await import("./evolution.server");

    const { data: rows, error: listError } = await (supabase as any)
      .from("whatsapp_instances")
      .select("id,instance_name,label,status,numero,webhook_token")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true });
    if (listError) throw new Error("Não foi possível consultar os números de WhatsApp da empresa.");
    const existingRows = (rows ?? []) as Array<{
      id: string;
      instance_name: string;
      label: string | null;
      status: string;
      numero: string | null;
      webhook_token: string;
    }>;

    let target = data.instanceName
      ? existingRows.find((r) => r.instance_name === data.instanceName) ?? null
      : !data.createNew && existingRows.length > 0
        ? existingRows.find((r) => r.status !== "connected") ?? existingRows[0] ?? null
        : null;

    if (data.instanceName && !target) {
      throw new Error("Número de WhatsApp não encontrado nesta empresa.");
    }

    const isNew = !target;
    if (isNew) {
      const { assertWithinLimit } = await import("./plan-limits.server");
      await assertWithinLimit(companyId, "instancias");
    }

    const instanceName = target?.instance_name || deriveWhatsappInstanceName(companyId, existingRows.map((r) => r.instance_name));
    const webhookToken = target?.webhook_token || crypto.randomUUID();
    const cleanLabel = (data.label ?? "").trim() || target?.label || `WhatsApp ${existingRows.length + (isNew ? 1 : 0)}`;
    const webhookUrl = buildWebhookUrl(webhookToken);
    if (target?.instance_name) {
      try {
        const s = await evoState(target.instance_name);
        const existingState = s?.instance?.state || (s as any)?.state;
        if (existingState === "open") {
          if (webhookUrl) {
            try { await evoSetWebhook(target.instance_name, webhookUrl); } catch (e) { console.warn("[evolution.setWebhook]", e); }
          }
          if (target.status !== "connected") {
            const occurredAt = new Date().toISOString();
            const { data: changed, error } = await supabase
              .from("whatsapp_instances")
              .update({ status: "connected", webhook_token: webhookToken, webhook_configured_at: occurredAt } as any)
              .eq("company_id", companyId)
              .eq("instance_name", target.instance_name).eq("status", target.status).select("id");
            if (!error && changed?.length && becameWhatsappConnected(target.status, "connected")) {
              const { sendWhatsappAlert } = await import("./whatsapp-alert.server");
              await sendWhatsappAlert(companyId, target.id, "connected", occurredAt);
            }
          }
          return { instanceName: target.instance_name, label: cleanLabel, qrBase64: null, code: null, state: "open", webhookUrl };
        }
      } catch {}
    }

    if (isNew) {
      const { data: inserted, error: insErr } = await supabase
        .from("whatsapp_instances")
        .insert({
          company_id: companyId,
          user_id: userId,
          instance_name: instanceName,
          label: cleanLabel,
          status: "connecting",
          webhook_token: webhookToken,
        } as any).select("id,created_at").single();
      if (insErr) throw new Error("Não foi possível criar a nova conexão de WhatsApp.");
      if (inserted) {
        const { sendWhatsappAlert } = await import("./whatsapp-alert.server");
        await sendWhatsappAlert(companyId, inserted.id, "added", inserted.created_at);
      }
    } else {
      await supabase
        .from("whatsapp_instances")
        .update({ status: "connecting", label: cleanLabel, webhook_token: webhookToken } as any)
        .eq("company_id", companyId)
        .eq("instance_name", instanceName);
    }

    try {
      await evoCreateInstance(instanceName, webhookUrl);
    } catch (e: any) {
      const msg = String(e?.message || "");
      if (!/exists|already/i.test(msg)) console.warn("[evolution.create]", msg);
      if (!/exists|already/i.test(msg)) throw e;
    }

    if (webhookUrl) {
      try { await evoSetWebhook(instanceName, webhookUrl); } catch (e) { console.warn("[evolution.setWebhook]", e); }
    }

    let qrBase64: string | null = null;
    let code: string | null = null;
    let lastQrError: unknown = null;
    for (let i = 0; i < 6; i++) {
      try {
        const qr = await evoGetQr(instanceName);
        qrBase64 = qr.qrBase64;
        code = qr.code;
        if (qrBase64 || code) break;
      } catch (e) { lastQrError = e; console.warn("[evolution.connect]", e); }
      await new Promise((r) => setTimeout(r, 800));
    }

    if (!qrBase64 && !code && lastQrError) {
      throw lastQrError;
    }

    let state: string | undefined;
    try {
      const s = await evoState(instanceName);
      state = s?.instance?.state || (s as any)?.state;
    } catch {}

    return { instanceName, label: cleanLabel, qrBase64, code, state, webhookUrl };
  });

export const checkWhatsappStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ companyId: z.string().uuid().optional(), instanceName: z.string().min(1).max(120).optional() }).parse(d ?? {}))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { resolveSelectedCompanyId } = await import("./selected-company.server");
    const companyId = await resolveSelectedCompanyId(supabase, userId, data.companyId);
    const { evoState, evoFetchNumberFromInstance, evoSetWebhook } = await import("./evolution.server");

    const { data: rows, error: readError } = await (supabase as any)
      .from("whatsapp_instances")
      .select("id,instance_name,label,status,numero,webhook_token,webhook_configured_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true });
    if (readError) throw new Error("Não foi possível consultar o WhatsApp da empresa.");
    const list = (rows ?? []) as Array<{
      id: string;
      instance_name: string;
      label: string | null;
      status: string;
      numero: string | null;
      webhook_token: string | null;
      webhook_configured_at: string | null;
    }>;
    if (!list.length) {
      return { status: "disconnected", state: null, numero: null, qrBase64: null, code: null, instances: [] };
    }

    const checked = await Promise.all(
      list.map(async (row, idx) => {
        if (data.instanceName && row.instance_name !== data.instanceName) {
          return {
            id: row.id,
            instance_name: row.instance_name,
            label: row.label || `WhatsApp ${idx + 1}`,
            status: row.status || "disconnected",
            numero: row.numero ?? null,
          };
        }
        let state: string | null = null;
        let stateError = false;
        try {
          const s = await evoState(row.instance_name);
          state = s?.instance?.state || (s as any)?.state || null;
        } catch (e) {
          stateError = true;
          console.warn("[evolution.state]", e);
        }
        // IMPORTANTE: NUNCA chamar evoGetQr aqui. Chamar /instance/connect em sessão
        // ativa DERRUBA a sessão do WhatsApp pra gerar um QR novo. Em erro transitório,
        // preservar o último status conhecido pra não causar "flicker" de desconexão.
        if (stateError) {
          return {
            id: row.id,
            instance_name: row.instance_name,
            label: row.label || `WhatsApp ${idx + 1}`,
            status: row.status || "disconnected",
            numero: row.numero ?? null,
          };
        }
        const newStatus =
          state === "open" ? "connected" : state === "connecting" ? "connecting" : "disconnected";
        let numero: string | null = row.numero ?? null;
        if (newStatus === "connected" && !numero) {
          try { numero = await evoFetchNumberFromInstance(row.instance_name); } catch {}
        }
        if (newStatus === "connected" && row.webhook_token && !row.webhook_configured_at) {
          const webhookUrl = buildWebhookUrl(row.webhook_token);
          if (webhookUrl) {
            try {
              await evoSetWebhook(row.instance_name, webhookUrl);
              await supabase
                .from("whatsapp_instances")
                .update({ webhook_configured_at: new Date().toISOString() } as any)
                .eq("company_id", companyId)
                .eq("instance_name", row.instance_name);
            } catch (e) { console.warn("[evolution.setWebhook]", e); }
          }
        }
        if (newStatus !== row.status || (numero && numero !== row.numero)) {
          const occurredAt = new Date().toISOString();
          const { data: changed, error } = await supabase
            .from("whatsapp_instances")
            .update({ status: newStatus, ...(numero ? { numero } : {}) })
            .eq("company_id", companyId)
            .eq("instance_name", row.instance_name).eq("status", row.status).select("id");
          if (!error && changed?.length && becameWhatsappConnected(row.status, newStatus)) {
            const { sendWhatsappAlert } = await import("./whatsapp-alert.server");
            await sendWhatsappAlert(companyId, row.id, "connected", occurredAt);
          }
        }
        return {
          id: row.id,
          instance_name: row.instance_name,
          label: row.label || `WhatsApp ${idx + 1}`,
          status: newStatus,
          numero,
        };
      }),
    );

    const primary = pickPreferredInstance(checked, data.instanceName);
    const aggregate = aggregateWhatsappStatus(checked);
    return {
      status: aggregate,
      state: aggregate === "connected" ? "open" : aggregate === "connecting" ? "connecting" : "close",
      numero: primary?.numero ?? null,
      qrBase64: null,
      code: null,
      instances: checked,
    };
  });

export const disconnectWhatsapp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      companyId: z.string().uuid().optional(),
      instanceName: z.string().min(1).max(120).optional(),
      remove: z.boolean().optional(),
    }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { resolveSelectedCompanyId } = await import("./selected-company.server");
    const companyId = await resolveSelectedCompanyId(supabase, userId, data.companyId);
    const { evoLogout, evoDelete } = await import("./evolution.server");
    const query = supabase
      .from("whatsapp_instances")
      .select("instance_name")
      .eq("company_id", companyId);
    const { data: rows } = data.instanceName
      ? await query.eq("instance_name", data.instanceName)
      : await query.order("created_at", { ascending: true }).limit(1);
    const row = rows?.[0];
    if (row) {
      try { await evoLogout(row.instance_name); } catch (e) { console.warn("[evolution.logout]", e); }
      if (data.remove) {
        try { await evoDelete(row.instance_name); } catch (e) { console.warn("[evolution.delete]", e); }
        await supabase
          .from("whatsapp_instances")
          .delete()
          .eq("company_id", companyId)
          .eq("instance_name", row.instance_name);
      } else {
        await supabase
          .from("whatsapp_instances")
          .update({ status: "disconnected" })
          .eq("company_id", companyId)
          .eq("instance_name", row.instance_name);
      }
    }
    return { ok: true };
  });

export const sendWhatsappText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { numero: string; texto: string; contatoNome?: string | null }) => d)
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const companyId = await resolveCompanyId(supabase, userId);
    const { data: instRows } = await supabase
      .from("whatsapp_instances")
      .select("instance_name,status")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true });
    const { data: recentInbound } = await (supabase as any)
      .from("mensagens")
      .select("id, instance_name")
      .eq("company_id", companyId)
      .eq("numero", data.numero)
      .eq("direcao", "entrada")
      .gte("created_at", new Date(Date.now() - 24 * 60 * 60_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(1);
    const inst = pickPreferredInstance((instRows ?? []) as Array<{ instance_name: string; status: string }>, recentInbound?.[0]?.instance_name);
    if (!inst?.instance_name) throw new Error("WhatsApp não conectado");
    if (!recentInbound?.length) {
      throw new Error("Por segurança, só é possível responder contatos que mandaram mensagem nas últimas 24h. Para iniciar conversa, use a API oficial com template aprovado.");
    }
    const { data: recentOutbound } = await supabase
      .from("mensagens")
      .select("id")
      .eq("company_id", companyId)
      .eq("numero", data.numero)
      .eq("direcao", "saida")
      .gte("created_at", new Date(Date.now() - 10 * 60_000).toISOString())
      .limit(6);
    if ((recentOutbound?.length ?? 0) >= 6) {
      throw new Error("Envio pausado por alguns minutos para proteger a qualidade do número.");
    }
    const { assertWithinLimit } = await import("./plan-limits.server");
    await assertWithinLimit(companyId, "mensagens");
    const { data: pauseCfg } = await supabase
      .from("agent_config")
      .select("tempo_pausa_minutos")
      .eq("company_id", companyId)
      .maybeSingle();
    const { error: pauseError } = await supabase.from("contact_pause").upsert(
      {
        company_id: companyId,
        user_id: userId,
        numero: data.numero,
        pausado: true,
        pausado_ate: calculatePauseUntil(pauseCfg?.tempo_pausa_minutos),
      },
      { onConflict: "company_id,numero" },
    );
    if (pauseError) throw new Error("Não foi possível pausar a IA para o atendimento humano.");

    const { evoSendText } = await import("./evolution.server");
    try { await evoSendText(inst.instance_name, data.numero, data.texto); }
    catch (e: any) { throw new Error(`Falha ao enviar: ${e?.message ?? e}`); }
    const { error } = await supabase.from("mensagens").insert({
      company_id: companyId, user_id: userId, numero: data.numero,
      contato_nome: data.contatoNome ?? null,
      direcao: "saida", autor: "humano", texto: data.texto,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setContactIaActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { numero: string; ativa: boolean }) => d)
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const companyId = await resolveCompanyId(supabase, userId);
    let pausadoAte: string | null = null;
    if (!data.ativa) {
      const { data: pauseCfg } = await supabase
        .from("agent_config")
        .select("tempo_pausa_minutos")
        .eq("company_id", companyId)
        .maybeSingle();
      pausadoAte = calculatePauseUntil(pauseCfg?.tempo_pausa_minutos);
    }
    const { error } = await supabase.from("contact_pause").upsert(
      {
        company_id: companyId,
        user_id: userId,
        numero: data.numero,
        pausado: !data.ativa,
        pausado_ate: pausadoAte,
      },
      { onConflict: "company_id,numero" },
    );
    if (error) throw new Error(error.message);
    return { ok: true, pausado_ate: pausadoAte };
  });

export const testAiReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { message: string; companyId?: string }) => d)
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const companyId = await resolveTestCompanyId(supabase, userId, data.companyId);
    const { externalConnectionMatches } = await import("./external-api");
    const { data: externalConnections, error: externalError } = await supabase.from("external_api_connections")
      .select("trigger_terms,nome,function_name,description,ai_instruction").eq("company_id", companyId).limit(20);
    if (externalError) throw new Error("Não foi possível consultar as APIs externas.");
    if ((externalConnections ?? []).some((row) => externalConnectionMatches(row, data.message))) {
      const reply = "Esta pergunta corresponde a uma API externa da empresa. A consulta real exige o WhatsApp verificado de quem escreveu; este teste não consulta dados de clientes. Confira pelo WhatsApp após configurar e ativar a consulta em Integrações → APIs externas.";
      return { reply, parts: [reply], stage: null, system: "", especialista: null, midias: [] as string[] };
    }
    const { lovableAiChat } = await import("./lovable-ai.server");
    const { buildSystemPrompt, parseAiOutput } = await import("./ai-prompt");
    const [{ data: cfg }, { data: stagesRows }, { data: prodRows }] = await Promise.all([
      supabase.from("agent_config").select("*").eq("company_id", companyId).maybeSingle(),
      supabase.from("crm_stage").select("nome, tipo, ordem").eq("company_id", companyId).order("ordem", { ascending: true }),
      supabase.from("produto").select("nome, preco, descricao, ordem").eq("company_id", companyId).eq("ativo", true).order("ordem", { ascending: true }),
    ]);
    const stages = (stagesRows ?? []).map((s: any) => ({ nome: s.nome, tipo: s.tipo }));
    const produtos = (prodRows ?? []).map((p: any) => ({ nome: p.nome, preco: p.preco, descricao: p.descricao }));
    const { routeAgent } = await import("./agent-router.server");
    const routed = await routeAgent(supabase, companyId, null, cfg ?? {}, [{ direcao: "entrada", texto: data.message }]);
    const baseSystem = buildSystemPrompt(routed.cfg, {
      responderEmPartes: cfg?.responder_em_partes ?? true,
      stages,
      produtos,
    });
    // Mesma regra do WhatsApp real: todos os agentes conhecem as mídias da empresa; o teste não envia arquivos.
    const { buildMediaPrompt, extractMediaTags } = await import("./agent-media-send");
    const { loadSendableMedia } = await import("./agent-media-send.server");
    const mediaItems = await loadSendableMedia(supabase, companyId);
    const mediaPrompt = buildMediaPrompt(mediaItems);
    const system = mediaPrompt ? `${baseSystem}\n\n${mediaPrompt}` : baseSystem;

    // Todos os planos permitem os provedores suportados.
    const { getCompanyPlan } = await import("./plan-limits.server");
    const { allowsProvider } = await import("./plan-features");
    const plan = await getCompanyPlan(companyId);
    let provider = ((cfg as any)?.ai_provider || "gemini") as string;
    let model = ((cfg as any)?.ai_model || "google/gemini-2.5-flash") as string;
    if (!allowsProvider(plan.slug, provider)) {
      throw new Error(
        `O provedor ${provider.toUpperCase()} não é suportado. Selecione Gemini, OpenAI ou Anthropic.`,
      );
    }

    const raw = await lovableAiChat(
      [
        { role: "system", content: system },
        { role: "user", content: data.message },
      ],
      {
        provider,
        model,
        openaiKey: provider === "openai" ? await resolveTestOpenAiKey((cfg as any)?.openai_api_key, companyId) : "",
        anthropicKey: (cfg as any)?.anthropic_api_key || "",
      },
    );
    const tagged = extractMediaTags(raw, mediaItems);
    const { selectMediaForConversation } = await import("./agent-media-send.server");
    const selected = await selectMediaForConversation(mediaItems, [{ direcao: "entrada", texto: data.message }]);
    const media = { text: tagged.text, chosen: selected ?? tagged.chosen };
    const { parts, stage } = parseAiOutput(media.text, stages);
    return {
      reply: parts.join("\n\n"), parts, stage, system, especialista: routed.specialist?.nome ?? null,
      midias: media.chosen.map((m) => m.nome),
    };
  });


// Mesma autorização individual do WhatsApp real.
async function resolveTestOpenAiKey(ownKey: string | null | undefined, companyId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { resolveOpenAiKey } = await import("./platform-ai-key.server");
  return resolveOpenAiKey(supabaseAdmin, ownKey, companyId);
}
