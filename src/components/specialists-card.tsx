import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, Plus, Save, Trash2, Network } from "lucide-react";

type Spec = { id?: string; nome: string; quando_usar: string; prompt: string; ativo: boolean; ordem: number; envia_midia?: boolean };

export function SpecialistsCard({ companyId, userId }: { companyId: string; userId: string }) {
  const db = supabase as any;
  const [loading, setLoading] = useState(true);
  const [ativo, setAtivo] = useState(false);
  const [specs, setSpecs] = useState<Spec[]>([]);
  const [saving, setSaving] = useState<number | "toggle" | null>(null);

  async function load() {
    const [{ data: cfg }, { data }] = await Promise.all([
      db.from("agent_config").select("distribuidor_ativo").eq("company_id", companyId).maybeSingle(),
      db.from("agent_specialist").select("*").eq("company_id", companyId).order("ordem"),
    ]);
    setAtivo(!!cfg?.distribuidor_ativo);
    setSpecs(data ?? []);
    setLoading(false);
  }
  useEffect(() => { void load(); }, [companyId]);

  async function toggle(v: boolean) {
    setSaving("toggle");
    const { data: ex } = await db.from("agent_config").select("company_id").eq("company_id", companyId).maybeSingle();
    const { error } = ex
      ? await db.from("agent_config").update({ distribuidor_ativo: v }).eq("company_id", companyId)
      : await db.from("agent_config").insert({ company_id: companyId, user_id: userId, distribuidor_ativo: v });
    setSaving(null);
    if (error) return toast.error(error.message);
    setAtivo(v);
    toast.success(v ? "Distribuidor ligado" : "Distribuidor desligado");
  }

  function upd(i: number, f: Partial<Spec>) {
    setSpecs((s) => s.map((x, j) => (j === i ? { ...x, ...f } : x)));
  }

  async function save(i: number) {
    const s = specs[i];
    if (!s) return;
    if (!s.nome.trim() || !s.prompt.trim()) return toast.error("Preencha o nome e o prompt.");
    setSaving(i);
    const row = { company_id: companyId, nome: s.nome, quando_usar: s.quando_usar, prompt: s.prompt, ativo: s.ativo, ordem: i, envia_midia: !!s.envia_midia };
    const { data, error } = s.id
      ? await db.from("agent_specialist").update(row).eq("id", s.id).select().single()
      : await db.from("agent_specialist").insert(row).select().single();
    setSaving(null);
    if (error) return toast.error(error.message);
    upd(i, data);
    toast.success("Especialista salvo");
  }

  async function remove(i: number) {
    const s = specs[i];
    if (!s) return;
    if (s.id) {
      const { error } = await db.from("agent_specialist").delete().eq("id", s.id);
      if (error) return toast.error(error.message);
    }
    setSpecs((x) => x.filter((_, j) => j !== i));
  }

  if (loading) return <div className="rounded-xl border p-5"><Loader2 className="size-4 animate-spin" /></div>;

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold flex items-center gap-2"><Network className="size-4" /> Agente distribuidor</h2>
          <p className="text-sm text-muted-foreground">
            Recebe o cliente e repassa para o especialista certo (ex.: Vendas, Suporte, Financeiro), no mesmo WhatsApp.
            Para prioridade imediata, comece “Quando usar” com <strong>Direto:</strong> e separe as palavras por vírgulas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="dist">Ativo</Label>
          <Switch id="dist" checked={ativo} disabled={saving === "toggle"} onCheckedChange={toggle} />
        </div>
      </div>

      {specs.map((s, i) => (
        <div key={s.id ?? `n${i}`} className="rounded-lg border p-4 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Nome</Label>
              <Input value={s.nome} placeholder="Vendas" onChange={(e) => upd(i, { nome: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Quando usar</Label>
              <Input value={s.quando_usar} placeholder="Cliente quer preços, planos ou comprar" onChange={(e) => upd(i, { quando_usar: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Prompt do especialista</Label>
            <Textarea rows={8} value={s.prompt} onChange={(e) => upd(i, { prompt: e.target.value })} />
            <p className="text-xs text-muted-foreground">{s.prompt.length.toLocaleString("pt-BR")} caracteres — usado inteiro, sem cortes.</p>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Switch checked={s.ativo} onCheckedChange={(v) => upd(i, { ativo: v })} />
              <span className="text-sm">Ativo</span>
              <Switch className="ml-4" checked={!!s.envia_midia} onCheckedChange={(v) => upd(i, { envia_midia: v })} />
              <span className="text-sm">Envia mídias cadastradas</span>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => remove(i)}><Trash2 className="size-3.5 mr-1" /> Excluir</Button>
              <Button size="sm" onClick={() => save(i)} disabled={saving === i}>
                {saving === i ? <Loader2 className="size-3.5 mr-1 animate-spin" /> : <Save className="size-3.5 mr-1" />} Salvar
              </Button>
            </div>
          </div>
        </div>
      ))}

      <Button variant="outline" onClick={() => setSpecs((s) => [...s, { nome: "", quando_usar: "", prompt: "", ativo: true, ordem: s.length }])}>
        <Plus className="size-4 mr-1" /> Adicionar especialista
      </Button>
      <p className="text-xs text-muted-foreground">
        Com o distribuidor ligado, somente os agentes com “Envia mídias cadastradas” enviam os arquivos de Mídias de envio.
        Se nenhum especialista se encaixar, o agente principal responde normalmente. Cada resposta continua usando 1 crédito.
      </p>
    </div>
  );
}
