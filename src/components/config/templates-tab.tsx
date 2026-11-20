import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { HelpTip } from "@/components/help-tip";
import { Loader2, MessageSquareText, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { listTemplates, saveTemplate, deleteTemplate, type MessageTemplate } from "@/lib/templates.functions";

export function TemplatesTab({ companyId }: { companyId: string }) {
  const fetcher = useServerFn(listTemplates);
  const saver = useServerFn(saveTemplate);
  const remover = useServerFn(deleteTemplate);
  const [list, setList] = useState<MessageTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ id?: string; atalho: string; texto: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function reload() {
    setLoading(true);
    try {
      setList(await fetcher({ data: { companyId } }));
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível carregar as respostas rápidas.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
    // eslint-disable-next-line
  }, [companyId]);

  async function onSave() {
    if (!editing) return;
    setSaving(true);
    try {
      await saver({ data: { ...editing, companyId } });
      setEditing(null);
      toast.success("Resposta rápida salva.");
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar a resposta rápida.");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(id: string) {
    if (!confirm("Excluir esta resposta rápida?")) return;
    try {
      await remover({ data: { id, companyId } });
      toast.success("Resposta rápida excluída.");
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível excluir a resposta rápida.");
    }
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-extrabold tracking-tight flex items-center gap-2">
            Respostas rápidas
            <HelpTip text="Cadastre suas mensagens prontas. Elas aparecem acima do campo de mensagem em Conversas e também podem ser abertas digitando /. Cada usuário vê somente as próprias respostas." />
          </h1>
          <p className="text-sm text-muted-foreground">Suas mensagens prontas, visíveis somente para o seu usuário.</p>
        </div>
        <Button onClick={() => setEditing({ atalho: "", texto: "" })} disabled={editing !== null}>
          <Plus className="size-4 mr-1.5" /> Nova resposta
        </Button>
      </header>

      {editing && (
        <Card className="p-5 space-y-4 border-[color:var(--hairline)] bg-[color:var(--panel)]">
          <div>
            <h2 className="font-semibold">{editing.id ? "Editar resposta rápida" : "Nova resposta rápida"}</h2>
            <p className="text-xs text-muted-foreground mt-1">O atalho ajuda a localizar a mensagem digitando / durante o atendimento.</p>
          </div>
          <div className="grid sm:grid-cols-[220px_1fr] gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="quick-reply-shortcut">Atalho</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">/</span>
                <Input
                  id="quick-reply-shortcut"
                  value={editing.atalho}
                  onChange={(e) => setEditing({ ...editing, atalho: e.target.value })}
                  placeholder="saudacao"
                  className="pl-7"
                  maxLength={40}
                />
              </div>
              <p className="text-[10.5px] text-muted-foreground">Use letras, números, _ ou -.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quick-reply-text">Mensagem</Label>
              <Textarea
                id="quick-reply-text"
                rows={4}
                value={editing.texto}
                onChange={(e) => setEditing({ ...editing, texto: e.target.value })}
                placeholder="Olá! Em que posso ajudar?"
                maxLength={2000}
              />
              <p className="text-[10.5px] text-muted-foreground text-right">{editing.texto.length}/2000</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>Cancelar</Button>
            <Button onClick={onSave} disabled={saving || !editing.atalho.trim() || !editing.texto.trim()}>
              {saving ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <Save className="size-4 mr-1.5" />}
              Salvar resposta
            </Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid place-items-center py-12"><Loader2 className="animate-spin text-muted-foreground" /></div>
      ) : list.length === 0 && !editing ? (
        <Card className="p-10 text-center border-dashed border-[color:var(--hairline)] bg-[color:var(--panel)]">
          <MessageSquareText className="size-8 mx-auto mb-3 text-muted-foreground" />
          <h2 className="font-semibold">Nenhuma resposta rápida cadastrada</h2>
          <p className="text-sm text-muted-foreground mt-1 mb-4">Crie a primeira mensagem pronta para usar nas conversas.</p>
          <Button variant="outline" onClick={() => setEditing({ atalho: "", texto: "" })}>
            <Plus className="size-4 mr-1.5" /> Cadastrar resposta
          </Button>
        </Card>
      ) : (
        <ul className="space-y-2">
          {list.map((t) => (
            <li key={t.id} className="border border-[color:var(--hairline)] bg-[color:var(--panel)] rounded-xl p-4 flex items-start gap-3">
              <code className="text-xs bg-muted px-2 py-1 rounded font-mono shrink-0">/{t.atalho}</code>
              <p className="text-sm flex-1 whitespace-pre-wrap break-words">{t.texto}</p>
              <div className="flex gap-1 shrink-0">
                <Button size="sm" variant="ghost" onClick={() => setEditing({ id: t.id, atalho: t.atalho, texto: t.texto })}>
                  <Pencil className="size-3.5 mr-1" /> Editar
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onDelete(t.id)} className="text-destructive" aria-label={`Excluir resposta ${t.atalho}`}>
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
