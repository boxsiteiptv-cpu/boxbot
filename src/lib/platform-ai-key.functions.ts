import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPlausibleOpenAiKey } from "./platform-ai-key";

async function assertMaster(supabase: any) {
  const { data, error } = await supabase.rpc("is_super_admin");
  if (error || !data) throw new Error("Acesso negado");
}

// Informa apenas autorização da empresa acessível ao usuário, nunca o valor da chave.
export const platformGptAvailable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: master } = await context.supabase.rpc("is_super_admin");
    if (!master) {
      const { data: member, error } = await context.supabase.from("company_user").select("company_id")
        .eq("company_id", data.companyId).eq("user_id", context.userId).eq("ativo", true).maybeSingle();
      if (error || !member) throw new Error("Acesso negado");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { platformOpenAiKeyStatus, companyPlatformGptAuthorized } = await import("./platform-ai-key.server");
    const authorized = await companyPlatformGptAuthorized(supabaseAdmin, data.companyId);
    const configured = (await platformOpenAiKeyStatus(supabaseAdmin)).configured;
    return { available: authorized && configured, authorized, configured: Boolean(master) && configured };
  });

export const setCompanyPlatformGpt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ companyId: z.string().uuid(), enabled: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertMaster(context.supabase);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { platformOpenAiKeyStatus } = await import("./platform-ai-key.server");
    if (data.enabled) {
      if (!(await platformOpenAiKeyStatus(supabaseAdmin)).configured) throw new Error("Cadastre sua chave em Master → Configurações primeiro.");
      const { error } = await supabaseAdmin.from("agent_config").upsert({ company_id: data.companyId,
        user_id: context.userId, ai_provider: "openai", ai_model: "gpt-4o-mini", openai_api_key: "" }, { onConflict: "company_id" });
      if (error) throw new Error("Não foi possível salvar o GPT para esta empresa.");
    }
    const { error } = await supabaseAdmin.from("company_platform_gpt_access").upsert({ company_id: data.companyId,
      enabled: data.enabled, updated_by: context.userId, updated_at: new Date().toISOString() });
    if (error) throw new Error("Não foi possível salvar a autorização.");
    return { available: data.enabled, authorized: data.enabled };
  });

export const getPlatformGptKeyStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertMaster(context.supabase);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { platformOpenAiKeyStatus } = await import("./platform-ai-key.server");
    return platformOpenAiKeyStatus(supabaseAdmin);
  });

export const setPlatformGptKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    key: z.string().trim().max(400).refine(isPlausibleOpenAiKey, "Isso não parece uma chave da OpenAI (começa com sk-)."),
  }).parse(d))
  .handler(async ({ context, data }) => {
    await assertMaster(context.supabase);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { savePlatformOpenAiKey, platformOpenAiKeyStatus } = await import("./platform-ai-key.server");
    await savePlatformOpenAiKey(supabaseAdmin, data.key, context.userId);
    return platformOpenAiKeyStatus(supabaseAdmin);
  });

export const removePlatformGptKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertMaster(context.supabase);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { removePlatformOpenAiKey } = await import("./platform-ai-key.server");
    await removePlatformOpenAiKey(supabaseAdmin);
    return { configured: false, updatedAt: null };
  });
