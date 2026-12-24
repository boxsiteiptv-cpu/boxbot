// @ts-nocheck -- bun:test types are not installed in this project
import { expect, it } from 'bun:test';
import { validateExternalUrl, externalMatches, externalPath, externalSaveSchema } from './external-api';
import { readExternalQuery, assertExternalMaster } from './external-api.server';
const row = { approved: true, url: 'https://api.service.org/clientes', auth_type: 'bearer', header_name: 'X-API-Key', phone_param: 'telefone',
  response_root: 'data', response_phone_path: 'whatsapp', response_fields: [{ label: 'Plano', path: 'plano' }] };
it('só permite endereços HTTPS públicos, sem credenciais ou parâmetros', () => {
  for (const url of ['http://api.service.org', 'https://127.0.0.1', 'https://[::1]', 'https://localhost', 'https://x.internal', 'https://a:b@api.service.org', 'https://api.service.org?key=x']) expect(validateExternalUrl(url)).toBe(false);
  expect(validateExternalUrl(row.url)).toBe(true);
});
it('exige aprovação do Master antes de qualquer acesso externo', async () => {
  let called = false;
  await expect(readExternalQuery({ ...row, approved: false }, 'synthetic', '5511999990000', async () => { called = true; return Response.json({}); })).rejects.toThrow('aprovação');
  expect(called).toBe(false);
  await expect(assertExternalMaster({ rpc: async () => ({ error: null, data: false }) })).rejects.toThrow('Master');
});
it('consulta somente com GET e devolve somente campos escolhidos do WhatsApp correspondente', async () => {
  const reply = await readExternalQuery(row, 'synthetic', '5511999990000', async (url, init) => {
    expect(init.method).toBe('GET'); expect(init.redirect).toBe('manual'); expect('cache' in init).toBe(false);
    expect(new URL(url).searchParams.get('telefone')).toBe('5511999990000');
    return Response.json({ data: [{ whatsapp: '5511988880000', plano: 'Outro' }, { whatsapp: '5511999990000', plano: 'Mensal', secret: 'synthetic' }] });
  });
  expect(reply).toBe('Plano: Mensal');
});
it('não entrega dados de outro número nem de resultado ambíguo', async () => {
  for (const rows of [[{ whatsapp: '5511988880000' }], [{ whatsapp: '5511999990000' }, { whatsapp: '5511999990000' }]]) {
    await expect(readExternalQuery(row, 'synthetic', '5511999990000', async () => Response.json({ data: rows }))).rejects.toThrow('cadastro único');
  }
});
it('recusa respostas grandes sem cortar ou expor corpo de erros', async () => {
  await expect(readExternalQuery(row, 'synthetic', '5511999990000', async () => Response.json({ data: [{ whatsapp: '5511999990000', plano: 'x'.repeat(70000) }] }))).rejects.toThrow('Nada foi cortado');
  await expect(readExternalQuery(row, 'synthetic', '5511999990000', async () => new Response('private-body', { status: 401 }))).rejects.toThrow('HTTP 401');
});
it('termos do administrador acionam a consulta sem mudar prompts', () => {
  expect(externalMatches(['vencimento'], 'Qual é meu vencimento?')).toBe(true);
  expect(externalMatches(['vencimento'], 'Olá')).toBe(false);
  expect(externalPath({ data: { plano: 'Mensal' } }, 'data.plano')).toBe('Mensal');
});
it('não aceita campos de senha ou chave em consultas genéricas', () => {
  expect(externalSaveSchema.safeParse({ companyId: '11111111-1111-4111-8111-111111111111', nome: 'Teste', url: row.url, apiKey: 'synthetic', authType: 'bearer', headerName: 'X-API-Key', terms: ['plano'], phoneParam: 'telefone', responseRoot: 'data', phonePath: 'whatsapp', fields: [{ label: 'Senha', path: 'senha' }] }).success).toBe(false);
});
