import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { gestorCompanySchema, gestorSaveSchema } from "./gestor-tec-pro";

export const getGestorConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => gestorCompanySchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assertGestorAccess, isGestorCompany } = await import("./gestor-tec-pro.server");
    await assertGestorAccess(context.supabase, data.companyId);
    if (!isGestorCompany(data.companyId)) return { available: false, configured: false, updatedAt: null };
    const { data: row, error } = await context.supabase.from("gestor_tec_pro_connections")
      .select("company_id,updated_at").eq("company_id", data.companyId).maybeSingle();
    if (error) throw new Error("Não foi possível consultar a conexão desta empresa.");
    return { available: true, configured: !!row, updatedAt: row?.updated_at ?? null };
  });

export const saveGestorConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => gestorSaveSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assertGestorAccess, assertGestorEnabled, encryptGestorKey, gestorEncryptionSecret, probeGestorConnection } = await import("./gestor-tec-pro.server");
    await assertGestorAccess(context.supabase, data.companyId);
    assertGestorEnabled(data.companyId);
    const secret = gestorEncryptionSecret();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing, error: readError } = await supabaseAdmin.from("gestor_tec_pro_connections")
      .select("device_id").eq("company_id", data.companyId).maybeSingle();
    if (readError) throw new Error("Não foi possível consultar a conexão. Nada foi salvo.");
    const deviceId = existing?.device_id ?? crypto.randomUUID();
    const result = await probeGestorConnection(data.apiKey, deviceId);
    const ciphertext = await encryptGestorKey(data.apiKey, data.companyId, secret);
    const { error } = await supabaseAdmin.from("gestor_tec_pro_connections").upsert({
      company_id: data.companyId, key_ciphertext: ciphertext, device_id: deviceId, updated_at: new Date().toISOString(),
    }, { onConflict: "company_id" });
    if (error) throw new Error("A API respondeu, mas a conexão não pôde ser salva. Tente novamente.");
    return result;
  });

export const testGestorConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => gestorCompanySchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assertGestorAccess, assertGestorEnabled, decryptGestorKey, gestorEncryptionSecret, probeGestorConnection } = await import("./gestor-tec-pro.server");
    await assertGestorAccess(context.supabase, data.companyId);
    assertGestorEnabled(data.companyId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("gestor_tec_pro_connections")
      .select("key_ciphertext,device_id").eq("company_id", data.companyId).maybeSingle();
    if (error || !row) throw new Error("Cadastre a chave desta empresa antes de testar.");
    const apiKey = await decryptGestorKey(row.key_ciphertext, data.companyId, gestorEncryptionSecret());
    return probeGestorConnection(apiKey, row.device_id);
  });

export const removeGestorConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => gestorCompanySchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assertGestorAccess, assertGestorEnabled } = await import("./gestor-tec-pro.server");
    await assertGestorAccess(context.supabase, data.companyId);
    assertGestorEnabled(data.companyId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("gestor_tec_pro_connections").delete().eq("company_id", data.companyId);
    if (error) throw new Error("Não foi possível remover a conexão.");
    return { ok: true };
  });
