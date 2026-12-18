import { createFileRoute, Link } from "@tanstack/react-router";
import { HelpTip } from "@/components/help-tip";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { brand } from "@/config/brand";
import { Hand, MessageSquareText, Send, Sparkles, User, Search, Bot, ExternalLink, Star, Trash2, Volume2, VolumeX } from "lucide-react";
import { sendCsat } from "@/lib/csat.functions";
import { toast } from "sonner";
import { InitialsAvatar } from "@/components/ui/initials-avatar";
import { sendWhatsappText, setContactIaActive } from "@/lib/evolution.functions";
import { LeadDrawer, type LeadCard, type Stage, type Member } from "@/components/crm/lead-drawer";
import { listTemplates, type MessageTemplate } from "@/lib/templates.functions";
import { deleteContact, deleteAllConversations } from "@/lib/plan.functions";
import { isPauseActive } from "@/lib/ia-pause";
import { ChatDocument } from "@/components/chat-document";
import type { DocumentAttachment } from "@/lib/whatsapp-document";
import {
  chatSoundStorageKey,
  playMessageSound,
  shouldPlayMessageSound,
  unlockMessageSound,
} from "@/lib/message-sound";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/app/conversas")({
  head: () => ({
    meta: [
      { title: `${brand.name} — Conversas` },
      { name: "description", content: "Atenda contatos, responda mensagens e gerencie conversas do WhatsApp na Boxbot." },
      { property: "og:title", content: `${brand.name} — Conversas` },
      { property: "og:description", content: "Atenda contatos, responda mensagens e gerencie conversas do WhatsApp na Boxbot." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConversasPage,
});

interface Msg {
  id: string; numero: string; contato_nome: string | null;
  direcao: "entrada" | "saida"; autor: "ia" | "humano" | "contato";
  texto: string; created_at: string; user_id: string | null;
  company_id: string; anexo?: DocumentAttachment | null;
}

type Filter = "todas" | "nao_lidas" | "minhas" | "ia_ativa" | "resolvidas";

type StageWithTipo = Stage & { tipo?: string };

function ConversasPage() {
  const ctx = Route.useRouteContext();
  const companyId = ctx.company?.id;
  const userId = ctx.user.id;


  const sendFn = useServerFn(sendWhatsappText);
  const sendCsatFn = useServerFn(sendCsat);
  const toggleIaFn = useServerFn(setContactIaActive);
  const deleteContactFn = useServerFn(deleteContact);
  const deleteAllFn = useServerFn(deleteAllConversations);
  const queryClient = useQueryClient();
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const fetchTemplates = useServerFn(listTemplates);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const composerRef = useRef<HTMLInputElement>(null);

  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [cards, setCards] = useState<Record<string, LeadCard>>({});
  const [pauses, setPauses] = useState<Record<string, boolean>>({}); // numero → pausado?
  const [stages, setStages] = useState<StageWithTipo[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>(() => {
    if (typeof window === "undefined") return "todas";
    return (localStorage.getItem("conv:filter") as Filter) || "todas";
  });
  const [active, setActive] = useState<string | null>(null);
  const [composer, setComposer] = useState("");
  const [drawerCard, setDrawerCard] = useState<LeadCard | null>(null);
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundEnabledRef = useRef(false);
  const soundContextRef = useRef<AudioContext | null>(null);
  const soundedMessagesRef = useRef(new Set<string>());

  const deleteAllMutation = useMutation({
    mutationFn: deleteAllFn,
    onSuccess: async (result, variables) => {
      if (variables.data.companyId === companyId) {
        setMsgs((current) => current.filter((m) => m.created_at > result.before));
        setActive(null);
        setUnread({});
        setComposer("");
        setDrawerCard(null);
        setDeleteAllOpen(false);
        setConfirmation("");
        await load(companyId!);
      }
      await queryClient.invalidateQueries({ queryKey: ["mensagens", variables.data.companyId] });
      toast.success(`${result.deleted} mensagens excluídas. Contatos preservados.`);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível excluir as conversas."),
  });

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    soundedMessagesRef.current.clear();
    if (!companyId) {
      setSoundEnabled(false);
      return;
    }

    let saved = false;
    try { saved = localStorage.getItem(chatSoundStorageKey(companyId)) === "true"; } catch {}
    setSoundEnabled(saved);
    soundEnabledRef.current = saved;

    const previousContext = soundContextRef.current;
    soundContextRef.current = null;
    if (previousContext && previousContext.state !== "closed") void previousContext.close();

    return () => {
      const context = soundContextRef.current;
      soundContextRef.current = null;
      if (context && context.state !== "closed") void context.close();
    };
  }, [companyId]);

  useEffect(() => {
    if (!soundEnabled) return;
    const unlock = () => {
      void unlockMessageSound(soundContextRef.current)
        .then((context) => { soundContextRef.current = context; })
        .catch(() => {});
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [soundEnabled]);

  useEffect(() => {
    if (!companyId) return;
    void load(companyId);
    const ch = supabase
      .channel(`tenant:${companyId}:mensagens`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "mensagens", filter: `company_id=eq.${companyId}` },
        (payload) => {
          const m = payload.new as Msg;
          const alreadyPlayed = soundedMessagesRef.current.has(m.id);
          if (m.direcao === "entrada") soundedMessagesRef.current.add(m.id);
          if (shouldPlayMessageSound({ enabled: soundEnabledRef.current, direction: m.direcao, alreadyPlayed })) {
            void unlockMessageSound(soundContextRef.current)
              .then((context) => {
                soundContextRef.current = context;
                if (soundEnabledRef.current) playMessageSound(context);
              })
              .catch(() => {
                toast.info("Clique no controle de som para permitir os avisos do navegador.");
              });
          }
          setMsgs((current) => current.some((item) => item.id === m.id)
            ? current
            : [m, ...current].slice(0, 500));
          if (m.direcao === "entrada" && m.numero !== activeRef.current) {
            setUnread((u) => ({ ...u, [m.numero]: (u[m.numero] ?? 0) + 1 }));
            try {
              if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
                new Notification(m.contato_nome ?? m.numero, { body: m.texto?.slice(0, 140) ?? "Nova mensagem", tag: m.numero });
              }
            } catch {}
          }
        },
      )
      .on("postgres_changes",
        { event: "UPDATE", schema: "public", table: "mensagens", filter: `company_id=eq.${companyId}` },
        (payload) => {
          const updated = payload.new as Msg;
          setMsgs((current) => current.map((item) => item.id === updated.id ? updated : item));
        },
      )
      .on("postgres_changes",
        { event: "*", schema: "public", table: "contact_pause", filter: `company_id=eq.${companyId}` },
        () => { void loadPauses(companyId); },
      )
      .subscribe();
    const pauseRefresh = window.setInterval(() => { void loadPauses(companyId); }, 30_000);
    return () => {
      window.clearInterval(pauseRefresh);
      supabase.removeChannel(ch);
    };
  }, [companyId]);

  useEffect(() => {
    if (active) setUnread((u) => ({ ...u, [active]: 0 }));
    requestAnimationFrame(() => { threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight }); });
  }, [active, msgs.length]);

  useEffect(() => {
    try { localStorage.setItem("conv:filter", filter); } catch {}
  }, [filter]);

  // Respostas rápidas pessoais da empresa aberta.
  useEffect(() => {
    if (!companyId) return;
    void (async () => {
      try { setTemplates(await fetchTemplates({ data: { companyId } })); } catch {}
    })();
    // eslint-disable-next-line
  }, [companyId]);

  // Keyboard shortcuts attached after `conversations` is declared (see below).



  async function loadPauses(cid: string) {
    const { data } = await supabase.from("contact_pause").select("numero,pausado,pausado_ate").eq("company_id", cid);
    const map: Record<string, boolean> = {};
    (data ?? []).forEach((r: any) => { map[r.numero] = isPauseActive(r.pausado, r.pausado_ate); });
    setPauses(map);
  }

  async function load(cid: string) {
    const [{ data: m }, { data: c }, { data: st }, { data: cu }] = await Promise.all([
      supabase.from("mensagens").select("*").eq("company_id", cid).order("created_at", { ascending: false }).limit(500),
      supabase.from("crm_cards").select("*").eq("company_id", cid),
      supabase.from("crm_stage").select("id,nome,cor,ordem,tipo").eq("company_id", cid).order("ordem", { ascending: true }),
      supabase.from("company_user").select("user_id,profiles(nome,email)").eq("company_id", cid).eq("ativo", true),
    ]);
    setMsgs((m ?? []) as Msg[]);
    const map: Record<string, LeadCard> = {};
    (c ?? []).forEach((r: any) => { map[r.numero] = r; });
    setCards(map);
    setStages((st ?? []) as any);
    setMembers(((cu ?? []) as any[]).map((r) => ({
      user_id: r.user_id, nome: r.profiles?.nome ?? null, email: r.profiles?.email ?? null,
    })));
    await loadPauses(cid);
  }

  const conversations = useMemo(() => {
    const map = new Map<string, { numero: string; nome: string | null; last: Msg }>();
    for (const m of msgs) {
      const cur = map.get(m.numero);
      if (!cur) map.set(m.numero, { numero: m.numero, nome: m.contato_nome, last: m });
    }
    let list = Array.from(map.values());
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((c) => (c.nome ?? "").toLowerCase().includes(q) || c.numero.includes(q));
    }
    // Filtros
    list = list.filter((c) => {
      const card = cards[c.numero];
      const iaAtiva = !(pauses[c.numero] ?? false);
      const tipo = card?.stage_id ? stages.find((s) => s.id === card.stage_id)?.tipo : null;
      const resolvida = tipo === "ganho" || tipo === "perda";
      switch (filter) {
        case "nao_lidas": return (unread[c.numero] ?? 0) > 0;
        case "minhas": return card?.owner_id === userId;
        case "ia_ativa": return iaAtiva && !resolvida;
        case "resolvidas": return resolvida;
        default: return true;
      }
    });
    return list.sort((a, b) => +new Date(b.last.created_at) - +new Date(a.last.created_at));
  }, [msgs, search, filter, unread, cards, pauses, stages, userId]);

  const thread = useMemo(() =>
    [...msgs].filter((m) => m.numero === active).sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at)),
    [msgs, active]);

  const activeConv = conversations.find((c) => c.numero === active) ?? (active ? { numero: active, nome: cards[active]?.nome ?? null, last: thread[thread.length - 1] } : null);
  const activeCard = active ? cards[active] : undefined;
  const activeStage = activeCard?.stage_id ? stages.find((s) => s.id === activeCard.stage_id) : null;
  const iaAtivaAqui = active ? !(pauses[active] ?? false) : true;

  // Keyboard shortcuts (after conversations is declared)
  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      const t = ev.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || (t as any).isContentEditable);
      if (ev.key === "/" && t === composerRef.current && (composerRef.current?.value ?? "") === "") {
        ev.preventDefault();
        setShowTemplatePicker(true);
        return;
      }
      if (ev.key === "Escape") setShowTemplatePicker(false);
      if (typing) return;
      if (ev.key === "j" || ev.key === "k") {
        ev.preventDefault();
        const idx = conversations.findIndex((c) => c.numero === active);
        const next = ev.key === "j" ? Math.min(conversations.length - 1, idx + 1) : Math.max(0, idx - 1);
        const target = conversations[next];
        if (target) setActive(target.numero);
      } else if (ev.key === "r" && active) {
        ev.preventDefault();
        composerRef.current?.focus();
      } else if (ev.key === "e" && active) {
        ev.preventDefault();
        void toggleIa(false);
      } else if (ev.key === "/") {
        ev.preventDefault();
        composerRef.current?.focus();
        setShowTemplatePicker(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line
  }, [active, conversations.length]);


  async function toggleSound(enabled: boolean) {
    if (!companyId) return;
    if (!enabled) {
      soundEnabledRef.current = false;
      setSoundEnabled(false);
      try { localStorage.setItem(chatSoundStorageKey(companyId), "false"); } catch {}
      return;
    }

    try {
      const context = await unlockMessageSound(soundContextRef.current);
      if (!context || !playMessageSound(context)) {
        throw new Error("Áudio indisponível");
      }
      soundContextRef.current = context;
      soundEnabledRef.current = true;
      setSoundEnabled(true);
      try { localStorage.setItem(chatSoundStorageKey(companyId), "true"); } catch {}
      toast.success("Som de novas mensagens ativado.");
    } catch {
      toast.error("Não foi possível ativar o som. Verifique se o navegador permite áudio neste site.");
    }
  }

  async function toggleIa(v: boolean) {
    if (!active) return;
    setPauses((p) => ({ ...p, [active]: !v })); // optimistic
    try { await toggleIaFn({ data: { numero: active, ativa: v } }); }
    catch (e: any) { toast.error(e?.message); setPauses((p) => ({ ...p, [active]: v })); }
  }

  async function assumir() {
    if (!active) return;
    await toggleIa(false);
    toast.success("Você assumiu este atendimento. IA pausada.");
  }

  async function excluirContato() {
    if (!active || !companyId || deleting) return;
    const numero = active;
    setDeleting(true);
    try {
      await deleteContactFn({ data: { companyId, numero } });
      setMsgs((current) => current.filter((m) => m.numero !== numero));
      setCards((current) => {
        const next = { ...current };
        delete next[numero];
        return next;
      });
      setPauses((current) => {
        const next = { ...current };
        delete next[numero];
        return next;
      });
      setUnread((current) => {
        const next = { ...current };
        delete next[numero];
        return next;
      });
      setDrawerCard(null);
      setActive(null);
      toast.success("Contato e histórico excluídos.");
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível excluir o contato.");
    } finally {
      setDeleting(false);
    }
  }

  async function sendMsg(text?: string) {
    const txt = (text ?? composer).trim();
    if (!txt || !active || !companyId) return;
    setSending(true);
    try {
      await sendFn({ data: { numero: active, texto: txt, contatoNome: activeConv?.nome ?? null } });
      setComposer("");
    } catch (e: any) {
      toast.error(e?.message ?? "Falha ao enviar");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-[26px] font-extrabold tracking-tight flex items-center gap-2">Conversas <HelpTip text="Caixa de entrada unificada do WhatsApp. Filtre por status, assuma um atendimento manualmente, envie CSAT e responda em nome do agente." /></h1>
          <p className="text-sm text-muted-foreground">Inbox em tempo real do WhatsApp</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <AlertDialog open={deleteAllOpen} onOpenChange={(open) => {
            if (deleteAllMutation.isPending) return;
            setDeleteAllOpen(open);
            if (!open) setConfirmation("");
          }}>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={!companyId || deleteAllMutation.isPending}>
                <Trash2 className="size-4 mr-1.5" /> Excluir todas as conversas
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir todas as conversas de {ctx.company?.nome}?</AlertDialogTitle>
                <AlertDialogDescription>
                  Apaga permanentemente todas as mensagens e anexos desta empresa, inclusive fora do filtro atual.
                  Os contatos do CRM, notas, agendamentos, créditos e a conexão do WhatsApp serão preservados.
                  Não apaga mensagens do celular. Novas mensagens continuarão chegando. Esta ação não pode ser desfeita.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <label htmlFor="delete-all-confirmation" className="text-sm font-medium">Digite EXCLUIR para confirmar</label>
              <Input id="delete-all-confirmation" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={deleteAllMutation.isPending} autoComplete="off" />
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleteAllMutation.isPending}>Cancelar</AlertDialogCancel>
                <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  disabled={confirmation !== "EXCLUIR" || !companyId || deleteAllMutation.isPending}
                  onClick={(event) => {
                    event.preventDefault();
                    if (companyId && confirmation === "EXCLUIR") deleteAllMutation.mutate({ data: { companyId, confirmation: "EXCLUIR" } });
                  }}>
                  {deleteAllMutation.isPending ? "Excluindo…" : "Excluir definitivamente"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? "Desativar som de novas mensagens" : "Ativar som de novas mensagens"}
            title="Avisa com um toque suave quando um cliente enviar uma mensagem"
            onClick={() => void toggleSound(!soundEnabled)}
            className={soundEnabled ? "border-[color:var(--brand)] text-[color:var(--brand-text)] bg-[color:var(--brand-soft)]" : ""}
          >
            {soundEnabled ? <Volume2 className="size-4 mr-1.5" /> : <VolumeX className="size-4 mr-1.5" />}
            Som {soundEnabled ? "ativado" : "desativado"}
          </Button>
          <FilterTabs value={filter} onChange={setFilter} counts={{
            nao_lidas: Object.values(unread).reduce((a, b) => a + b, 0),
          }} />
        </div>
      </header>

      <div className="grid md:grid-cols-[320px_1fr] xl:grid-cols-[320px_1fr_300px] border border-[color:var(--hairline)] rounded-2xl overflow-hidden h-[calc(100vh-200px)] min-h-[500px] bg-[color:var(--panel)]">
        {/* LISTA */}
        <aside className="border-r border-[color:var(--hairline)] flex flex-col min-h-0 bg-[color:var(--panel)]">
          <div className="p-3 border-b border-[color:var(--hairline)]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input placeholder="Buscar contato…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
          </div>
          <ul className="flex-1 overflow-auto">
            {conversations.length === 0 && (
              <li className="p-8 text-sm text-muted-foreground text-center">Nenhuma conversa neste filtro.</li>
            )}
            {conversations.map((c) => {
              const on = c.numero === active;
              const u = unread[c.numero] ?? 0;
              const iaAtiva = !(pauses[c.numero] ?? false);
              return (
                <li key={c.numero}>
                  <button
                    onClick={() => setActive(c.numero)}
                    className={`relative w-full text-left flex gap-3 p-3 border-b border-[color:var(--hairline)] transition-colors ${
                      on ? "bg-[color:var(--brand-soft)]" : "hover:bg-[color:var(--panel-2)]"
                    }`}
                  >
                    {on && <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-[color:var(--brand)]" />}
                    <InitialsAvatar name={c.nome || c.numero} size={40} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <b className="text-[13.5px] truncate">{c.nome || c.numero}</b>
                        <span className="ml-auto text-[10.5px] text-muted-foreground whitespace-nowrap">
                          {new Date(c.last.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <p className="text-[12.5px] text-muted-foreground truncate flex-1">{c.last.texto}</p>
                        {iaAtiva && (
                          <span title="IA ativa" className="text-[color:var(--brand-text)]"><Bot className="size-3" /></span>
                        )}
                        {u > 0 && (
                          <span className="bg-[color:var(--brand)] text-primary-foreground text-[10px] font-bold min-w-[18px] h-[18px] rounded-full grid place-items-center px-1">
                            {u}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* THREAD */}
        <section className="flex flex-col min-h-0 bg-[color:var(--panel-2)]">
          {!active ? (
            <div className="flex-1 grid place-items-center text-muted-foreground text-sm">
              <div className="text-center"><MessageSquareText className="mx-auto mb-2 size-6" />Selecione uma conversa</div>
            </div>
          ) : (
            <>
              <header className="flex items-center gap-3 px-4 py-3 border-b border-[color:var(--hairline)] bg-[color:var(--panel)]">
                <InitialsAvatar name={activeConv?.nome || active} size={38} />
                <div className="min-w-0">
                  <div className="font-semibold text-sm truncate">{activeConv?.nome || active}</div>
                  <div className="text-[11.5px] text-muted-foreground truncate font-mono">{active}</div>
                </div>
                <div className="ml-auto flex items-center gap-3 flex-wrap">
                  <label className="flex items-center gap-2 text-[12.5px] text-muted-foreground font-medium">
                    <Bot className="size-3.5" /> IA ativa
                    <Switch checked={iaAtivaAqui} onCheckedChange={(v) => void toggleIa(v)} />
                  </label>
                  <Button size="sm" variant="outline" onClick={() => void assumir()}>
                    <Hand className="size-3.5 mr-1" /> Assumir
                  </Button>
                  <Button size="sm" variant="outline" onClick={async () => {
                    if (!active) return;
                    try {
                      await sendCsatFn({ data: { numero: active, contatoNome: activeConv?.nome ?? null } });
                      toast.success("Pesquisa de satisfação enviada");
                    } catch (e: any) { toast.error(e?.message ?? "Erro ao enviar"); }
                  }}>
                    <Star className="size-3.5 mr-1" /> CSAT
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="sm" variant="outline" className="text-destructive hover:text-destructive">
                        <Trash2 className="size-3.5 mr-1" /> Excluir contato
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Excluir {activeConv?.nome || active}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Isso apagará permanentemente a conversa, a ficha do lead, as notas, os agendamentos e as respostas de satisfação deste contato. Essa ação não pode ser desfeita.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          disabled={deleting}
                          onClick={(event) => {
                            event.preventDefault();
                            void excluirContato();
                          }}
                        >
                          {deleting ? "Excluindo…" : "Excluir definitivamente"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </header>

              <div ref={threadRef} className="flex-1 overflow-auto p-4 flex flex-col gap-2.5">
                {thread.map((m) => <Bubble key={m.id} m={m} />)}
              </div>

              {/* Respostas rápidas pessoais */}
              <div className="px-4 pt-2 border-t border-[color:var(--hairline)] bg-[color:var(--panel)] flex gap-2 overflow-x-auto items-center">
                {templates.map((template) => (
                  <button key={template.id} onClick={() => void sendMsg(template.texto)}
                    title={`/${template.atalho}`}
                    className="shrink-0 max-w-72 truncate text-[12px] px-3 py-1.5 rounded-full bg-[color:var(--panel-2)] hover:bg-[color:var(--brand-soft)] hover:text-[color:var(--brand-text)] text-muted-foreground transition-colors">
                    {template.texto}
                  </button>
                ))}
                <Link to="/app/respostas-rapidas"
                  className="shrink-0 text-[12px] px-3 py-1.5 rounded-full border border-dashed border-[color:var(--hairline-strong)] text-muted-foreground hover:text-foreground hover:border-[color:var(--brand)] transition-colors">
                  {templates.length === 0 ? "+ Cadastrar respostas rápidas" : "+ Gerenciar"}
                </Link>
              </div>

              <form onSubmit={(e) => { e.preventDefault(); void sendMsg(); }}
                className="px-4 py-3 border-t border-[color:var(--hairline)] bg-[color:var(--panel)] flex gap-2 items-center relative">
                {showTemplatePicker && templates.length > 0 && (
                  <div className="absolute bottom-[calc(100%+6px)] left-4 right-16 max-h-64 overflow-auto bg-[color:var(--panel)] border border-[color:var(--hairline)] rounded-xl shadow-lg z-10 p-1">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-2 py-1.5 font-semibold">Templates (Esc para fechar)</div>
                    {templates.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => { setComposer(t.texto); setShowTemplatePicker(false); composerRef.current?.focus(); }}
                        className="w-full text-left flex gap-2 px-2 py-2 rounded-md hover:bg-[color:var(--panel-2)] text-sm"
                      >
                        <code className="text-[11px] bg-muted px-1.5 py-0.5 rounded font-mono shrink-0">/{t.atalho}</code>
                        <span className="truncate text-muted-foreground">{t.texto}</span>
                      </button>
                    ))}
                  </div>
                )}
                <input
                  ref={composerRef}
                  value={composer}
                  onChange={(e) => {
                    const v = e.target.value;
                    setComposer(v);
                    if (v.startsWith("/")) {
                      setShowTemplatePicker(true);
                      // resolve atalho exato
                      const slug = v.slice(1).split(/\s/)[0].toLowerCase();
                      const hit = templates.find((t) => t.atalho === slug);
                      if (hit && v.endsWith(" ")) {
                        setComposer(hit.texto);
                        setShowTemplatePicker(false);
                      }
                    } else {
                      setShowTemplatePicker(false);
                    }
                  }}
                  onKeyDown={(e) => { if (e.key === "Escape") setShowTemplatePicker(false); }}
                  placeholder="Digite uma mensagem… (digite / para respostas rápidas)"
                  disabled={sending}
                  className="flex-1 bg-[color:var(--panel-2)] border border-[color:var(--hairline)] rounded-full px-4 py-2.5 text-sm outline-none focus:border-[color:var(--brand)]/60"
                />
                <button
                  type="submit" disabled={sending || !composer.trim()}
                  className="size-10 rounded-full grid place-items-center text-primary-foreground bg-[color:var(--brand)] hover:brightness-110 transition disabled:opacity-50"
                  aria-label="Enviar"
                >
                  <Send className="size-4" />
                </button>
              </form>
            </>
          )}
        </section>

        {/* INFO */}
        <aside className="hidden xl:flex flex-col gap-4 border-l border-[color:var(--hairline)] p-5 bg-[color:var(--panel)] overflow-auto">
          {!active ? (
            <p className="text-xs text-muted-foreground text-center mt-6">Selecione uma conversa para ver os detalhes.</p>
          ) : (
            <>
              <div className="flex flex-col items-center text-center gap-2 pb-4 border-b border-[color:var(--hairline)]">
                <InitialsAvatar name={activeConv?.nome || active} size={72} />
                <div>
                  <div className="font-semibold text-sm">{activeConv?.nome || active}</div>
                  <div className="text-[11.5px] text-muted-foreground font-mono">{active}</div>
                </div>
              </div>
              <div>
                <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground mb-1.5 font-semibold">Etapa CRM</div>
                {activeStage ? (
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-3 py-1.5 rounded-full ring-1"
                    style={{ background: `color-mix(in oklab, ${activeStage.cor} 18%, transparent)`, color: activeStage.cor, borderColor: `color-mix(in oklab, ${activeStage.cor} 35%, transparent)` } as any}>
                    <Sparkles className="size-3.5" /> {activeStage.nome}
                  </span>
                ) : <span className="text-xs text-muted-foreground">Sem etapa</span>}
              </div>
              {(activeCard?.tags ?? []).length > 0 && (
                <div>
                  <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground mb-1.5 font-semibold">Tags</div>
                  <div className="flex flex-wrap gap-1">
                    {(activeCard?.tags ?? []).map((t) => (
                      <span key={t} className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[color:var(--panel-2)] text-muted-foreground border border-[color:var(--hairline)]">{t}</span>
                    ))}
                  </div>
                </div>
              )}
              {activeCard?.observacao && (
                <div>
                  <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground mb-1.5 font-semibold">Observações</div>
                  <p className="text-[13px] text-foreground/85 whitespace-pre-wrap">{activeCard.observacao}</p>
                </div>
              )}
              {activeCard && (
                <Button variant="outline" size="sm" onClick={() => setDrawerCard(activeCard)}>
                  <ExternalLink className="size-3.5 mr-1.5" /> Abrir ficha do lead
                </Button>
              )}
              <div className="mt-auto pt-3 border-t border-[color:var(--hairline)] text-[11.5px] text-muted-foreground flex items-center gap-1.5">
                <User className="size-3" /> {thread.length} mensagens nesta conversa
              </div>
            </>
          )}
        </aside>
      </div>

      {companyId && (
        <LeadDrawer
          card={drawerCard} stages={stages} members={members} companyId={companyId}
          onClose={() => setDrawerCard(null)}
          onChanged={() => { if (companyId) void load(companyId); }}
        />
      )}
    </div>
  );
}

function FilterTabs({ value, onChange, counts }: { value: Filter; onChange: (f: Filter) => void; counts: { nao_lidas: number } }) {
  const opts: { v: Filter; label: string; badge?: number }[] = [
    { v: "todas", label: "Todas" },
    { v: "nao_lidas", label: "Não lidas", badge: counts.nao_lidas },
    { v: "minhas", label: "Atribuídas a mim" },
    { v: "ia_ativa", label: "IA ativa" },
    { v: "resolvidas", label: "Resolvidas" },
  ];
  return (
    <div className="inline-flex flex-wrap rounded-lg border border-[color:var(--hairline)] bg-[color:var(--panel)] p-1">
      {opts.map((o) => (
        <button key={o.v} onClick={() => onChange(o.v)}
          className={`px-3 py-1.5 text-[13px] font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
            value === o.v ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-text)]" : "text-muted-foreground hover:text-foreground"
          }`}>
          {o.label}
          {o.badge ? <span className="bg-[color:var(--brand)] text-primary-foreground text-[10px] font-bold rounded-full px-1.5 min-w-[18px] h-[18px] grid place-items-center">{o.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

function Bubble({ m }: { m: Msg }) {
  const isOut = m.direcao === "saida";
  const ia = m.autor === "ia";
  return (
    <div className={`flex ${isOut ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[78%] sm:max-w-[62%] px-3.5 py-2.5 text-[13.5px] ${
          isOut
            ? "bg-[color:var(--brand)] text-primary-foreground rounded-2xl rounded-br-md font-medium"
            : "bg-[color:var(--panel)] text-foreground rounded-2xl rounded-bl-md border border-[color:var(--hairline)]"
        }`}
      >
        {isOut && (
          <span className="block text-[9.5px] font-bold opacity-80 mb-1 uppercase tracking-wider">
            {ia ? "⚡ Agente IA" : "Atendente"}
          </span>
        )}
        <div className="whitespace-pre-wrap break-words">{m.texto}</div>
        {m.anexo && <ChatDocument attachment={m.anexo} messageId={m.id} companyId={m.company_id} />}
        <div className={`text-[10.5px] mt-1 ${isOut ? "opacity-70" : "text-muted-foreground"}`}>
          {new Date(m.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
        </div>
      </div>
    </div>
  );
}
