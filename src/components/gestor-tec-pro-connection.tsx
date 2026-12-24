import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getGestorConnection, saveGestorConnection, testGestorConnection, removeGestorConnection } from "@/lib/gestor-tec-pro.functions";
import { gestorSaveSchema } from "@/lib/gestor-tec-pro";

const errorMessage = (error: unknown) => {
  if (!(error instanceof Error)) return "Não foi possível concluir a operação.";
  // A refused field arrives as a list of issues; show the first reason instead of the raw list.
  try { const issues: unknown = JSON.parse(error.message); if (Array.isArray(issues) && typeof issues[0]?.message === "string") return issues[0].message as string; } catch { /* plain message */ }
  return error.message;
};

export function GestorTecProConnection({ companyId, companyName }: { companyId: string; companyName: string }) {
  const [apiKey, setApiKey] = useState("");
  const [removeOpen, setRemoveOpen] = useState(false);
  const queryClient = useQueryClient();
  const getConnection = useServerFn(getGestorConnection);
  const saveConnection = useServerFn(saveGestorConnection);
  const testConnection = useServerFn(testGestorConnection);
  const removeConnection = useServerFn(removeGestorConnection);
  const queryKey = ["gestor-tec-pro", companyId];
  const connection = useQuery({ queryKey, queryFn: () => getConnection({ data: { companyId } }), retry: false });
  const invalidate = () => queryClient.invalidateQueries({ queryKey });
  const save = useMutation({
    mutationFn: async () => {
      const parsed = gestorSaveSchema.safeParse({ companyId, apiKey });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Confira a chave.");
      return saveConnection({ data: parsed.data });
    },
    onSuccess: async (result) => { setApiKey(""); toast.success(result.message); await invalidate(); },
    onError: (error) => toast.error(errorMessage(error)),
    // Never retain the entered key in mutation variables or a persistent browser store.
  });
  const test = useMutation({ mutationFn: () => testConnection({ data: { companyId } }),
    onSuccess: (result) => toast.success(result.message), onError: (error) => toast.error(errorMessage(error)) });
  const remove = useMutation({ mutationFn: () => removeConnection({ data: { companyId } }),
    onSuccess: async () => { setApiKey(""); setRemoveOpen(false); toast.success("Conexão removida somente desta empresa."); await invalidate(); },
    onError: (error) => toast.error(errorMessage(error)) });
  const busy = save.isPending || test.isPending || remove.isPending;

  if (connection.data && !connection.data.available) return <Card className="p-5 space-y-2">
    <h2 className="font-semibold">APIs externas</h2>
    <p className="text-sm text-muted-foreground">A conexão com o Gestor Tec Pro é exclusiva da empresa Boxbot. A configuração de outros serviços para esta empresa ainda não está disponível.</p>
  </Card>;

  return <Card className="p-5 space-y-4">
    <div className="flex gap-3 items-start"><ShieldCheck className="size-5 text-primary shrink-0" /><div className="min-w-0">
      <h2 className="font-semibold">Gestor Tec Pro</h2>
      <p className="text-sm text-muted-foreground">Conexão exclusiva de {companyName}. Cada empresa usa sua própria chave.</p>
    </div></div>
    <p className="text-sm text-muted-foreground">No Gestor Tec Pro, abra Minha Conta → Integração API, ative a assinatura da API e gere uma chave com a permissão clientes:read. Cole-a somente neste campo seguro.</p>
    {connection.isPending ? <p role="status" className="text-sm">Consultando conexão…</p> : connection.isError ?
      <div role="alert"><p className="text-sm text-destructive">{errorMessage(connection.error)}</p><Button variant="outline" onClick={() => void connection.refetch()}>Tentar novamente</Button></div> : <>
      <p className="text-sm font-medium">{connection.data?.configured ? "Chave cadastrada — use Testar conexão para conferir o acesso atual." : "Nenhuma chave cadastrada para esta empresa."}</p>
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <div className="space-y-2"><Label htmlFor="gestor-api-key">Chave da API do Gestor Tec Pro</Label>
          <Input id="gestor-api-key" type="password" autoComplete="new-password" value={apiKey} disabled={busy}
            onChange={(event) => setApiKey(event.target.value)} placeholder={connection.data?.configured ? "Cole uma nova chave para substituir a atual" : "Cole a chave desta empresa"} />
          <p className="text-xs text-muted-foreground">A chave fica cifrada e não é exibida novamente. Limite: 8.192 caracteres; valores maiores são recusados, nunca cortados.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || !apiKey}>{save.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}Salvar e testar</Button>
          {connection.data?.configured && <><Button type="button" variant="outline" disabled={busy} onClick={() => test.mutate()}>{test.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}Testar conexão</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setRemoveOpen(true)}>Remover conexão</Button></>}
        </div>
      </form>
    </>}
    <p className="text-xs text-muted-foreground">O teste apenas consulta a API, sem alterar cadastros, cobranças ou vencimentos. A Boxbot conta como um dispositivo; o identificador permanece igual ao trocar a chave. Remover e cadastrar novamente cria outro dispositivo.</p>
    <p className="text-sm text-muted-foreground">Ao salvar, o atendimento pode consultar plano, vencimento e situação e enviar usuário e senha somente ao WhatsApp cadastrado no gestor. Dúvidas sobre aplicativos e TV continuam com seus agentes. Nenhum cadastro ou pagamento é alterado.</p>
    <Dialog open={removeOpen} onOpenChange={setRemoveOpen}><DialogContent><DialogHeader><DialogTitle>Remover conexão com Gestor Tec Pro?</DialogTitle>
      <DialogDescription>Somente a conexão de {companyName} será removida. Os cadastros no gestor e as outras empresas serão preservados. A chave não é revogada no gestor.</DialogDescription></DialogHeader>
      <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setRemoveOpen(false)}>Cancelar</Button><Button variant="destructive" disabled={busy} onClick={() => remove.mutate()}>Confirmar remoção</Button></DialogFooter>
    </DialogContent></Dialog>
  </Card>;
}
