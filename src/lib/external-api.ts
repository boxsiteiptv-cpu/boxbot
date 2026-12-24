import { z } from "zod";

const path = z.string().max(120).regex(/^(?:[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)?$/, "Informe um caminho de campo válido.")
  .refine((value) => !value.split('.').some((part) => ['__proto__', 'prototype', 'constructor'].includes(part)), "Campo inválido.");
export function validateExternalUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443') &&
      (!url.search || [...url.searchParams].every(([key, value]) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && /^\{[A-Za-z_][A-Za-z0-9_]*\}$/.test(value))) && !url.hash && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) && !/^\d+(\.\d+)+$/.test(host) &&
      !/(^|\.)(localhost|local|internal|test|invalid|example)$/.test(host);
  } catch { return false; }
}
export const externalHeaderSchema = z.object({
  name: z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,63}$/).refine((name) => !/^(host|cookie|set-cookie|content-length|connection|proxy-authorization|authorization|x-forwarded-for)$/i.test(name) && !/(key|token|secret|password|credential)/i.test(name), "Use autenticação para chaves; este cabeçalho não é permitido."),
  value: z.string().min(1).max(512).regex(/^[\x20-\x7e]+$/, "Cabeçalho inválido."),
});
export const externalParameterSchema = z.object({ name: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/), type: z.enum(['string', 'number', 'boolean']), description: z.string().max(500), required: z.boolean(), source: z.enum(['phone', 'fixed']), value: z.string().max(200).default('') });
export function externalFunctionName(value: string) { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); }
export const externalIdentitySchema = z.object({ companyId: z.string().uuid(), id: z.string().uuid() });
export const externalSaveSchema = z.object({
  companyId: z.string().uuid(), id: z.string().uuid().optional(), nome: z.string().trim().min(1).max(80),
  functionName: z.string().max(80).regex(/^(?:[a-z][a-z0-9]*(?:_[a-z0-9]+)*)?$/, 'Use um nome de função em snake_case.').default(''),
  description: z.string().max(2000).default(''), httpMethod: z.literal('GET').default('GET'),
  parameters: z.array(externalParameterSchema).max(10).default([]), extraHeaders: z.array(externalHeaderSchema).max(10).default([]),
  aiInstruction: z.string().max(6000).default(''),
  url: z.string().max(2048).refine(validateExternalUrl, "Use HTTPS público e somente parâmetros dinâmicos como {telefone}, sem chaves ou dados pessoais."),
  apiKey: z.string().max(8192, "Chave maior que 8.192 caracteres; nada foi cortado.").refine((value) => !/[\r\n]/.test(value), "A chave não pode conter quebras de linha.")
    .refine((value) => /^[\x20-\x7e]*$/.test(value), "A chave contém caracteres inválidos (acentos, símbolos ou pontinhos de chave oculta). Copie a chave completa no serviço e cole novamente."),
  authType: z.enum(['bearer', 'header', 'none']), headerName: z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,63}$/)
    .refine((value) => !['host','cookie','set-cookie','content-length','connection','proxy-authorization','x-forwarded-for'].includes(value.toLowerCase()), "Cabeçalho não permitido."),
  terms: z.array(z.string().trim().min(2).max(80)).max(15).default([]),
  phoneParam: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/), responseRoot: path,
  phonePath: path.refine((value) => !!value, "Informe o campo de telefone."),
  fields: z.array(z.object({ label: z.string().trim().min(1).max(60), path: path.refine((value) => !!value, "Informe o campo.") }))
    .max(10).refine((fields) => fields.every((field) => !/(senha|password|token|secret|api.?key|authorization|credential)/i.test(field.path)), "Acessos e chaves não podem ser expostos por consultas genéricas.").default([]),
 }).superRefine((data, ctx) => {
  const names = data.parameters.map(p => p.name);
  if (new Set(names).size !== names.length) ctx.addIssue({ code: 'custom', message: 'Parâmetros repetidos.' });
  if (data.parameters.length && !data.parameters.some(p => p.source === 'phone' && p.name === data.phoneParam && p.type === 'string' && p.required)) ctx.addIssue({ code: 'custom', message: 'Inclua o parâmetro obrigatório de WhatsApp, tipo string, com origem WhatsApp verificado.' });
  for (const p of data.parameters) if (p.source === 'fixed' && ((p.required && !p.value) || (p.value && p.type === 'number' && !Number.isFinite(Number(p.value))) || (p.value && p.type === 'boolean' && !['true','false'].includes(p.value)))) ctx.addIssue({ code: 'custom', message: 'Confira o valor fixo e o tipo do parâmetro.' });
  for (const name of [...data.url.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map(m => m[1])) if (name !== data.phoneParam && !names.includes(name!)) ctx.addIssue({ code: 'custom', message: 'Cadastre todos os parâmetros usados na URL.' });
  if (new Set(data.extraHeaders.map(h => h.name.toLowerCase())).size !== data.extraHeaders.length || data.extraHeaders.some(h => h.name.toLowerCase() === data.headerName.toLowerCase() && data.authType !== 'none')) ctx.addIssue({ code: 'custom', message: 'Cabeçalho repetido ou reservado para autenticação.' });
});
export type ExternalDraft = z.infer<typeof externalSaveSchema>;
export const externalTestSchema = externalSaveSchema.innerType().pick({
  companyId: true, id: true, url: true, apiKey: true, authType: true, headerName: true,
  httpMethod: true, parameters: true, extraHeaders: true,
}).extend({ testPhone: z.string().trim().regex(/^\d{10,15}$/, 'Informe o WhatsApp para teste com DDI e DDD, somente dígitos.') })
  .superRefine((data, ctx) => {
    const phoneParam = data.parameters.find((p) => p.source === 'phone')?.name ?? 'telefone';
    const checked = externalSaveSchema.safeParse({ ...data, nome: 'Teste', terms: ['teste'], phoneParam,
      responseRoot: '', phonePath: 'whatsapp', fields: [{ label: 'Teste', path: 'whatsapp' }] });
    if (!checked.success) for (const issue of checked.error.issues) ctx.addIssue(issue);
  });
export type ExternalTestDraft = z.infer<typeof externalTestSchema>;
export function externalMatches(terms: string[], text: string) {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return terms.some((term) => normalize(text).includes(normalize(term)));
}
/** Existing explicit rules win; metadata only prevents unconfigured queries falling through silently. */
export function externalConnectionMatches(connection: { trigger_terms: string[]; nome: string; function_name: string; description: string; ai_instruction: string }, text: string) {
  if (connection.trigger_terms.length) return externalMatches(connection.trigger_terms, text);
  const ignored = new Set('qual quando quanto quais como quero saber consulta consultar cliente clientes cadastro dados informacao informacoes informe informar responda responder somente confirmado confirmados verificado verificados disponivel disponiveis preciso gostaria pode poderia minha minhas meu meus tenho estou agora sobre para pelo pela conta contas whatsapp telefone numero nunca senha senhas chave chaves usuario usuarios acesso acessos token tokens secret password credential conteudo pagamento pagamentos revelar revele invente inventar confirmar'.split(' '));
  const tokens = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length >= 5 && !ignored.has(word));
  const configured = new Set(tokens([connection.nome, connection.function_name, connection.description, connection.ai_instruction].join(' ')));
  if (configured.has('vencimento')) for (const word of ['vence', 'vencer', 'vencido', 'vencida']) configured.add(word);
  return tokens(text).some((word) => configured.has(word));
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
