import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { externalConnectionMatches, externalPath, validateExternalUrl, externalHeaderSchema, externalParameterSchema, type ExternalTestDraft } from './external-api';
import { assertExternalCompanyAccess } from './external-api-credentials.server';
import { decryptExternalKey } from './external-api-credentials.server';
import { sameExternalPhone, verifiedExternalPhone } from './external-api';

type Connection = Database['public']['Tables']['external_api_connections']['Row'];
export function externalEncryptionSecret() {
  const secret = process.env['EXTERNAL_APIS_ENCRYPTION_SECRET'];
  if (!secret) throw new Error('A proteção das conexões ainda não está disponível.');
  return secret;
}
export async function authorizeExternalActivation(db: SupabaseClient<Database>, companyId: string) {
  await assertExternalCompanyAccess(db, companyId);
  return true;
}
type RequestConnection = Pick<Connection, 'approved' | 'url' | 'parameters' | 'phone_param' | 'extra_headers' | 'header_name' | 'auth_type'>;
export async function fetchExternalJson(connection: RequestConnection, apiKey: string, phone: string, fetcher: typeof fetch = fetch) {
  if (!connection.approved) throw new Error('Esta consulta ainda não foi ativada pelo responsável ou administrador da empresa.');
  if (!validateExternalUrl(connection.url) || !/^\d{10,15}$/.test(phone)) throw new Error('Endereço ou WhatsApp inválido.');
  const parameters = externalParameterSchema.array().parse(connection.parameters ?? []);
  const values: Record<string, string> = { [connection.phone_param]: phone };
  for (const parameter of parameters) {
    if (parameter.name === connection.phone_param && parameter.source !== 'phone') throw new Error('O parâmetro de WhatsApp deve usar o remetente verificado.');
    const value = parameter.source === 'phone' ? phone : parameter.value;
    if (parameter.required && !value) throw new Error('Parâmetro obrigatório não configurado.');
    if (value) values[parameter.name] = value;
  }
  const expanded = connection.url.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_match, name: string) => {
    if (!values[name]) throw new Error('Parâmetro da URL não configurado.');
    return encodeURIComponent(values[name]);
  });
  const url = new URL(expanded);
  for (const [name, value] of Object.entries(values)) if (!connection.url.includes(`{${name}}`)) url.searchParams.set(name, value);
  const headers: Record<string, string> = { Accept: 'application/json' };
  for (const header of externalHeaderSchema.array().parse(connection.extra_headers ?? [])) {
    if (header.name.toLowerCase() === connection.header_name.toLowerCase() && connection.auth_type !== 'none') throw new Error('Cabeçalho reservado para autenticação.');
    headers[header.name] = header.value;
  }
  const withBearer = (value: string) => `Bearer ${value.replace(/^Bearer\s+/i, '')}`;
  if (connection.auth_type === 'bearer') headers['Authorization'] = withBearer(apiKey);
  else if (connection.auth_type === 'header') headers[connection.header_name] =
    connection.header_name.toLowerCase() === 'authorization' ? withBearer(apiKey) : apiKey;
  let response: Response;
  try { response = await fetcher(url.toString(), { method: 'GET', headers, redirect: 'manual', signal: AbortSignal.timeout(12000) }); }
  catch (cause) { console.warn('[external-api] unreachable', cause instanceof Error ? `${cause.name}: ${cause.message.slice(0, 200)}` : 'unknown'); throw new Error('Não consegui alcançar a API externa. Confira o endereço e a disponibilidade do serviço.'); }
  if (!response.ok) {
    const isJson = /json/i.test(response.headers.get('content-type') ?? '');
    await response.body?.cancel();
    console.warn('[external-api] refused', response.status, isJson ? 'api' : 'firewall');
    throw new Error(isJson
      ? `A API externa recusou a consulta (HTTP ${response.status}). Confira chave, assinatura, permissões e limite de dispositivos no serviço.`
      : `A proteção do serviço bloqueou a consulta antes de chegar à API (HTTP ${response.status}). A chave não foi avaliada; peça ao serviço a liberação de acessos vindos de servidor.`);
  }
  if (!/application\/(?:[a-z0-9.+-]*\+)?json/i.test(response.headers.get('content-type') ?? '')) throw new Error('A API não retornou JSON. Confira a documentação do serviço.');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('A API retornou uma resposta vazia.');
  let size = 0; const chunks: Uint8Array[] = [];
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    size += value.byteLength;
    if (size > 65536) { await reader.cancel(); throw new Error('A resposta da API ultrapassa 64 KB. Nada foi cortado; configure a consulta para retornar somente este cliente.'); }
    chunks.push(value);
  }
  const buffer = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.byteLength; }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder().decode(buffer)); } catch { throw new Error('A API retornou JSON inválido.'); }
  return { body, status: response.status, bytes: size };
}

export async function assertExternalTestAccess(db: SupabaseClient<Database>, companyId: string) {
  await assertExternalCompanyAccess(db, companyId);
}

