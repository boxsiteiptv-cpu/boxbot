import { decryptExternalKey, encryptExternalKey } from "./external-api-credentials.server";
import { pickOpenAiKey } from "./platform-ai-key";

const CONTEXT = "platform:openai";

function secret() {
  const value = process.env["EXTERNAL_APIS_ENCRYPTION_SECRET"];
  if (!value) throw new Error("Proteção de chaves não configurada no servidor.");
  return value;
}

// `admin` é sempre o cliente privilegiado: a tabela não tem políticas para usuários.
export async function readPlatformOpenAiKey(admin: any): Promise<string> {
  const { data, error } = await admin.from("platform_ai_key").select("openai_key_ciphertext").eq("id", true).maybeSingle();
  if (error || !data?.openai_key_ciphertext) return "";
  try {
    return await decryptExternalKey(data.openai_key_ciphertext, CONTEXT, secret());
  } catch {
    console.error("[platform-ai-key] não foi possível abrir a chave da plataforma");
    return "";
  }
}

export async function companyPlatformGptAuthorized(admin: any, companyId: string): Promise<boolean> {
  const { data, error } = await admin.from("company_platform_gpt_access").select("enabled").eq("company_id", companyId).maybeSingle();
  if (error) throw new Error("Não foi possível conferir a autorização do GPT.");
  return data?.enabled === true;
}

/** Nunca devolver a chave ao navegador; sem autorização explícita não há fallback. */
export async function resolveOpenAiKey(admin: any, ownKey: string | null | undefined, companyId: string): Promise<string> {
  const own = pickOpenAiKey(ownKey, "");
  if (own.key) return own.key;
  if (!await companyPlatformGptAuthorized(admin, companyId)) return "";
  return pickOpenAiKey("", await readPlatformOpenAiKey(admin), true).key;
}

export async function platformOpenAiKeyStatus(admin: any) {
  const { data } = await admin.from("platform_ai_key").select("updated_at").eq("id", true).maybeSingle();
  return { configured: Boolean(data), updatedAt: (data?.updated_at as string | undefined) ?? null };
}

export async function savePlatformOpenAiKey(admin: any, key: string, userId: string) {
  const ciphertext = await encryptExternalKey(key.trim(), CONTEXT, secret());
  const { error } = await admin.from("platform_ai_key").upsert({
    id: true, openai_key_ciphertext: ciphertext, updated_by: userId, updated_at: new Date().toISOString(),
  });
  if (error) throw new Error("Não foi possível salvar a chave.");
}

export async function removePlatformOpenAiKey(admin: any) {
  const { error } = await admin.from("platform_ai_key").delete().eq("id", true);
  if (error) throw new Error("Não foi possível remover a chave.");
}
