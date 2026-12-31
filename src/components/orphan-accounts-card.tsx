import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deleteAccountWithoutCompany, listAccountsWithoutCompany } from "@/lib/master.functions";

type Account = Awaited<ReturnType<typeof listAccountsWithoutCompany>>["rows"][number];

export function OrphanAccountsCard() {
  const list = useServerFn(listAccountsWithoutCompany);
  const remove = useServerFn(deleteAccountWithoutCompany);
  const [rows, setRows] = useState<Account[]>([]);
  const [target, setTarget] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function reload() {
    try {
      setRows((await list()).rows);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar os cadastros sem empresa.");
    }
  }

  useEffect(() => { void reload(); }, []);

  async function confirmDelete() {
    if (!target) return;
    setDeleting(true);
    try {
      await remove({ data: { userId: target.user_id } });
      toast.success("Cadastro excluído. O e-mail está livre para um novo cadastro.");
      setTarget(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir o cadastro.");
    } finally {
      setDeleting(false);
      await reload();
    }
  }

  if (rows.length === 0) return null;

  return (
    <Card className="overflow-hidden">
      <div className="px-4 py-3 border-b">
        <h2 className="font-semibold">Cadastros sem empresa ({rows.length})</h2>
        <p className="text-xs text-muted-foreground mt-1">
          Pessoas que criaram o acesso, mas não concluíram a escolha do plano. Você pode excluir o cadastro ou usar o mesmo e-mail em Nova empresa.
        </p>
      </div>
      <ul className="divide-y">
        {rows.map((account) => (
          <li key={account.user_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-sm">
            <div className="min-w-0">
              <div className="font-medium truncate">{account.email ?? "Sem e-mail"}</div>
              <div className="text-xs text-muted-foreground">
                Criado em {new Date(account.created_at).toLocaleDateString("pt-BR")}
              </div>
            </div>
            {account.pode_excluir ? (
              <Button size="sm" variant="outline" className="text-destructive" onClick={() => setTarget(account)}
                aria-label={`Excluir cadastro ${account.email ?? ""}`}>
                <Trash2 className="size-3.5 mr-1.5" /> Excluir
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">Tem dados de empresa</span>
            )}
          </li>
        ))}
      </ul>

      <Dialog open={!!target} onOpenChange={(open) => { if (!open && !deleting) setTarget(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir cadastro</DialogTitle>
            <DialogDescription>
              O acesso de {target?.email} será apagado e o e-mail ficará livre. Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)} disabled={deleting}>Cancelar</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting && <Loader2 className="size-4 mr-2 animate-spin" />}
              Excluir cadastro
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
