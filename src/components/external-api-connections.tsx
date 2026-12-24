import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { listExternalConnections, saveExternalConnection, approveExternalConnection, deleteExternalConnection, testExternalConnection } from '@/lib/external-api.functions';
import { externalSaveSchema, externalTestSchema, externalFunctionName, externalParameterSchema, externalHeaderSchema, type ExternalDraft } from '@/lib/external-api';

const empty = (companyId: string): ExternalDraft => ({ companyId, nome: '', url: '', apiKey: '', authType: 'bearer', headerName: 'X-API-Key',
  functionName: '', description: '', httpMethod: 'GET', aiInstruction: '', extraHeaders: [], parameters: [{ name: 'telefone', type: 'string', description: 'WhatsApp do cliente com DDI e DDD, apenas dígitos', required: true, source: 'phone', value: '' }], terms: [], phoneParam: 'telefone', responseRoot: 'data', phonePath: 'whatsapp', fields: [] });
const err = (error: unknown) => {
  if (!(error instanceof Error)) return "Não foi possível concluir.";
  // A refused field arrives as a list of issues; show the first reason instead of the raw list.
  try { const issues: unknown = JSON.parse(error.message); if (Array.isArray(issues) && typeof issues[0]?.message === "string") return issues[0].message as string; } catch { /* plain message */ }
  return error.message;
};

