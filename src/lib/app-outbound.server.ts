export async function registerAppOutboundEcho(
  instanceName: string,
  numero: string,
  texto: string,
): Promise<string> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: instance, error: instanceError } = await supabaseAdmin
    .from("whatsapp_instances")
    .select("company_id")
    .eq("instance_name", instanceName)
    .maybeSingle();
  if (instanceError) throw new Error(`Falha ao identificar a empresa do envio: ${instanceError.message}`);
  if (!instance) throw new Error("Instância do WhatsApp não encontrada.");

  const { data, error } = await (supabaseAdmin as any)
    .from("app_outbound_echo")
    .insert({ company_id: instance.company_id, numero, texto })
    .select("id")
    .single();
  if (error) throw new Error(`Falha ao registrar o envio da plataforma: ${error.message}`);

  // Limpeza eventual, sem rotina agendada: ecos não recebidos não se acumulam.
  void (supabaseAdmin as any)
    .from("app_outbound_echo")
    .delete()
    .eq("company_id", instance.company_id)
    .lt("created_at", new Date(Date.now() - 24 * 60 * 60_000).toISOString())
    .then(() => undefined);

  return data.id as string;
}

export async function protectedOutboundEchoText(texto: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return `protected:${Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export async function discardAppOutboundEcho(id: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await (supabaseAdmin as any).from("app_outbound_echo").delete().eq("id", id);
}

export async function consumeAppOutboundEcho(
  admin: any,
  companyId: string,
  numero: string,
  texto: string,
): Promise<boolean> {
  if (!texto.trim()) return false;
  const protectedText = await protectedOutboundEchoText(texto);
  const { data, error } = await admin
    .from("app_outbound_echo")
    .select("id")
    .eq("company_id", companyId)
    .eq("numero", numero)
    .in("texto", [texto, protectedText])
    .gte("created_at", new Date(Date.now() - 5 * 60_000).toISOString())
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Falha ao identificar o envio da plataforma: ${error.message}`);
  if (!data) return false;
  await admin.from("app_outbound_echo").delete().eq("id", data.id);
  return true;
}