/** Only transport metadata leaves this test; never customer data or credentials. */
export async function testExternalRequest(data: ExternalTestDraft, apiKey: string, fetcher: typeof fetch = fetch) {
  if (data.authType !== 'none' && !apiKey) throw new Error('Informe a chave para testar esta consulta.');
  const result = await fetchExternalJson({ approved: true, url: data.url, auth_type: data.authType,
    header_name: data.headerName, phone_param: data.parameters.find((p) => p.source === 'phone')?.name ?? 'telefone',
    parameters: data.parameters, extra_headers: data.extraHeaders }, apiKey, data.testPhone, fetcher);
  return { ok: true, status: result.status, bytes: result.bytes,
    message: `Consulta respondeu com JSON válido (HTTP ${result.status}, ${result.bytes} bytes). Nada foi salvo. Este teste não valida a resposta do agente.` };
}

export async function readExternalQuery(connection: Connection, apiKey: string, phone: string, fetcher: typeof fetch = fetch) {
  const { body } = await fetchExternalJson(connection, apiKey, phone, fetcher);
  const root = externalPath(body, connection.response_root);
  const rows = Array.isArray(root) ? root : root && typeof root === 'object' ? [root] : [];
  const matches = rows.filter((row) => sameExternalPhone(externalPath(row, connection.response_phone_path), phone));
  if (matches.length !== 1) throw new Error('Não encontrei um cadastro único para seu WhatsApp na API externa. Nenhum dado de outro cliente foi enviado.');
  const fields = connection.response_fields as unknown as Array<{ label: string; path: string }>;
  if (!Array.isArray(fields) || !fields.length) return readStandardSubscriptionFields(matches[0]);
  const parts = fields.map((field) => {
    const value = externalPath(matches[0], field.path);
    if (value === undefined || value === null) return `${field.label}: não informado`;
    if (!['string','number','boolean'].includes(typeof value)) throw new Error('Um campo da resposta não é um valor simples. Confira o mapeamento da API.');
    return `${field.label}: ${String(value)}`;
  });
  const reply = parts.join('\n');
  if (reply.length > 3500) throw new Error('A consulta ultrapassa o tamanho de envio. Nada foi cortado; reduza os campos configurados.');
  return reply;
}

/** Restricted informational fields only, after the customer row's WhatsApp was verified. */
export function readStandardSubscriptionFields(customer: unknown) {
  const allowed = [{ label: 'Plano', path: 'plano' }, { label: 'Situação', path: 'situacao' },
    { label: 'Situação', path: 'status' }, { label: 'Vencimento', path: 'vencimento' },
    { label: 'Vencimento', path: 'data_vencimento' }, { label: 'Vencimento', path: 'due_date' }];
  const read = (row: unknown) => allowed.flatMap((field) => {
    const value = externalPath(row, field.path);
    return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? [`${field.label}: ${String(value)}`] : [];
  });
  const parts = read(customer);
  for (const path of ['servicos', 'assinaturas']) {
    const services = externalPath(customer, path);
    if (!Array.isArray(services)) continue;
    if (services.length > 10) throw new Error('A consulta retornou mais de 10 assinaturas. Nada foi cortado; ajuste a consulta no serviço.');
    services.forEach((service, index) => {
      const values = read(service);
      if (values.length) parts.push(`Assinatura ${index + 1}\n${values.join('\n')}`);
    });
  }
  if (!parts.length) throw new Error('A API não retornou plano, situação ou vencimento verificáveis para seu cadastro. Não consegui confirmar essa informação.');
  const reply = parts.join('\n');
  if (reply.length > 3500) throw new Error('A consulta ultrapassa o tamanho de envio. Nada foi cortado; reduza os campos configurados.');
  return reply;
}

const CUSTOMER_UNAVAILABLE = 'Não consegui confirmar essa informação agora. Tente novamente em instantes ou aguarde nosso atendimento.';

/** Caller already verified the WhatsApp token, company, pause, hours and usage controls. */
export async function getExternalWhatsappReply(db: SupabaseClient<Database>, companyId: string, key: { remoteJid?: unknown; remoteJidAlt?: unknown }, text: string, fetcher: typeof fetch = fetch) {
  const { data: rows, error } = await db.from('external_api_connections').select('*').eq('company_id', companyId)
    .order('created_at', { ascending: true }).limit(21);
  if (error) throw new Error('Não foi possível consultar as integrações externas.');
  const matching = (rows ?? []).filter((row) => externalConnectionMatches(row, text));
  if (!matching.length) return null;
  if (matching.length > 1) console.warn('[external-api] more than one connection matches', companyId);
  if (matching.length > 1) return { parts: [CUSTOMER_UNAVAILABLE], target: null, access: false };
  const connection = matching[0]!;
  const phone = verifiedExternalPhone(key);
  if (!phone) return { parts: [CUSTOMER_UNAVAILABLE], target: null, access: false };
  try {
    const apiKey = connection.key_ciphertext ? await decryptExternalKey(connection.key_ciphertext, `${companyId}:${connection.id}`, externalEncryptionSecret()) : '';
    const reply = await readExternalQuery(connection, apiKey, phone, fetcher);
    const { formatExternalReply } = await import('./external-api-instruction.server');
    const formatted = await formatExternalReply(connection.ai_instruction, reply, text);
    const { clientFacingReply } = await import('./ai-prompt');
    return { parts: [clientFacingReply(formatted)], target: phone, access: false };
  } catch (error) {
    // The reason is for the company, never for the customer on WhatsApp.
    console.warn('[external-api] whatsapp reply failed', error instanceof Error ? error.message.slice(0, 200) : 'unknown');
    return { parts: [CUSTOMER_UNAVAILABLE], target: phone, access: false };
  }
}
