import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPlausibleOpenAiKey } from "./platform-ai-key";

async function assertMaster(supabase: any) {
  const { data, error } = await supabase.rpc("is_super_admin");
  if (error || !data) throw new Error("Acesso negado");
}

// Qualquer usuário logado: só informa se existe chave da plataforma, nunca o valor.
export const platformGptAvailable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { platformOpenAiKeyStatus } = await import("./platform-ai-key.server");
    return { available: (await platformOpenAiKeyStatus(supabaseAdmin)).configured };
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
