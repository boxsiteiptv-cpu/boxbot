import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileImage, FileText, Film, Loader2, Pencil, Plus, Save, Trash2, Upload, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createAgentMedia, deleteAgentMedia, downloadAgentMedia, listAgentMedia, updateAgentMedia } from "@/lib/agent-media.functions";
import { AGENT_MEDIA_BUCKET, AGENT_MEDIA_MIMES, agentMediaPath, mediaDetailsSchema, validateAgentMediaFile, type AgentMediaItem } from "@/lib/agent-media";

type Draft = { item: AgentMediaItem | null; nome: string; quandoEnviar: string; ativo: boolean; file: File | null };
const emptyDraft = (): Draft => ({ item: null, nome: "", quandoEnviar: "", ativo: true, file: null });
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Não foi possível concluir. Tente novamente.";

export function AgentMediaLibrary({ companyId }: { companyId: string }) {
  const queryClient = useQueryClient();
  const list = useServerFn(listAgentMedia);
  const create = useServerFn(createAgentMedia);
  const update = useServerFn(updateAgentMedia);
  const remove = useServerFn(deleteAgentMedia);
  const download = useServerFn(downloadAgentMedia);
  const fileInput = useRef<HTMLInputElement>(null);
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [deleteTarget, setDeleteTarget] = useState<AgentMediaItem | null>(null);
  const queryKey = ["agent-media", companyId, offset];
  const media = useQuery({ queryKey, queryFn: () => list({ data: { companyId, offset } }) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["agent-media", companyId] });

  const save = useMutation({
    mutationFn: async (current: Draft) => {
      const id = current.item?.id ?? crypto.randomUUID();
      const parsed = mediaDetailsSchema.safeParse({ companyId, id, nome: current.nome, quandoEnviar: current.quandoEnviar, ativo: current.ativo });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Confira os campos.");
      if (current.item) return update({ data: parsed.data });
      const file = current.file;
      if (!file) throw new Error("Selecione um arquivo.");
      validateAgentMediaFile(file.size, file.type);
      const path = agentMediaPath(companyId, id, file.name);
      const { error } = await supabase.storage.from(AGENT_MEDIA_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error("Não foi possível guardar o arquivo. Confira a conexão e tente novamente.");
      try {
        return await create({ data: { ...parsed.data, fileName: file.name, mimeType: file.type, sizeBytes: file.size } });
      } catch (createError) {
        const { error: cleanupError } = await supabase.storage.from(AGENT_MEDIA_BUCKET).remove([path]);
        if (cleanupError) throw new Error("O cadastro não foi salvo e o arquivo temporário não pôde ser removido. Tente novamente.");
        throw createError;
      }
    },
    onSuccess: async () => { setOpen(false); setDraft(emptyDraft()); await invalidate(); toast.success("Mídia salva"); },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const deletion = useMutation({
    mutationFn: (item: AgentMediaItem) => remove({ data: { companyId, id: item.id } }),
    onSuccess: async () => { setDeleteTarget(null); setOffset(0); await invalidate(); toast.success("Mídia e arquivo excluídos"); },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const downloading = useMutation({
    mutationFn: (item: AgentMediaItem) => download({ data: { companyId, id: item.id } }),
    onSuccess: ({ url }) => {
      const link = document.createElement("a"); link.href = url; link.rel = "noopener"; link.click();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  function chooseFile(file: File | undefined) {
    if (!file) return;
    try {
      validateAgentMediaFile(file.size, file.type);
      setDraft((current) => ({ ...current, file, nome: current.nome || file.name }));
    } catch (error) { toast.error(errorMessage(error)); }
  }

  return (
    <section className="space-y-4 border-t border-border pt-6" aria-labelledby="agent-media-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="agent-media-title" className="flex items-center gap-2 text-lg font-semibold"><FileImage className="size-5 text-primary" /> Mídias de envio</h2>
          <p className="text-sm text-muted-foreground">{media.data?.total ?? 0} arquivos cadastrados · privados da empresa</p>
        </div>
        <Button onClick={() => { setDraft(emptyDraft()); setOpen(true); }}><Plus className="mr-2 size-4" /> Adicionar mídia</Button>
      </div>
      <p className="text-xs text-muted-foreground">Envio automático: ainda não disponível.</p>
      {media.isPending && <div role="status" className="flex items-center gap-2 py-5 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Carregando mídias…</div>}
      {media.isError && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive"><span>{errorMessage(media.error)}</span><Button variant="outline" onClick={() => void media.refetch()}>Tentar novamente</Button></div>}
      {media.data && media.data.items.length === 0 && <div className="py-8 text-center text-muted-foreground"><FileImage className="mx-auto mb-2 size-8" /><p className="text-sm">Nenhuma mídia cadastrada.</p></div>}
      <div className="space-y-3">
        {media.data?.items.map((item) => {
          const Icon = item.media_type === "image" ? FileImage : item.media_type === "video" ? Film : FileText;
          return <article key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
            <Icon className="mt-1 size-5 text-primary" />
            <div className="min-w-0 space-y-1">
              <h3 className="break-words font-medium">{item.nome}</h3>
              <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{item.quando_enviar}</p>
              <p className="break-words text-xs text-muted-foreground">{item.file_name} · {(item.size_bytes / (1024 * 1024)).toFixed(2)} MB · {item.ativo ? "Ativa" : "Inativa"}</p>
            </div>
            <div className="col-start-2 flex gap-1 sm:col-start-auto">
              <Button variant="ghost" size="icon" title="Baixar mídia" aria-label={`Baixar ${item.nome}`} disabled={downloading.isPending} onClick={() => downloading.mutate(item)}><Download className="size-4" /></Button>
              <Button variant="ghost" size="icon" title="Editar mídia" aria-label={`Editar ${item.nome}`} onClick={() => { setDraft({ item, nome: item.nome, quandoEnviar: item.quando_enviar, ativo: item.ativo, file: null }); setOpen(true); }}><Pencil className="size-4" /></Button>
              <Button variant="ghost" size="icon" title="Excluir mídia" aria-label={`Excluir ${item.nome}`} onClick={() => setDeleteTarget(item)}><Trash2 className="size-4 text-destructive" /></Button>
            </div>
          </article>;
        })}
      </div>
      {media.data && (offset > 0 || media.data.total > media.data.items.length) && <div className="flex items-center justify-end gap-3 text-sm">
        <span>{offset + 1}–{offset + media.data.items.length} de {media.data.total}</span>
        <Button variant="outline" size="icon" aria-label="Mídias anteriores" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 20))}><ChevronLeft className="size-4" /></Button>
        <Button variant="outline" size="icon" aria-label="Próximas mídias" disabled={offset + media.data.items.length >= media.data.total} onClick={() => setOffset(offset + (media.data?.items.length ?? 0))}><ChevronRight className="size-4" /></Button>
      </div>}
      <Dialog open={open} onOpenChange={(value) => { if (!save.isPending) setOpen(value); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>{draft.item ? "Editar mídia" : "Adicionar mídia"}</DialogTitle><DialogDescription>JPG, PNG, WebP, MP4, PDF, TXT, Word ou Excel. Até 16 MB por arquivo.</DialogDescription></DialogHeader>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save.mutate(draft); }}>
            {!draft.item && <div className="space-y-2">
              <input ref={fileInput} type="file" className="hidden" accept={AGENT_MEDIA_MIMES.join(",")} aria-label="Arquivo da mídia" onChange={(event) => chooseFile(event.target.files?.[0])} />
              <Button type="button" variant="outline" onClick={() => fileInput.current?.click()} disabled={save.isPending}><Upload className="mr-2 size-4" /> Selecionar arquivo</Button>
              {draft.file && <p className="break-words text-sm text-muted-foreground">{draft.file.name} · {(draft.file.size / (1024 * 1024)).toFixed(2)} MB</p>}
            </div>}
            <div className="space-y-2"><Label htmlFor="media-name">Nome da mídia</Label><Input id="media-name" value={draft.nome} onChange={(event) => setDraft({ ...draft, nome: event.target.value })} disabled={save.isPending} required /></div>
            <div className="space-y-2"><Label htmlFor="media-condition">Quando enviar</Label><Textarea id="media-condition" rows={5} value={draft.quandoEnviar} onChange={(event) => setDraft({ ...draft, quandoEnviar: event.target.value })} disabled={save.isPending} required /></div>
            <div className="flex items-center gap-3"><Switch id="media-active" checked={draft.ativo} onCheckedChange={(ativo) => setDraft({ ...draft, ativo })} disabled={save.isPending} /><Label htmlFor="media-active">Mídia ativa</Label></div>
            <DialogFooter><Button type="button" variant="outline" disabled={save.isPending} onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />} Salvar mídia</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={!!deleteTarget} onOpenChange={(value) => { if (!value && !deletion.isPending) setDeleteTarget(null); }}>
        <DialogContent><DialogHeader><DialogTitle>Excluir mídia?</DialogTitle><DialogDescription>O cadastro de “{deleteTarget?.nome}” e seu arquivo serão excluídos permanentemente.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deletion.isPending}>Cancelar</Button><Button variant="destructive" disabled={deletion.isPending} onClick={() => { if (deleteTarget) deletion.mutate(deleteTarget); }}>{deletion.isPending && <Loader2 className="mr-2 size-4 animate-spin" />} Excluir mídia</Button></DialogFooter></DialogContent>
      </Dialog>
    </section>
  );
}