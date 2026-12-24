import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { gestorErrorMessage } from "./gestor-tec-pro";

const BASE_URL = "https://gestor.gestortecpro.com/api/v1";

export function isGestorCompany(companyId: string, allowedCompanyId = process.env["GESTOR_TEC_PRO_COMPANY_ID"]) {
  return !!allowedCompanyId && companyId === allowedCompanyId;
}

export function assertGestorEnabled(companyId: string) {
  if (!isGestorCompany(companyId)) throw new Error("O Gestor Tec Pro está disponível somente para a empresa Boxbot.");
}

export async function assertGestorAccess(db: SupabaseClient<Database>, companyId: string) {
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

export async function encryptGestorKey(value: string, companyId: string, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(companyId) },
    await encryptionKey(secret), new TextEncoder().encode(value));
  return `v1.${encode(iv)}.${encode(new Uint8Array(encrypted))}`;
}

export async function decryptGestorKey(value: string, companyId: string, secret: string) {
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

export function gestorEncryptionSecret() {
  const secret = process.env["GESTOR_TEC_PRO_ENCRYPTION_SECRET"];
  if (!secret) throw new Error("A proteção da conexão ainda não está disponível. Nenhuma chave foi salva.");
  return secret;
}

/** A refusal that is not JSON comes from the firewall in front of the gestor, not from the API: the key was never checked. */
async function gestorFailure(response: Response): Promise<Error> {
  const type = response.headers.get("content-type") ?? "";
  await response.body?.cancel();
  console.warn("[gestor-tec-pro] refused", response.status, type.split(";")[0]);
  if (!type.includes("json") && (response.status === 403 || response.status === 503)) {
    return new Error("A proteção do site do Gestor Tec Pro bloqueou o servidor da Boxbot antes de conferir a chave. Peça ao suporte do gestor para liberar o acesso à API a partir de servidores externos.");
  }
  return new Error(gestorErrorMessage(response.status));
}

// The published server (workerd) rejects redirect:"error" and the cache option before sending anything;
// redirect:"manual" returns the 3xx itself, which the status check below refuses.
/** Read-only probe; provider bodies and customer credentials never reach logs or the browser. */
export async function probeGestorConnection(apiKey: string, deviceId: string, fetcher: typeof fetch = fetch) {
  let response: Response;
  try {
    response = await fetcher(`${BASE_URL}/clientes?per_page=1`, {
      method: "GET", headers: { Authorization: `Bearer ${apiKey}`, "X-Device-Id": deviceId, Accept: "application/json" },
      signal: AbortSignal.timeout(12000), redirect: "manual",
    });
  } catch (cause) {
    // Reason only: never the key, the address query or a provider body.
    console.warn("[gestor-tec-pro] unreachable", cause instanceof Error ? `${cause.name}: ${cause.message.slice(0, 200)}` : "unknown");
    throw new Error("Não foi possível alcançar o Gestor Tec Pro. Confira a disponibilidade do serviço e tente novamente.");
  }
  if (!response.ok) throw await gestorFailure(response);
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("O Gestor Tec Pro retornou uma resposta incompatível com a documentação."); }
  if (!body || typeof body !== "object" || !("data" in body) || !Array.isArray(body.data)) {
    throw new Error("O Gestor Tec Pro retornou uma resposta incompatível com a documentação.");
  }
  return { ok: true as const, message: "Conexão confirmada com o Gestor Tec Pro. Nenhum cadastro foi alterado." };
}

