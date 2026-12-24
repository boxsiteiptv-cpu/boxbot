import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function assertExternalCompanyAccess(db: SupabaseClient<Database>, companyId: string) {
  const [master, company] = await Promise.all([
    db.rpc("is_super_admin"),
    db.rpc("has_company_role", { _company_id: companyId, _roles: ["owner", "admin"] }),
  ]);
  if (master.error || company.error || (!master.data && !company.data)) {
    throw new Error("Você não tem permissão para configurar a conexão desta empresa.");
  }
}

async function encryptionKey(secret: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

function encode(bytes: Uint8Array) { return btoa(String.fromCharCode(...bytes)); }
function decode(value: string) { return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)); }

export async function encryptExternalKey(value: string, companyId: string, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(companyId) },
    await encryptionKey(secret), new TextEncoder().encode(value));
  return `v1.${encode(iv)}.${encode(new Uint8Array(encrypted))}`;
}

export async function decryptExternalKey(value: string, companyId: string, secret: string) {
  const [version, iv, encrypted] = value.split(".");
  if (version !== "v1" || !iv || !encrypted) throw new Error("Conexão inválida. Cadastre novamente a chave.");
  try {
    const decoded = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(iv), additionalData: new TextEncoder().encode(companyId) },
      await encryptionKey(secret), decode(encrypted));
    return new TextDecoder().decode(decoded);
  } catch {
    throw new Error("Não foi possível abrir a conexão. Cadastre novamente a chave.");
  }
}

