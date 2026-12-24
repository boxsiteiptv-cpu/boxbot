import { z } from "zod";

const path = z.string().max(120).regex(/^(?:[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)?$/, "Informe um caminho de campo válido.")
  .refine((value) => !value.split('.').some((part) => ['__proto__', 'prototype', 'constructor'].includes(part)), "Campo inválido.");
export function validateExternalUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443') &&
      !url.search && !url.hash && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) && !/^\d+(\.\d+)+$/.test(host) &&
      !/(^|\.)(localhost|local|internal|test|invalid|example)$/.test(host);
  } catch { return false; }
}
export const externalIdentitySchema = z.object({ companyId: z.string().uuid(), id: z.string().uuid() });
export const externalSaveSchema = z.object({
  companyId: z.string().uuid(), id: z.string().uuid().optional(), nome: z.string().trim().min(1).max(80),
  url: z.string().max(2048).refine(validateExternalUrl, "Use um endereço HTTPS público, sem chave, parâmetros ou dados pessoais na URL."),
  apiKey: z.string().max(8192, "Chave maior que 8.192 caracteres; nada foi cortado.").refine((value) => !/\s/.test(value), "A chave não pode conter espaços.")
    .refine((value) => /^[\x21-\x7e]*$/.test(value), "A chave contém caracteres inválidos (acentos, símbolos ou pontinhos de chave oculta). Copie a chave completa no serviço e cole novamente."),
  authType: z.enum(['bearer', 'header', 'none']), headerName: z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,63}$/)
    .refine((value) => !['host','cookie','set-cookie','content-length','connection','proxy-authorization','x-forwarded-for'].includes(value.toLowerCase()), "Cabeçalho não permitido."),
  terms: z.array(z.string().trim().min(2).max(80)).min(1).max(15),
  phoneParam: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/), responseRoot: path,
  phonePath: path.refine((value) => !!value, "Informe o campo de telefone."),
  fields: z.array(z.object({ label: z.string().trim().min(1).max(60), path: path.refine((value) => !!value, "Informe o campo.") }))
    .min(1).max(10).refine((fields) => fields.every((field) => !/(senha|password|token|secret|api.?key|authorization|credential)/i.test(field.path)), "Acessos e chaves não podem ser expostos por consultas genéricas."),
});
export type ExternalDraft = z.infer<typeof externalSaveSchema>;
export function externalMatches(terms: string[], text: string) {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return terms.some((term) => normalize(text).includes(normalize(term)));
}
export function externalPath(value: unknown, path: string): unknown {
  let current = value;
  for (const part of path ? path.split('.') : []) {
    if (!current || typeof current !== 'object' || !Object.prototype.hasOwnProperty.call(current, part)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function verifiedExternalPhone(key: { remoteJid?: unknown; remoteJidAlt?: unknown }): string | null {
  for (const value of [key.remoteJid, key.remoteJidAlt]) {
    if (typeof value !== "string") continue;
    const match = /^(\d{10,15})@(s\.whatsapp\.net|c\.us)$/.exec(value);
    if (match?.[1]) return match[1];
  }
  return null;
}
export function sameExternalPhone(registered: unknown, sender: string): boolean {
  if (typeof registered !== "string" || !/^\d{10,15}$/.test(sender)) return false;
  const digits = registered.replace(/\D/g, "");
  // External services may store Brazilian numbers without the country code (DDD + number only).
  return digits === sender || (/^\d{10,11}$/.test(digits) && `55${digits}` === sender);
}
