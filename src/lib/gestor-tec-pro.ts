import { z } from "zod";

export const gestorCompanySchema = z.object({ companyId: z.string().uuid() });
export const gestorSaveSchema = gestorCompanySchema.extend({
  apiKey: z.string().min(1, "Informe a chave da API.").max(8192, "A chave ultrapassa o limite de 8.192 caracteres; nada foi salvo.")
    .refine((key) => !/\s/.test(key), "A chave não pode conter espaços ou quebras de linha.")
    // A request header only carries visible ASCII; anything else makes the call fail before it is sent.
    .refine((key) => /^[\x21-\x7e]+$/.test(key), "A chave contém caracteres inválidos (acentos, símbolos ou pontinhos de chave oculta). Copie a chave completa no gestor e cole novamente."),
});

export function gestorErrorMessage(status: number): string {
  switch (status) {
    case 400: return "O Gestor Tec Pro recusou o identificador da conexão. Confira com o serviço.";
    case 401: return "A chave não foi aceita pelo Gestor Tec Pro. Gere ou confira a chave em Minha Conta → Integração API.";
    case 402: return "A assinatura da API está inativa ou vencida no Gestor Tec Pro. Regularize-a no gestor.";
    case 403: return "O Gestor Tec Pro recusou o acesso: confira a permissão clientes:read e o limite de dispositivos no gestor.";
    case 429: return "O Gestor Tec Pro atingiu seu limite de consultas. Tente novamente mais tarde.";
    default: return "O Gestor Tec Pro não concluiu a consulta. Tente novamente mais tarde.";
  }
}

export type GestorIntent = "access" | "subscription" | null;
export function gestorIntent(message: string): GestorIntent {
  const text = message.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // App configuration / TV errors must remain with the specialist and its registered media.
  if (/\b(tv|televisao|aplicativo|app|roku|iboplayer|lg|samsung)\b/.test(text)) return null;
  if (/\b(meu|minha|meus|minhas)\s+(usuario|senha|login|acesso|credenciais)\b/.test(text) ||
      /\b(envia|enviar|mande|mandar|passa|passar)\b.*\b(usuario|senha|login|acesso|credenciais)\b/.test(text) ||
      /\b(esqueci|recuperar)\b.*\b(senha|usuario|login)\b/.test(text)) return "access";
  if (/\b(vencimento|vence|vencido|meu plano|minha assinatura|situacao da assinatura|status da assinatura)\b/.test(text)) return "subscription";
  return null;
}

export function verifiedGestorPhone(key: { remoteJid?: unknown; remoteJidAlt?: unknown }): string | null {
  for (const value of [key.remoteJid, key.remoteJidAlt]) {
    if (typeof value !== "string") continue;
    const match = /^(\d{10,15})@(s\.whatsapp\.net|c\.us)$/.exec(value);
    if (match?.[1]) return match[1];
  }
  return null;
}
export function sameGestorPhone(registered: unknown, sender: string): boolean {
  if (typeof registered !== "string" || !/^\d{10,15}$/.test(sender)) return false;
  const digits = registered.replace(/\D/g, "");
  // The gestor stores some Brazilian numbers without the country code (DDD + number only).
  return digits === sender || (/^\d{10,11}$/.test(digits) && `55${digits}` === sender);
}