export function ExternalApiConnections({ companyId }: { companyId: string; isMaster: boolean }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ExternalDraft>(() => empty(companyId));
  const [termsText, setTermsText] = useState('');
  const [fieldsText, setFieldsText] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [confirmation, setConfirmation] = useState<{ id: string; url: string; action: 'approve' | 'delete' } | null>(null);
  const queryClient = useQueryClient();
  const listFn = useServerFn(listExternalConnections);
  const saveFn = useServerFn(saveExternalConnection);
  const approveFn = useServerFn(approveExternalConnection);
  const deleteFn = useServerFn(deleteExternalConnection);
  const testFn = useServerFn(testExternalConnection);
  const test = useMutation({ mutationFn: async () => {
    const parsed = externalTestSchema.safeParse({ ...draft, testPhone });
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Confira os dados para teste.');
    return testFn({ data: parsed.data });
  } });
  const queryKey = ['external-api-connections', companyId];
  const query = useQuery({ queryKey, queryFn: () => listFn({ data: { companyId } }), retry: false });
  const invalidate = () => queryClient.invalidateQueries({ queryKey });
  const save = useMutation({ mutationFn: async () => {
    const fields = fieldsText.split('\n').filter((line) => line.trim()).map((line) => {
      const index = line.indexOf('=');
      return { label: line.slice(0, index).trim(), path: index >= 0 ? line.slice(index + 1).trim() : '' };
    });
    const parsed = externalSaveSchema.safeParse({ ...draft, terms: termsText.split(',').map((term) => term.trim()).filter(Boolean), fields });
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Confira os campos.');
    return saveFn({ data: parsed.data });
  }, onSuccess: async () => { const ready = draft.terms.length > 0 && draft.fields.length > 0; setDraft(empty(companyId)); setOpen(false); toast.success(ready ? 'Consulta salva e ativada para uso pelo agente.' : 'Conexão salva. As regras e os campos do atendimento ainda precisam ser configurados para uso pelo agente.'); await invalidate(); }, onError: (error) => toast.error(err(error)) });
  const confirm = useMutation({ mutationFn: async () => {
    if (!confirmation) return;
    const data = { companyId, id: confirmation.id, url: confirmation.url };
    return confirmation.action === 'approve' ? approveFn({ data }) : deleteFn({ data });
  }, onSuccess: async () => { setConfirmation(null); await invalidate(); }, onError: (error) => toast.error(err(error)) });
  function add() { setDraft(empty(companyId)); setTermsText(''); setFieldsText(''); setTestPhone(''); test.reset(); setOpen(true); }
  return <div className="space-y-4">
    <Card className="p-5 space-y-3"><h2 className="font-semibold">APIs externas</h2>
      <p className="text-sm text-muted-foreground">Qualquer empresa pode cadastrar sua própria API REST de consulta. Informe o endereço HTTPS e a chave do serviço, sem compartilhar com outras empresas.</p>
      <p className="text-xs text-muted-foreground">Somente consultas GET em JSON. O agente usa o WhatsApp de quem escreveu para buscar um cadastro e mostrar apenas os campos escolhidos. Não cadastra, edita ou confirma pagamentos. APIs com OAuth, SOAP, múltiplos passos ou formatos diferentes exigem adaptação.</p>
      <Button onClick={add}>Adicionar API externa</Button>
    </Card>
    {query.isPending ? <p role="status">Carregando consultas externas…</p> : query.isError ? <div role="alert"><p>{err(query.error)}</p><Button variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button></div> :
      query.data?.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma API externa cadastrada nesta empresa.</p> : query.data?.map((row) => <Card key={row.id} className="p-4 space-y-2">
        <div className="flex flex-wrap justify-between gap-2"><strong>{row.nome}</strong><span className="text-xs text-muted-foreground">{!row.trigger_terms.length || !(row.response_fields as unknown as ExternalDraft['fields']).length ? 'Conexão salva — atendimento não configurado' : row.approved ? 'Consulta ativa' : 'Aguardando ativação da empresa'}</span></div>
        <p className="text-xs break-all text-muted-foreground">{row.url}</p><p className="text-sm">Quando consultar: {row.trigger_terms.join(', ')}</p>
        <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => {
          setTestPhone(''); test.reset();
          setDraft({ companyId, id: row.id, nome: row.nome, url: row.url, apiKey: '', authType: row.auth_type as ExternalDraft['authType'], headerName: row.header_name,
            terms: row.trigger_terms, phoneParam: row.phone_param, responseRoot: row.response_root, phonePath: row.response_phone_path,
            functionName: row.function_name, description: row.description, httpMethod: 'GET', aiInstruction: row.ai_instruction, parameters: externalParameterSchema.array().parse(row.parameters), extraHeaders: externalHeaderSchema.array().parse(row.extra_headers), fields: row.response_fields as unknown as ExternalDraft['fields'] });
          setTermsText(row.trigger_terms.join(', ')); setFieldsText((row.response_fields as unknown as ExternalDraft['fields']).map((field) => `${field.label}=${field.path}`).join('\n')); setOpen(true);
        }}>Editar consulta</Button>
        {!row.approved && <Button size="sm" onClick={() => setConfirmation({ id: row.id, url: row.url, action: 'approve' })}>Ativar consulta</Button>}
        <Button size="sm" variant="outline" onClick={() => setConfirmation({ id: row.id, url: row.url, action: 'delete' })}>Excluir consulta</Button></div>
      </Card>)}
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); if (!value) setDraft(empty(companyId)); }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{draft.id ? 'Editar API externa' : 'Adicionar API externa'}</DialogTitle>
      <DialogDescription>A chave sozinha não informa onde consultar. Use os dados da documentação do serviço. Ao salvar, você autoriza o agente a enviar a chave e o WhatsApp do cliente somente a esse endereço, sem aprovação do Master.</DialogDescription></DialogHeader>
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <div><Label htmlFor="external-name">Nome da conexão</Label><Input id="external-name" value={draft.nome} onChange={(e) => setDraft({ ...draft, nome: e.target.value })} /></div>
        <div><Label htmlFor="external-function">Nome da Função</Label><Input id="external-function" required value={draft.functionName} onChange={(e) => setDraft({ ...draft, functionName: externalFunctionName(e.target.value) })} /><p className="text-xs text-muted-foreground">Convertido para snake_case.</p></div>
        <div><Label htmlFor="external-method">Método HTTP</Label><Input id="external-method" value="GET" readOnly /><p className="text-xs text-muted-foreground">Somente consulta; não altera dados no serviço.</p></div>
        <div><Label htmlFor="external-description">Descrição</Label><Textarea id="external-description" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>
        <div><Label htmlFor="external-url">URL da API</Label><Input id="external-url" type="url" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} /><p className="text-xs text-muted-foreground">Use {'{telefone}'} para o WhatsApp verificado, por exemplo: https://api.seuservico.com/clientes?telefone={'{telefone}'}. Sem chave na URL.</p></div>
        <section className="space-y-3"><h3 className="font-medium">Parâmetros</h3>{draft.parameters.map((parameter, index) => <Card className="p-3 space-y-2" key={index}>
          <Label htmlFor={`parameter-name-${index}`}>Nome do parâmetro {index + 1}</Label><Input id={`parameter-name-${index}`} value={parameter.name} onChange={(e) => setDraft({ ...draft, parameters: draft.parameters.map((p, i) => i === index ? { ...p, name: e.target.value } : p) })} />
          <Select value={parameter.type} onValueChange={(value) => setDraft({ ...draft, parameters: draft.parameters.map((p, i) => i === index ? { ...p, type: value as typeof p.type } : p) })}><SelectTrigger aria-label={`Tipo do parâmetro ${index + 1}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="string">string</SelectItem><SelectItem value="number">number</SelectItem><SelectItem value="boolean">boolean</SelectItem></SelectContent></Select>
          <Label htmlFor={`parameter-description-${index}`}>Descrição do parâmetro {index + 1}</Label><Input id={`parameter-description-${index}`} value={parameter.description} onChange={(e) => setDraft({ ...draft, parameters: draft.parameters.map((p, i) => i === index ? { ...p, description: e.target.value } : p) })} />
          <Select value={parameter.source} onValueChange={(value) => setDraft({ ...draft, parameters: draft.parameters.map((p, i) => i === index ? { ...p, source: value as typeof p.source } : p) })}><SelectTrigger aria-label={`Origem do parâmetro ${index + 1}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="phone">WhatsApp verificado do cliente</SelectItem><SelectItem value="fixed">Valor fixo da configuração</SelectItem></SelectContent></Select>
          {parameter.source === 'fixed' && <><Label htmlFor={`parameter-value-${index}`}>Valor do parâmetro {index + 1}</Label><Input id={`parameter-value-${index}`} value={parameter.value} onChange={(e) => setDraft({ ...draft, parameters: draft.parameters.map((p, i) => i === index ? { ...p, value: e.target.value } : p) })} /></>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={parameter.required} onChange={(e) => setDraft({ ...draft, parameters: draft.parameters.map((p, i) => i === index ? { ...p, required: e.target.checked } : p) })} />Obrigatório — parâmetro {index + 1}</label>
          <Button type="button" variant="outline" onClick={() => setDraft({ ...draft, parameters: draft.parameters.filter((_, i) => i !== index) })}>Remover parâmetro {index + 1}</Button>
        </Card>)}<Button type="button" variant="outline" disabled={draft.parameters.length >= 10} onClick={() => setDraft({ ...draft, parameters: [...draft.parameters, { name: '', type: 'string', description: '', required: false, source: 'fixed', value: '' }] })}>+ Parâmetro</Button><p className="text-xs text-muted-foreground">O telefone sempre vem do WhatsApp verificado, nunca de um número escrito na mensagem. Outros parâmetros usam valores fixos, sem chaves ou dados pessoais.</p></section>
        <section className="space-y-3"><h3 className="font-medium">Authorization</h3>
          <Label>Tipo</Label><Select value={draft.authType} onValueChange={(value) => setDraft({ ...draft, authType: value as ExternalDraft['authType'] })}><SelectTrigger aria-label="Tipo de autenticação"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="bearer">Bearer (Authorization)</SelectItem><SelectItem value="header">API Key</SelectItem><SelectItem value="none">Sem chave</SelectItem></SelectContent></Select>
          {draft.authType !== 'none' && <><Label htmlFor="external-header">Nome da chave</Label><Input id="external-header" value={draft.authType === 'bearer' ? 'Authorization' : draft.headerName} readOnly={draft.authType === 'bearer'} onChange={(e) => setDraft({ ...draft, headerName: e.target.value })} />
          <Label htmlFor="external-key">Valor da chave</Label><Input id="external-key" type="password" autoComplete="new-password" value={draft.apiKey} onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })} placeholder={draft.id ? 'Deixe vazio para manter a chave atual' : ''} /><p className="text-xs text-muted-foreground">Cifrada e nunca exibida novamente. Para API Key em Authorization, informe o valor completo, incluindo Bearer quando exigido.</p><Label htmlFor="external-send-in">Enviar em</Label><Input id="external-send-in" value="Header" readOnly /></>}
        </section>
        <section className="space-y-3"><h3 className="font-medium">Headers</h3>{draft.extraHeaders.map((header, index) => <Card key={index} className="p-3 space-y-2"><Label htmlFor={`header-name-${index}`}>Nome do header {index + 1}</Label><Input id={`header-name-${index}`} value={header.name} onChange={(e) => setDraft({ ...draft, extraHeaders: draft.extraHeaders.map((h, i) => i === index ? { ...h, name: e.target.value } : h) })} /><Label htmlFor={`header-value-${index}`}>Valor do header {index + 1}</Label><Input id={`header-value-${index}`} value={header.value} onChange={(e) => setDraft({ ...draft, extraHeaders: draft.extraHeaders.map((h, i) => i === index ? { ...h, value: e.target.value } : h) })} /><Button type="button" variant="outline" onClick={() => setDraft({ ...draft, extraHeaders: draft.extraHeaders.filter((_, i) => i !== index) })}>Remover header {index + 1}</Button></Card>)}<Button type="button" variant="outline" disabled={draft.extraHeaders.length >= 10} onClick={() => setDraft({ ...draft, extraHeaders: [...draft.extraHeaders, { name: '', value: '' }] })}>+ Header</Button><p className="text-xs text-muted-foreground">Somente valores não secretos, como X-Device-Id. Coloque chaves apenas em Authorization.</p></section>
        <div><Label htmlFor="external-instruction">Instrução para IA</Label><Textarea id="external-instruction" value={draft.aiInstruction} onChange={(e) => setDraft({ ...draft, aiInstruction: e.target.value })} /><p className="text-xs text-muted-foreground">Orienta a resposta usando somente campos conferidos. Não altera dados, libera conteúdo ou confirma pagamentos. Se vazia, envia diretamente os campos selecionados.</p></div>
        <p className="text-xs text-muted-foreground">Até 20 consultas por empresa. Resposta até 64 KB e envio até 3.500 caracteres; valores maiores são recusados, nunca cortados.</p>
        <section className="space-y-2 rounded-lg border p-3"><h3 className="font-medium">Teste antes de salvar</h3>
          <Label htmlFor="external-test-phone">WhatsApp para teste</Label><Input id="external-test-phone" inputMode="numeric" value={testPhone} onChange={(e) => { setTestPhone(e.target.value); test.reset(); }} placeholder="DDI + DDD + número, somente dígitos" />
          <p className="text-xs text-muted-foreground">Ao testar, você autoriza enviar este número e a chave ao endereço informado. O teste faz somente GET, não salva, não envia mensagens e não mostra dados de clientes. Responsáveis e administradores podem testar e ativar a API da própria empresa, sem aprovação do Master.</p>
          <Button type="button" variant="outline" disabled={test.isPending || save.isPending} onClick={() => test.mutate()}>{test.isPending ? 'Testando consulta…' : 'Testar consulta'}</Button>
          {test.isPending && <p role="status" className="text-sm">Aguardando a resposta da API…</p>}
          {test.isError && <p role="alert" className="text-sm text-destructive">{err(test.error)}</p>}
          {test.isSuccess && <p role="status" className="text-sm">Resultado do último teste: {test.data.message}</p>}
        </section>
        <DialogFooter><Button type="button" variant="outline" onClick={() => { setDraft(empty(companyId)); setOpen(false); }}>Cancelar</Button><Button type="submit" disabled={save.isPending || test.isPending}>Salvar consulta</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
    <Dialog open={!!confirmation} onOpenChange={(value) => { if (!value) setConfirmation(null); }}><DialogContent><DialogHeader><DialogTitle>{confirmation?.action === 'approve' ? 'Ativar esta consulta?' : 'Excluir esta consulta?'}</DialogTitle><DialogDescription>{confirmation?.action === 'approve' ? 'Ative somente serviços públicos e confiáveis. Você autoriza o agente a enviar a chave desta empresa e o WhatsApp do cliente a este endereço, nunca a redirecionamentos.' : 'Somente esta consulta da empresa aberta será removida.'}</DialogDescription></DialogHeader><p className="break-all text-sm">{confirmation?.url}</p><DialogFooter><Button variant="outline" onClick={() => setConfirmation(null)}>Cancelar</Button><Button disabled={confirm.isPending} onClick={() => confirm.mutate()}>Confirmar</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
