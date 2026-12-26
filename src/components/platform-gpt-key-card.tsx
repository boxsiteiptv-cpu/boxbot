import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { KeyRound, Loader2, Save, Trash2 } from "lucide-react";
import { getPlatformGptKeyStatus, removePlatformGptKey, setPlatformGptKey } from "@/lib/platform-ai-key.functions";

export function PlatformGptKeyCard() {
  const getStatus = useServerFn(getPlatformGptKeyStatus);
  const saveKey = useServerFn(setPlatformGptKey);
  const removeKey = useServerFn(removePlatformGptKey);
  const [status, setStatus] = useState<{ configured: boolean; updatedAt: string | null } | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getStatus({}).then(setStatus).catch(() => toast.error("Não foi possível conferir a chave do GPT."));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim()) return toast.error("Cole a chave da OpenAI.");
    setBusy(true);
    try {
      setStatus(await saveKey({ data: { key: value } }));
      setValue("");
      toast.success("Chave do GPT salva");
    } catch (err: any) {
      toast.error(err?.message?.includes("sk-") ? "Isso não parece uma chave da OpenAI (começa com sk-)." : "Não foi possível salvar a chave.");
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!window.confirm("Remover a chave do GPT da plataforma? Empresas sem chave própria deixam de usar o GPT.")) return;
    setBusy(true);
    try { setStatus(await removeKey({})); toast.success("Chave removida"); }
    catch { toast.error("Não foi possível remover a chave."); }
    finally { setBusy(false); }
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold flex items-center gap-2"><KeyRound className="size-4" /> Chave do GPT da plataforma</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Somente as empresas que você autorizar e salvar individualmente podem usar esta chave. Deixar a chave da empresa em branco não libera o uso. Elas nunca veem nem acessam o valor,
            e a chave salva não é exibida de novo nem para o Master. O uso é cobrado na sua conta da OpenAI.
          </p>
        </div>
        {status === null ? <Loader2 className="size-4 animate-spin text-muted-foreground shrink-0" /> : status.configured ? (
          <Badge variant="secondary" className="shrink-0">configurada</Badge>
        ) : (
          <Badge variant="outline" className="shrink-0">sem chave</Badge>
        )}
      </div>
      {status?.configured && status.updatedAt && (
        <p className="text-xs text-muted-foreground">Salva em {new Date(status.updatedAt).toLocaleString("pt-BR")}.</p>
      )}
      <form onSubmit={save} className="space-y-1.5">
        <Label htmlFor="platform-gpt-key">{status?.configured ? "Substituir chave" : "Chave OpenAI"}</Label>
        <div className="flex gap-2">
          <Input id="platform-gpt-key" type="password" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} placeholder="sk-..." />
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <Save className="size-4 mr-1.5" />} Salvar chave
          </Button>
          {status?.configured && (
            <Button type="button" variant="outline" onClick={remove} disabled={busy} aria-label="Remover chave do GPT">
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