/** Uses only the sender attested by the verified WhatsApp webhook, never a number from the message or the model. */
export async function lookupGestorReply(
  apiKey: string, deviceId: string, sender: string, intent: "access" | "subscription", fetcher: typeof fetch = fetch,
): Promise<string[]> {
  const { sameGestorPhone } = await import("./gestor-tec-pro");
  if (!/^\d{10,15}$/.test(sender)) return ["Não consegui confirmar seu WhatsApp. Peça ao responsável para conferir seu cadastro no gestor."];
  const read = async (path: string) => {
    let response: Response;
    try {
      response = await fetcher(`${BASE_URL}${path}`, { method: "GET",
        headers: { Authorization: `Bearer ${apiKey}`, "X-Device-Id": deviceId, Accept: "application/json" },
        signal: AbortSignal.timeout(12000), redirect: "manual" });
    } catch { throw new Error("Não consegui consultar o gestor agora. Tente novamente mais tarde ou fale com o responsável."); }
    if (!response.ok) throw await gestorFailure(response);
    try { return await response.json() as unknown; } catch { throw new Error("O gestor retornou dados incompatíveis. Peça ao responsável para conferir o cadastro."); }
  };
  const tooLarge = ["Os dados do cadastro ultrapassam o tamanho permitido para este atendimento. Nada foi cortado nem enviado parcialmente; fale com o responsável."];
  const matches = new Map<number, Record<string, unknown>>();
  for (let page = 1; ; page++) {
    const listing = await read(`/clientes?telefone=${encodeURIComponent(sender)}&per_page=50&page=${page}`);
    if (!listing || typeof listing !== "object" || !("data" in listing) || !Array.isArray(listing.data)) {
      throw new Error("O gestor retornou dados incompatíveis. Peça ao responsável para conferir o cadastro.");
    }
    for (const row of listing.data) {
      if (!row || typeof row !== "object" || !("whatsapp" in row) || !sameGestorPhone(row.whatsapp, sender)) continue;
      const id = "id" in row ? row.id : null;
      if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) throw new Error("O cadastro retornado pelo gestor é inválido.");
      matches.set(id, row as Record<string, unknown>);
      if (matches.size > 10) return tooLarge;
    }
    const meta = "meta" in listing ? listing.meta : null;
    if (meta == null) {
      if (listing.data.length >= 50) throw new Error("Não consegui confirmar todos os cadastros no gestor. Nada foi enviado parcialmente; fale com o responsável.");
      break;
    }
    if (typeof meta !== "object" || !("pagina" in meta) || meta.pagina !== page ||
        !("ultima_pagina" in meta) || typeof meta.ultima_pagina !== "number" ||
        !Number.isSafeInteger(meta.ultima_pagina) || meta.ultima_pagina < page) {
      throw new Error("O gestor retornou paginação incompatível. Nada foi enviado parcialmente; fale com o responsável.");
    }
    if (meta.ultima_pagina > 10) return tooLarge;
    if (page === meta.ultima_pagina) break;
  }
  if (matches.size === 0) return ["Não encontrei um cadastro para este WhatsApp. Fale com o responsável para conferir seus dados. Não envio acessos para outro número."];
  const parts: string[] = [];
  const stringValue = (value: unknown) => typeof value === "string" && value.length > 0 ? value : null;
  for (const id of matches.keys()) {
    const detail = await read(`/clientes/${id}`);
    if (!detail || typeof detail !== "object" || !("whatsapp" in detail) || !sameGestorPhone(detail.whatsapp, sender)) {
      return ["Não consegui confirmar que este cadastro pertence ao seu WhatsApp. Nenhum acesso foi enviado. Fale com o responsável."];
    }
    const label = matches.size > 1 ? `Cadastro ${id}${"nome" in detail && stringValue(detail.nome) ? ` — ${stringValue(detail.nome)}` : ""}\n` : "";
    if (!("servicos" in detail) || !Array.isArray(detail.servicos) || detail.servicos.length === 0) {
      const part = `${label}Seu cadastro foi localizado, mas não há serviços cadastrados. Fale com o responsável.`;
      if (part.length > 3500 || parts.length >= 10) return tooLarge;
      parts.push(part);
      continue;
    }
    for (const service of detail.servicos) {
      if (!service || typeof service !== "object") throw new Error("Há um serviço inválido no gestor. Peça ao responsável para conferir.");
      const plan = stringValue(service.plano) ?? "Não informado";
      const due = stringValue(service.vencimento) ?? "Não informado";
      const status = stringValue(service.situacao) ?? "Não informado";
      let part = `${label}Plano: ${plan}\nVencimento: ${due}\nSituação: ${status}`;
      if (intent === "access") {
        const username = stringValue(service.usuario);
        const password = stringValue(service.senha);
        part += username && password ? `\nUsuário: ${username}\nSenha: ${password}` : "\nAcesso incompleto no gestor. Peça ao responsável para conferir.";
      }
      if (part.length > 3500 || parts.length >= 10) return tooLarge;
      parts.push(part);
    }
  }
  return parts;
}

export async function getGestorWhatsappReply(
  db: SupabaseClient<Database>, companyId: string, key: { remoteJid?: unknown; remoteJidAlt?: unknown }, message: string,
  allowedCompanyId = process.env["GESTOR_TEC_PRO_COMPANY_ID"],
): Promise<{ parts: string[]; target: string | null; access: boolean } | null> {
  if (!isGestorCompany(companyId, allowedCompanyId)) return null;
  const { gestorIntent, verifiedGestorPhone } = await import("./gestor-tec-pro");
  const intent = gestorIntent(message);
  if (!intent) return null;
  const { data: connection, error } = await db.from("gestor_tec_pro_connections")
    .select("key_ciphertext,device_id").eq("company_id", companyId).maybeSingle();
  if (error) throw new Error("Não foi possível consultar a conexão com o gestor.");
  if (!connection) return null;
  const sender = verifiedGestorPhone(key);
  if (!sender) return { parts: ["Não consegui confirmar seu número de WhatsApp para consultar o gestor. Fale com o responsável."], target: null, access: false };
  try {
    const apiKey = await decryptGestorKey(connection.key_ciphertext, companyId, gestorEncryptionSecret());
    const parts = await lookupGestorReply(apiKey, connection.device_id, sender, intent);
    return { parts, target: sender, access: intent === "access" };
  } catch (error) {
    return { parts: [error instanceof Error ? error.message : "Não consegui consultar o gestor agora. Fale com o responsável."], target: sender, access: false };
  }
}
