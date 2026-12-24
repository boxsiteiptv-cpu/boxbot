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
import { listExternalConnections, saveExternalConnection, approveExternalConnection, deleteExternalConnection } from '@/lib/external-api.functions';
import { externalSaveSchema, type ExternalDraft } from '@/lib/external-api';

const empty = (companyId: string): ExternalDraft => ({ companyId, nome: '', url: '', apiKey: '', authType: 'bearer', headerName: 'X-API-Key',
  terms: [], phoneParam: 'telefone', responseRoot: 'data', phonePath: 'whatsapp', fields: [] });
const err = (error: unknown) => {
  if (!(error instanceof Error)) return "Não foi possível concluir.";
  // A refused field arrives as a list of issues; show the first reason instead of the raw list.
  try { const issues: unknown = JSON.parse(error.message); if (Array.isArray(issues) && typeof issues[0]?.message === "string") return issues[0].message as string; } catch { /* plain message */ }
  return error.message;
};

export function ExternalApiConnections({ companyId, isMaster }: { companyId: string; isMaster: boolean }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ExternalDraft>(() => empty(companyId));
  const [termsText, setTermsText] = useState('');
  const [fieldsText, setFieldsText] = useState('');
  const [confirmation, setConfirmation] = useState<{ id: string; url: string; action: 'approve' | 'delete' } | null>(null);
  const queryClient = useQueryClient();
  const listFn = useServerFn(listExternalConnections);
  const saveFn = useServerFn(saveExternalConnection);
  const approveFn = useServerFn(approveExternalConnection);
  const deleteFn = useServerFn(deleteExternalConnection);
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
  }, onSuccess: async () => { setDraft(empty(companyId)); setOpen(false); toast.success('Consulta salva. O endereço aguarda aprovação do Master.'); await invalidate(); }, onError: (error) => toast.error(err(error)) });
  const confirm = useMutation({ mutationFn: async () => {
    if (!confirmation) return;
    const data = { companyId, id: confirmation.id, url: confirmation.url };
    return confirmation.action === 'approve' ? approveFn({ data }) : deleteFn({ data });
  }, onSuccess: async () => { setConfirmation(null); await invalidate(); }, onError: (error) => toast.error(err(error)) });
  function add() { setDraft(empty(companyId)); setTermsText(''); setFieldsText(''); setOpen(true); }
  return <div className="space-y-4">
    <Card className="p-5 space-y-3"><h2 className="font-semibold">Outras APIs externas</h2>
      <p className="text-sm text-muted-foreground">Qualquer empresa pode cadastrar sua própria API REST de consulta. Informe o endereço HTTPS e a chave do serviço, sem compartilhar com outras empresas.</p>
      <p className="text-xs text-muted-foreground">Somente consultas GET em JSON. O agente usa o WhatsApp de quem escreveu para buscar um cadastro e mostrar apenas os campos escolhidos. Não cadastra, edita ou confirma pagamentos. APIs com OAuth, SOAP, múltiplos passos ou formatos diferentes exigem adaptação.</p>
      <Button onClick={add}>Adicionar API externa</Button>
    </Card>
    {query.isPending ? <p role="status">Carregando consultas externas…</p> : query.isError ? <div role="alert"><p>{err(query.error)}</p><Button variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button></div> :
      query.data?.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma API externa cadastrada nesta empresa.</p> : query.data?.map((row) => <Card key={row.id} className="p-4 space-y-2">
        <div className="flex flex-wrap justify-between gap-2"><strong>{row.nome}</strong><span className="text-xs text-muted-foreground">{row.approved ? 'Endereço aprovado' : 'Aguardando aprovação do Master'}</span></div>
        <p className="text-xs break-all text-muted-foreground">{row.url}</p><p className="text-sm">Quando consultar: {row.trigger_terms.join(', ')}</p>
        <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => {
          setDraft({ companyId, id: row.id, nome: row.nome, url: row.url, apiKey: '', authType: row.auth_type as ExternalDraft['authType'], headerName: row.header_name,
            terms: row.trigger_terms, phoneParam: row.phone_param, responseRoot: row.response_root, phonePath: row.response_phone_path,
            fields: row.response_fields as unknown as ExternalDraft['fields'] });
          setTermsText(row.trigger_terms.join(', ')); setFieldsText((row.response_fields as unknown as ExternalDraft['fields']).map((field) => `${field.label}=${field.path}`).join('\n')); setOpen(true);
        }}>Editar consulta</Button>
        {isMaster && !row.approved && <Button size="sm" onClick={() => setConfirmation({ id: row.id, url: row.url, action: 'approve' })}>Aprovar endereço</Button>}
        <Button size="sm" variant="outline" onClick={() => setConfirmation({ id: row.id, url: row.url, action: 'delete' })}>Excluir consulta</Button></div>
      </Card>)}
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); if (!value) setDraft(empty(companyId)); }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{draft.id ? 'Editar API externa' : 'Adicionar API externa'}</DialogTitle>
      <DialogDescription>A chave sozinha não informa onde consultar. Use os dados da documentação do serviço. Ao salvar, você autoriza o envio do WhatsApp do cliente somente a esse endereço, após sua aprovação pelo Master.</DialogDescription></DialogHeader>
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <div><Label htmlFor="external-name">Nome da conexão</Label><Input id="external-name" value={draft.nome} onChange={(e) => setDraft({ ...draft, nome: e.target.value })} /></div>
        <div><Label htmlFor="external-url">Endereço da consulta</Label><Input id="external-url" type="url" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} /><p className="text-xs text-muted-foreground">Endereço completo HTTPS, sem chave ou parâmetros. Novos endereços precisam de aprovação do dono para proteger a plataforma.</p></div>
        <div><Label htmlFor="external-key">Chave da API</Label><Input id="external-key" type="password" autoComplete="new-password" value={draft.apiKey} onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })} placeholder={draft.id ? 'Deixe vazio para manter a chave atual' : ''} /><p className="text-xs text-muted-foreground">Cifrada e nunca exibida novamente. Limite: 8.192 caracteres, sem corte.</p></div>
        <div><Label htmlFor="external-terms">Quando o agente deve consultar</Label><Input id="external-terms" value={termsText} onChange={(e) => setTermsText(e.target.value)} /><p className="text-xs text-muted-foreground">Termos separados por vírgula. Uma pergunta que contenha algum deles dispara a consulta.</p></div>
        <details><summary className="cursor-pointer text-sm font-medium">Formato da API — conforme documentação</summary><div className="space-y-3 mt-3">
          <div><Label>Autenticação</Label><Select value={draft.authType} onValueChange={(value) => setDraft({ ...draft, authType: value as ExternalDraft['authType'] })}><SelectTrigger aria-label="Autenticação da API"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="bearer">Bearer (Authorization)</SelectItem><SelectItem value="header">Chave em outro cabeçalho</SelectItem><SelectItem value="none">Sem chave</SelectItem></SelectContent></Select></div>
          {draft.authType === 'header' && <div><Label htmlFor="external-header">Nome do cabeçalho</Label><Input id="external-header" value={draft.headerName} onChange={(e) => setDraft({ ...draft, headerName: e.target.value })} /></div>}
          <div><Label htmlFor="external-param">Parâmetro de busca pelo WhatsApp</Label><Input id="external-param" value={draft.phoneParam} onChange={(e) => setDraft({ ...draft, phoneParam: e.target.value })} /></div>
          <div><Label htmlFor="external-root">Campo da resposta com o cadastro</Label><Input id="external-root" value={draft.responseRoot} onChange={(e) => setDraft({ ...draft, responseRoot: e.target.value })} /><p className="text-xs text-muted-foreground">Vazio quando o cadastro está na raiz da resposta.</p></div>
          <div><Label htmlFor="external-phone">Campo do WhatsApp na resposta</Label><Input id="external-phone" value={draft.phonePath} onChange={(e) => setDraft({ ...draft, phonePath: e.target.value })} /><p className="text-xs text-muted-foreground">O número precisa corresponder ao cliente que escreveu; sem isso, nenhum dado é enviado.</p></div>
        </div></details>
        <div><Label htmlFor="external-fields">Campos que o agente pode responder</Label><Textarea id="external-fields" value={fieldsText} onChange={(e) => setFieldsText(e.target.value)} /><p className="text-xs text-muted-foreground">Uma linha por campo: título=campo.da.resposta. Use somente os campos da documentação. Não inclua senhas ou chaves.</p></div>
        <p className="text-xs text-muted-foreground">Até 20 consultas por empresa. Resposta até 64 KB e envio até 3.500 caracteres; valores maiores são recusados, nunca cortados.</p>
        <DialogFooter><Button type="button" variant="outline" onClick={() => { setDraft(empty(companyId)); setOpen(false); }}>Cancelar</Button><Button type="submit" disabled={save.isPending}>Salvar consulta</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
    <Dialog open={!!confirmation} onOpenChange={(value) => { if (!value) setConfirmation(null); }}><DialogContent><DialogHeader><DialogTitle>{confirmation?.action === 'approve' ? 'Aprovar este endereço?' : 'Excluir esta consulta?'}</DialogTitle><DialogDescription>{confirmation?.action === 'approve' ? 'Aprove somente serviços públicos e confiáveis. A chave desta empresa e o WhatsApp do cliente serão enviados a este endereço, nunca a redirecionamentos.' : 'Somente esta consulta da empresa aberta será removida.'}</DialogDescription></DialogHeader><p className="break-all text-sm">{confirmation?.url}</p><DialogFooter><Button variant="outline" onClick={() => setConfirmation(null)}>Cancelar</Button><Button disabled={confirm.isPending} onClick={() => confirm.mutate()}>Confirmar</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
