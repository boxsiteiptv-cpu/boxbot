// @ts-nocheck -- bun:test types are not installed in this project
import { expect, it } from 'bun:test';
import { validateExternalUrl, externalMatches, externalConnectionMatches, externalPath, externalSaveSchema } from './external-api';
import { readExternalQuery, authorizeExternalActivation, getExternalWhatsappReply } from './external-api.server';
import { assertExternalTestAccess, testExternalRequest } from './external-api.server';
import { externalTestSchema } from './external-api';
const row = { approved: true, url: 'https://api.service.org/clientes', auth_type: 'bearer', header_name: 'X-API-Key', phone_param: 'telefone',
  response_root: 'data', response_phone_path: 'whatsapp', response_fields: [{ label: 'Plano', path: 'plano' }] };
it('só permite endereços HTTPS públicos, sem credenciais ou parâmetros', () => {
  for (const url of ['http://api.service.org', 'https://127.0.0.1', 'https://[::1]', 'https://localhost', 'https://x.internal', 'https://a:b@api.service.org', 'https://api.service.org?key=x']) expect(validateExternalUrl(url)).toBe(false);
  expect(validateExternalUrl(row.url)).toBe(true);
});
it('exige ativação pela empresa antes da consulta do agente', async () => {
  let called = false;
  await expect(readExternalQuery({ ...row, approved: false }, 'synthetic', '5511999990000', async () => { called = true; return Response.json({}); })).rejects.toThrow('ativada');
  expect(called).toBe(false);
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

import { assertExternalCompanyAccess, encryptExternalKey, decryptExternalKey } from './external-api-credentials.server';
import { verifiedExternalPhone, sameExternalPhone } from './external-api';
it('mantém a chave isolada por empresa e conexão', async () => {
  const stored = await encryptExternalKey('synthetic-key', 'company-a:connection-a', 'synthetic-secret');
  expect(await decryptExternalKey(stored, 'company-a:connection-a', 'synthetic-secret')).toBe('synthetic-key');
  await expect(decryptExternalKey(stored, 'company-b:connection-a', 'synthetic-secret')).rejects.toThrow();
  await expect(decryptExternalKey(stored, 'company-a:connection-b', 'synthetic-secret')).rejects.toThrow();
});
it('autoriza somente administradores da empresa ou Master e recusa falha de permissão', async () => {
  const db = { rpc: async (name, args) => ({ error: null, data: name === 'has_company_role' && args._company_id === 'company-a' }) };
  await expect(assertExternalCompanyAccess(db, 'company-a')).resolves.toBeUndefined();
  await expect(assertExternalCompanyAccess(db, 'company-b')).rejects.toThrow('permissão');
  await expect(assertExternalCompanyAccess({ rpc: async () => ({ error: {}, data: true }) }, 'company-a')).rejects.toThrow('permissão');
});
it('reconhece WhatsApp verificado e números brasileiros sem DDI, sem aceitar outro número', () => {
  expect(verifiedExternalPhone({ remoteJid: '123456789012345@lid', remoteJidAlt: '5511999990000@s.whatsapp.net' })).toBe('5511999990000');
  expect(verifiedExternalPhone({ remoteJid: '123456789012345@lid' })).toBeNull();
  expect(sameExternalPhone('11999990000', '5511999990000')).toBe(true);
  expect(sameExternalPhone('11988880000', '5511999990000')).toBe(false);
});

import { externalFunctionName, externalHeaderSchema } from './external-api';
const draft = { companyId: '11111111-1111-4111-8111-111111111111', nome: 'Consulta', functionName: 'consultar_assinatura', description: 'Consulta por WhatsApp', httpMethod: 'GET', aiInstruction: 'Informe vencimento sem inventar datas.', url: 'https://api.service.org/clientes?telefone={telefone}', apiKey: 'Bearer synthetic-key', authType: 'header', headerName: 'Authorization', terms: ['vencimento'], phoneParam: 'telefone', responseRoot: 'data', phonePath: 'whatsapp', fields: [{ label: 'Plano', path: 'plano' }], parameters: [{ name: 'telefone', type: 'string', description: 'Telefone com DDI', required: true, source: 'phone', value: '' }], extraHeaders: [{ name: 'X-Device-Id', value: 'synthetic-device' }] };
it('converte nome de função e guarda os campos do exemplo sem integração específica', () => {
  expect(externalFunctionName('Consultar Assinatura')).toBe('consultar_assinatura');
  const parsed = externalSaveSchema.parse(draft);
  expect(parsed.functionName).toBe('consultar_assinatura');
  expect(parsed.extraHeaders).toEqual(draft.extraHeaders);
  expect(parsed.parameters).toEqual(draft.parameters);
  expect(parsed.aiInstruction).toBe(draft.aiInstruction);
  expect(externalSaveSchema.safeParse({ ...draft, httpMethod: 'POST' }).success).toBe(false);
});
it('expande URL dinâmica pelo WhatsApp verificado e envia autorização e headers configurados', async () => {
  const reply = await readExternalQuery({ ...row, url: draft.url, auth_type: 'header', header_name: 'Authorization', extra_headers: draft.extraHeaders, parameters: draft.parameters }, draft.apiKey, '5511999990000', async (url, init) => {
    expect(url).toBe('https://api.service.org/clientes?telefone=5511999990000');
    expect(init.headers.Authorization).toBe('Bearer synthetic-key');
    expect(init.headers['X-Device-Id']).toBe('synthetic-device');
    return Response.json({ data: [{ whatsapp: '5511999990000', plano: 'Mensal' }] });
  });
  expect(reply).toBe('Plano: Mensal');
});
it('acrescenta Bearer quando a chave do cabeçalho Authorization é salva sem o prefixo', async () => {
  await readExternalQuery({ ...row, url: draft.url, auth_type: 'header', header_name: 'Authorization', extra_headers: draft.extraHeaders, parameters: draft.parameters }, 'synthetic-key', '5511999990000', async (_url, init) => {
    expect(init.headers.Authorization).toBe('Bearer synthetic-key');
    return Response.json({ data: [{ whatsapp: '5511999990000', plano: 'Mensal' }] });
  });
});
it('mantém o valor cru quando o cabeçalho de autenticação não é Authorization', async () => {
  await readExternalQuery({ ...row, url: draft.url, auth_type: 'header', header_name: 'X-API-Key', extra_headers: draft.extraHeaders, parameters: draft.parameters }, 'synthetic-key', '5511999990000', async (_url, init) => {
    expect(init.headers['X-API-Key']).toBe('synthetic-key');
    return Response.json({ data: [{ whatsapp: '5511999990000', plano: 'Mensal' }] });
  });
});
it('recusa headers secretos ou perigosos, parâmetros duplicados e telefone sem verificação', () => {
  for (const name of ['Authorization', 'Cookie', 'Host', 'X-API-Key']) expect(externalHeaderSchema.safeParse({ name, value: 'synthetic' }).success).toBe(false);
  expect(externalSaveSchema.safeParse({ ...draft, parameters: [draft.parameters[0], draft.parameters[0]] }).success).toBe(false);
  expect(externalSaveSchema.safeParse({ ...draft, parameters: [{ ...draft.parameters[0], source: 'fixed', value: '5511988880000' }] }).success).toBe(false);
  expect(externalSaveSchema.safeParse({ ...draft, url: 'https://api.service.org/clientes?telefone={outro}' }).success).toBe(false);
});
import { buildExternalInstruction, formatExternalReply } from './external-api-instruction.server';
it('usa instrução apenas sobre campos conferidos, sem permitir confirmação de pagamento', async () => {
  const reply = await formatExternalReply('Informe vencimento', 'Vencimento: 2027-01-31', 'qual meu vencimento?', async (system, input) => {
    expect(system).toContain('Informe vencimento'); expect(system).toContain('não confirme pagamentos');
    expect(JSON.parse(input).campos_verificados).toBe('Vencimento: 2027-01-31');
    return 'Seu vencimento é 2027-01-31.';
  });
  expect(reply).toBe('Seu vencimento é 2027-01-31.');
  await expect(formatExternalReply('Informe data', 'Vencimento: 2027-01-31', 'vence?', async () => 'Vence em 2027-02-20')).rejects.toThrow('datas');
  await expect(formatExternalReply('Informe data', 'Plano: Mensal', 'plano?', async () => 'x'.repeat(3501))).rejects.toThrow('integral');
  expect(await formatExternalReply('', 'Plano: Mensal', 'plano?', async () => { throw new Error('não deve chamar IA'); })).toBe('Plano: Mensal');
});

it('testa antes de salvar sem exigir campos ocultos e devolve somente resultado HTTP e JSON', async () => {
  const data = externalTestSchema.parse({ ...draft, terms: [], fields: [], testPhone: '5511999990000' });
  const result = await testExternalRequest(data, data.apiKey, async (url, init) => {
    expect(init.method).toBe('GET'); expect(init.redirect).toBe('manual');
    expect(url).toBe('https://api.service.org/clientes?telefone=5511999990000');
    expect(init.headers.Authorization).toBe('Bearer synthetic-key');
    return Response.json({ data: [{ nome: 'Cliente privado', senha: 'private-password' }] });
  });
  expect(result.status).toBe(200); expect(result.bytes).toBeGreaterThan(0);
  expect(JSON.stringify(result)).not.toContain('Cliente privado');
  expect(JSON.stringify(result)).not.toContain('private-password');
  expect(JSON.stringify(result)).not.toContain('synthetic-key');
  expect(result.message).toContain('Nada foi salvo');
});
it('testes mantêm validação GET, chave, parâmetros, JSON e limite de tamanho', async () => {
  expect(externalTestSchema.safeParse({ ...draft, testPhone: '123' }).success).toBe(false);
  expect(externalTestSchema.safeParse({ ...draft, testPhone: '5511999990000', httpMethod: 'POST' }).success).toBe(false);
  expect(externalTestSchema.safeParse({ ...draft, testPhone: '5511999990000', parameters: [draft.parameters[0], draft.parameters[0]] }).success).toBe(false);
  const data = externalTestSchema.parse({ ...draft, testPhone: '5511999990000' });
  await expect(testExternalRequest(data, '', async () => { throw new Error('não deve chamar'); })).rejects.toThrow('chave');
  await expect(testExternalRequest(data, 'synthetic', async () => new Response('private', { status: 403 }))).rejects.toThrow('HTTP 403');
  await expect(testExternalRequest(data, 'synthetic', async () => new Response('<html>private</html>'))).rejects.toThrow('JSON');
  await expect(testExternalRequest(data, 'synthetic', async () => new Response('oops', { headers: { 'content-type': 'application/json' } }))).rejects.toThrow('JSON inválido');
  await expect(testExternalRequest(data, 'synthetic', async () => Response.json('x'.repeat(70000)))).rejects.toThrow('Nada foi cortado');
});
const testAccessDb = (role, companyId = draft.companyId) => ({
  rpc: async (name, args) => ({ error: null, data: name === 'is_super_admin' ? role === 'master' :
    args._company_id === companyId && args._roles.includes(role) }),
  from: () => { throw new Error('O teste não deve exigir conexão salva nem aprovação.'); },
});
it('responsável testa API nova da própria empresa sem aprovação ou conexão salva', async () => {
  await expect(assertExternalTestAccess(testAccessDb('owner'), draft.companyId)).resolves.toBeUndefined();
});
it('administrador testa API nova da própria empresa sem aprovação ou conexão salva', async () => {
  await expect(assertExternalTestAccess(testAccessDb('admin'), draft.companyId)).resolves.toBeUndefined();
});
it('teste bloqueia equipe comum e acesso a outra empresa, preservando Master', async () => {
  await expect(assertExternalTestAccess(testAccessDb('member'), draft.companyId)).rejects.toThrow('permissão');
  await expect(assertExternalTestAccess(testAccessDb('owner', 'outra-empresa'), draft.companyId)).rejects.toThrow('permissão');
  await expect(assertExternalTestAccess(testAccessDb('master'), draft.companyId)).resolves.toBeUndefined();
});
it('teste liberado não ativa sozinho consulta pelo agente', async () => {
  await expect(assertExternalTestAccess(testAccessDb('admin'), draft.companyId)).resolves.toBeUndefined();
  let called = false;
  await expect(readExternalQuery({ ...row, approved: false }, 'synthetic', '5511999990000', async () => {
    called = true; return Response.json({});
  })).rejects.toThrow('ativada');
  expect(called).toBe(false);
});
it('responsável e administrador ativam uso pelo agente sem Master', async () => {
  for (const role of ['owner', 'admin']) {
    const approved = await authorizeExternalActivation(testAccessDb(role), draft.companyId);
    expect(approved).toBe(true);
    expect(await readExternalQuery({ ...row, approved }, 'synthetic', '5511999990000', async () =>
      Response.json({ data: [{ whatsapp: '5511999990000', plano: 'Mensal' }] }))).toBe('Plano: Mensal');
  }
});
it('ativação bloqueia equipe comum e responsáveis de outra empresa', async () => {
  await expect(authorizeExternalActivation(testAccessDb('member'), draft.companyId)).rejects.toThrow('permissão');
  await expect(authorizeExternalActivation(testAccessDb('owner', 'outra-empresa'), draft.companyId)).rejects.toThrow('permissão');
});
it('salva novas conexões sem exigir termos e campos removidos da tela, preservando configurações existentes', () => {
  const parsed = externalSaveSchema.parse({ ...draft, terms: [], fields: [] });
  expect(parsed.terms).toEqual([]); expect(parsed.fields).toEqual([]);
  expect(externalSaveSchema.parse(draft).terms).toEqual(draft.terms);
  expect(externalSaveSchema.parse(draft).fields).toEqual(draft.fields);
});
it('conexão sem campos não expõe resposta arbitrária ao cliente', async () => {
  await expect(readExternalQuery({ ...row, response_fields: [] }, 'synthetic', '5511999990000', async () => {
    return Response.json({ data: [{ whatsapp: '5511999990000', private: 'private-data', senha: 'private-password' }] });
  })).rejects.toThrow('Não consegui confirmar');
});
const unconfigured = { ...row, nome: 'Consulta de assinatura', function_name: 'consultar_assinatura', description: 'Consulta o cadastro do cliente pelo WhatsApp.', ai_instruction: 'Informe o plano e a data de vencimento, sem inventar datas.', trigger_terms: [], response_fields: [] };
it('reconhece vencimento pela configuração quando faltam termos, preservando regras explícitas', () => {
  expect(externalConnectionMatches(unconfigured, 'Qual meu vencimento ?')).toBe(true);
  expect(externalConnectionMatches(unconfigured, 'Quando vence?')).toBe(true);
  expect(externalConnectionMatches({ ...unconfigured, ai_instruction: 'Nunca revele senha, usuário, acesso ou chaves.' }, 'Esqueci minha senha e usuário')).toBe(false);
  expect(externalConnectionMatches(unconfigured, 'Olá, quero saber qual aplicativo usar na LG')).toBe(false);
  expect(externalConnectionMatches({ ...unconfigured, trigger_terms: ['plano'] }, 'Qual meu vencimento ?')).toBe(false);
});
it('vencimento consulta a API salva sem campos ocultos, sem cair em agente nem enviar dados privados', async () => {
  const chain = { select: () => chain, eq: (_name, id) => { expect(id).toBe(draft.companyId); return chain; }, order: () => chain, limit: async () => ({ data: [unconfigured], error: null }) };
  unconfigured.ai_instruction = '';
  unconfigured.description += ' Consulte o vencimento.';
  let called = false;
  const result = await getExternalWhatsappReply({ from: () => chain }, draft.companyId, { remoteJid: '5511999990000@s.whatsapp.net' }, 'Qual meu vencimento ?', async (url, init) => {
    called = true;
    expect(new URL(url).searchParams.get('telefone')).toBe('5511999990000');
    expect(init.method).toBe('GET');
    return Response.json({ data: [{ whatsapp: '5511999990000', senha: 'private-password', servicos: [{ plano: 'Mensal', vencimento: '2027-01-31', situacao: 'ativo', token: 'private-token' }] }] });
  });
  expect(called).toBe(true);
  expect(result.parts.join(' ')).toContain('Vencimento: 2027-01-31');
  expect(result.parts.join(' ')).not.toMatch(/agente|encaminh|transfer/i);
  expect(JSON.stringify(result)).not.toMatch(/private-password|private-token/);
});
it('erro HTTP da API salva é respondido diretamente sem encaminhamento ou data inventada', async () => {
  const chain = { select: () => chain, eq: () => chain, order: () => chain, limit: async () => ({ data: [unconfigured], error: null }) };
  const result = await getExternalWhatsappReply({ from: () => chain }, draft.companyId, { remoteJid: '5511999990000@s.whatsapp.net' }, 'Qual meu vencimento ?', async () => new Response('private-body', { status: 403 }));
  expect(result.parts.join(' ')).toContain('Não consegui confirmar essa informação agora');
  expect(result.parts.join(' ')).not.toMatch(/HTTP|API|chave|agente|encaminh|transfer|private-body|2027/i);
});
it('leitura automática mantém verificação de WhatsApp e recusa excesso sem cortar', async () => {
  await expect(readExternalQuery({ ...row, response_fields: [] }, '', '5511999990000', async () => Response.json({ data: [{ whatsapp: '5511988880000', vencimento: '2027-01-31' }] }))).rejects.toThrow('cadastro único');
  await expect(readExternalQuery({ ...row, response_fields: [] }, '', '5511999990000', async () => Response.json({ data: [{ whatsapp: '5511999990000', servicos: Array.from({ length: 11 }, () => ({ vencimento: '2027-01-31' })) }] }))).rejects.toThrow('Nada foi cortado');
});

it('recusa informa se veio da API ou da proteção do serviço', async () => {
  await expect(readExternalQuery(row, '', '5511999990000', async () => new Response('<html>blocked</html>', { status: 403, headers: { 'content-type': 'text/html' } }))).rejects.toThrow('proteção do serviço');
  await expect(readExternalQuery(row, '', '5511999990000', async () => Response.json({ erro: {} }, { status: 403 }))).rejects.toThrow('limite de dispositivos');
});
