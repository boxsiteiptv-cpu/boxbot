import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { externalIdentitySchema, externalSaveSchema, externalTestSchema } from './external-api';

export const testExternalConnection = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => externalTestSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assertExternalTestAccess, testExternalRequest, externalEncryptionSecret } = await import('./external-api.server');
    await assertExternalTestAccess(context.supabase, data.companyId);
    let apiKey = data.apiKey;
    if (!apiKey && data.id && data.authType !== 'none') {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const { data: existing, error } = await supabaseAdmin.from('external_api_connections')
        .select('key_ciphertext').eq('id', data.id).eq('company_id', data.companyId).eq('url', data.url).single();
      if (error || !existing) throw new Error('Informe a chave novamente para testar um endereço diferente.');
      if (existing.key_ciphertext) {
        const { decryptExternalKey } = await import('./external-api-credentials.server');
        apiKey = await decryptExternalKey(existing.key_ciphertext, `${data.companyId}:${data.id}`, externalEncryptionSecret());
      }
    }
    return testExternalRequest(data, apiKey);
  });

export const listExternalConnections = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { assertExternalCompanyAccess } = await import('./external-api-credentials.server');
    await assertExternalCompanyAccess(context.supabase, data.companyId);
    const { data: rows, error } = await context.supabase.from('external_api_connections')
      .select('id,company_id,nome,url,auth_type,header_name,trigger_terms,phone_param,response_root,response_phone_path,response_fields,function_name,description,http_method,parameters,extra_headers,ai_instruction,approved,created_at,updated_at')
      .eq('company_id', data.companyId).order('created_at', { ascending: false }).limit(20);
    if (error) throw new Error('Não foi possível carregar as conexões externas.');
    return rows ?? [];
  });
export const saveExternalConnection = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => externalSaveSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { encryptExternalKey } = await import('./external-api-credentials.server');
    const { externalEncryptionSecret, authorizeExternalActivation } = await import('./external-api.server');
    const approved = await authorizeExternalActivation(context.supabase, data.companyId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const id = data.id ?? crypto.randomUUID();
    let ciphertext: string | null = null;
    if (data.id) {
      const { data: existing, error } = await supabaseAdmin.from('external_api_connections').select('key_ciphertext')
        .eq('id', id).eq('company_id', data.companyId).single();
      if (error || !existing) throw new Error('Conexão não encontrada nesta empresa.');
      ciphertext = existing.key_ciphertext;
    } else {
      const { count, error } = await supabaseAdmin.from('external_api_connections').select('id', { head: true, count: 'exact' }).eq('company_id', data.companyId);
      if (error || (count ?? 0) >= 20) throw new Error('Não foi possível adicionar: limite de 20 consultas por empresa.');
    }
    if (data.apiKey) ciphertext = await encryptExternalKey(data.apiKey, `${data.companyId}:${id}`, externalEncryptionSecret());
    if (data.authType !== 'none' && !ciphertext) throw new Error('Informe a chave desta conexão.');
    if (data.authType === 'none') ciphertext = null;
    const payload = { id, company_id: data.companyId, nome: data.nome, url: data.url, auth_type: data.authType,
      header_name: data.headerName, key_ciphertext: ciphertext, trigger_terms: data.terms, phone_param: data.phoneParam,
      response_root: data.responseRoot, response_phone_path: data.phonePath, response_fields: data.fields, function_name: data.functionName, description: data.description, http_method: data.httpMethod, parameters: data.parameters, extra_headers: data.extraHeaders, ai_instruction: data.aiInstruction, approved, updated_at: new Date().toISOString() };
    const { error } = data.id ? await supabaseAdmin.from('external_api_connections').update(payload).eq('id', id).eq('company_id', data.companyId)
      : await supabaseAdmin.from('external_api_connections').insert(payload);
    if (error) throw new Error('Não foi possível guardar a conexão.');
    return { ok: true, id };
  });
export const approveExternalConnection = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => externalIdentitySchema.extend({ url: z.string() }).parse(input))
  .handler(async ({ context, data }) => {
    const { authorizeExternalActivation } = await import('./external-api.server');
    const approved = await authorizeExternalActivation(context.supabase, data.companyId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: row, error } = await supabaseAdmin.from('external_api_connections').update({ approved })
      .eq('id', data.id).eq('company_id', data.companyId).eq('url', data.url).select('id').single();
    if (error || !row) throw new Error('O endereço mudou ou a conexão não foi encontrada. Confira novamente.');
    return { ok: true };
  });
export const deleteExternalConnection = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => externalIdentitySchema.parse(input))
  .handler(async ({ context, data }) => {
    const { assertExternalCompanyAccess } = await import('./external-api-credentials.server');
    await assertExternalCompanyAccess(context.supabase, data.companyId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.from('external_api_connections').delete().eq('id', data.id).eq('company_id', data.companyId);
    if (error) throw new Error('Não foi possível excluir a conexão.');
    return { ok: true };
  });
