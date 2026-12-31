import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { AlertTriangle, LogIn, Pause, Play, CalendarClock, Loader2, KeyRound, Eye, Sparkles, Trash2 } from "lucide-react";
import { brand } from "@/config/brand";
import { deleteCompany, listCompanies, suspendCompany, extendTrial, resetCompanyOwnerPassword, getCompanyDetails, setManualSubscription } from "@/lib/master.functions";
import { supabase } from "@/integrations/supabase/client";
import { adminGrantCredits } from "@/lib/credits.functions";
import { isCompanyDeletionConfirmed } from "@/lib/company-delete";
import { OrphanAccountsCard } from "@/components/orphan-accounts-card";
import { planValidUntil } from "@/lib/plan-validity";

export const Route = createFileRoute("/master/empresas")({
  head: () => ({ meta: [{ title: `${brand.name} — Empresas` }] }),
  component: EmpresasPage,
});

function EmpresasPage() {
  const navigate = useNavigate();
  const list = useServerFn(listCompanies);
  const suspend = useServerFn(suspendCompany);
  const extend = useServerFn(extendTrial);
  const resetPwd = useServerFn(resetCompanyOwnerPassword);
  const details = useServerFn(getCompanyDetails);
  const grantCredits = useServerFn(adminGrantCredits);
  const removeCompany = useServerFn(deleteCompany);
  const [detail, setDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activation, setActivation] = useState<any | null>(null);

  async function openActivation(c: any) {
    setActivation({ loading: true, nome: c.nome });
    try {
      setActivation({ ...(await details({ data: { companyId: c.id } })), nome: c.nome });
    } catch (e: any) {
      setActivation(null);
      toast.error(e?.message || "Não foi possível abrir a empresa");
    }
  }
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; nome: string } | null>(null);
  const [deleteName, setDeleteName] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function reload() {
    setLoading(true);
    try {
      const r = await list({ data: { search, page } });
      setRows(r.rows); setTotal(r.total); setPageSize(r.pageSize);
    } catch (e: any) { toast.error(e?.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { void reload(); }, [page]);

  function impersonate(companyId: string) {
    try {
      sessionStorage.setItem("master_impersonate_company", companyId);
      toast.success("Entrando como empresa…");
      navigate({ to: "/app/dashboard" });
    } catch (e: any) { toast.error(e?.message); }
  }

  async function toggleSuspend(c: any) {
    const next = c.status_cobranca !== "suspenso";
    await suspend({ data: { companyId: c.id, suspend: next } });
    toast.success(next ? "Empresa suspensa" : "Empresa reativada");
    reload();
  }

  async function doExtend(c: any) {
    const days = Number(prompt("Estender trial por quantos dias?", "14"));
    if (!days || isNaN(days)) return;
    await extend({ data: { companyId: c.id, days } });
    toast.success(`Trial estendido +${days}d`);
    reload();
  }

  async function doResetPassword(c: any) {
    const custom = prompt(
      `Definir senha do responsável de "${c.nome}".\n\nDeixe em branco para gerar uma senha temporária (forçará troca no próximo login).\nOu digite uma senha (mín. 8 caracteres):`,
      "",
    );
    if (custom === null) return;
    const newPassword = custom.trim();
    if (newPassword && newPassword.length < 8) return toast.error("Mínimo 8 caracteres");
    try {
      const r: any = await resetPwd({ data: { companyId: c.id, newPassword: newPassword || undefined } });
      if (r.tempPassword) {
        try { await navigator.clipboard.writeText(r.tempPassword); } catch {}
        toast.success(
          `Senha temporária para ${r.ownerEmail ?? "responsável"}: ${r.tempPassword} (copiada)`,
          { duration: 20000 },
        );
      } else {
        toast.success(`Senha atualizada para ${r.ownerEmail ?? "responsável"}`);
      }
    } catch (e: any) {
      toast.error(e?.message || "Falha ao redefinir senha");
    }
  }

  async function doGrantCredits(c: any) {
    const raw = prompt(`Créditos de IA para "${c.nome}".\n\nDigite quantidade (positivo adiciona, negativo remove):`, "100");
    if (raw === null) return;
    const qtd = Number(raw);
    if (!qtd || isNaN(qtd)) return toast.error("Quantidade inválida");
    try {
      const r: any = await grantCredits({ data: { companyId: c.id, qtd, motivo: "ajuste_admin" } });
      toast.success(`Saldo agora: ${r.saldo} créditos`);
    } catch (e: any) {
      toast.error(e?.message || "Falha ao ajustar créditos");
    }
  }

  function openDelete(c: { id: string; nome: string }) {
    setDeleteTarget({ id: c.id, nome: c.nome });
    setDeleteName("");
  }

  async function doDelete() {
    if (!deleteTarget || !isCompanyDeletionConfirmed(deleteTarget.nome, deleteName)) return;
    setDeleting(true);
    try {
      const result = await removeCompany({
        data: { companyId: deleteTarget.id, companyName: deleteName },
      });
      toast.success(`Empresa "${deleteTarget.nome}" excluída`);
      if (result.contasExcluidas > 0) {
        toast.success(`${result.contasExcluidas} cadastro(s) de acesso também excluído(s).`);
      }
      if (result.contasPreservadas > 0) {
        toast.message(`${result.contasPreservadas} acesso(s) preservado(s): conta Master ou login que ainda acessa outra empresa.`);
      }
      if (result.aviso) toast.warning(result.aviso, { duration: 10000 });
      try {
        if (sessionStorage.getItem("master_impersonate_company") === deleteTarget.id) {
          sessionStorage.removeItem("master_impersonate_company");
        }
      } catch {}
      if (detail?.company?.id === deleteTarget.id) setDetail(null);
      setDeleteTarget(null);
      setDeleteName("");
      if (rows.length === 1 && page > 0) setPage((current) => Math.max(0, current - 1));
      else await reload();
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível excluir a empresa");
    } finally {
      setDeleting(false);
    }
  }

  async function openDetails(companyId: string) {
    setDetail({ loading: true });
    setDetailLoading(true);
    try {
      const r = await details({ data: { companyId } });
      setDetail(r);
    } catch (e: any) {
      toast.error(e?.message || "Falha ao carregar detalhes");
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }

  const pages = Math.ceil(total / pageSize);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Empresas</h1>
          <p className="text-sm text-muted-foreground">{total} no total</p>
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(0); reload(); }}>
          <Input placeholder="Buscar por nome…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" />
          <Button type="submit" variant="outline">Buscar</Button>
        </form>
      </div>

      <Card className="overflow-hidden">
        <div className="grid grid-cols-12 text-xs font-medium text-muted-foreground bg-muted/50 px-4 py-2">
          <div className="col-span-3">Nome</div>
          <div className="col-span-2">Status</div>
          <div className="col-span-2">Trial até</div>
          <div className="col-span-2">Criada</div>
          <div className="col-span-1">Atividade</div>
          <div className="col-span-2 text-right">Ações</div>
        </div>
        {loading ? (
          <div className="p-8 grid place-items-center"><Loader2 className="animate-spin text-muted-foreground" /></div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Nenhuma empresa.</div>
        ) : (
          <ul className="divide-y">
            {rows.map((c) => (
              <li key={c.id} className="grid grid-cols-12 px-4 py-3 items-center text-sm">
                <div className="col-span-3 min-w-0">
                  <div className="font-medium truncate">{c.nome}</div>
                  <div className="text-xs text-muted-foreground truncate">{c.slug}</div>
                </div>
                <div className="col-span-2">
                  <StatusBadge s={c.status_cobranca} />
                  {c.status_cobranca !== "ativo" && (
                    <button type="button" className="mt-1 block text-xs font-medium text-primary underline underline-offset-2"
                      onClick={() => openActivation(c)}>
                      Ativar plano
                    </button>
                  )}
                </div>
                <div className="col-span-2 text-xs text-muted-foreground">
                  {c.trial_ate ? new Date(c.trial_ate).toLocaleDateString("pt-BR") : "—"}
                </div>
                <div className="col-span-2 text-xs text-muted-foreground">
                  {new Date(c.created_at).toLocaleDateString("pt-BR")}
                </div>
                <div className="col-span-1 text-xs text-muted-foreground">
                  {c.ultima_atividade ? new Date(c.ultima_atividade).toLocaleDateString("pt-BR") : "—"}
                </div>
                <div className="col-span-2 flex justify-end gap-1">
                  <Button size="sm" variant="outline" onClick={() => openDetails(c.id)} title="Ver detalhes">
                    <Eye className="size-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => doResetPassword(c)} title="Redefinir senha do responsável">
                    <KeyRound className="size-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => doGrantCredits(c)} title="Créditos de IA">
                    <Sparkles className="size-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => doExtend(c)} title="Estender trial">
                    <CalendarClock className="size-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => toggleSuspend(c)}
                    title={c.status_cobranca === "suspenso" ? "Reativar" : "Suspender"}>
                    {c.status_cobranca === "suspenso" ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
                  </Button>
                  <Button size="sm" onClick={() => impersonate(c.id)} title="Entrar como">
                    <LogIn className="size-3.5 mr-1" /> Entrar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => openDelete(c)}
                    title="Excluir empresa"
                    aria-label={`Excluir empresa ${c.nome}`}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <Button variant="outline" size="sm" onClick={() => setPage(Math.max(0, page - 1))} disabled={page === 0}>Anterior</Button>
          <span className="text-muted-foreground">Página {page + 1} de {pages}</span>
          <Button variant="outline" size="sm" onClick={() => setPage(Math.min(pages - 1, page + 1))} disabled={page >= pages - 1}>Próxima</Button>
        </div>
      )}

      <OrphanAccountsCard />

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalhes da empresa</DialogTitle>
          </DialogHeader>
          {detailLoading || detail?.loading ? (
            <div className="grid place-items-center py-10">
              <Loader2 className="animate-spin text-muted-foreground" />
            </div>
          ) : detail?.company ? (
            <div className="space-y-5 text-sm">
              <Section title="Empresa">
                <Field k="Nome" v={detail.company.nome} />
                <Field k="Slug" v={detail.company.slug} />
                <Field k="Status" v={detail.company.status_cobranca} />
                <Field k="Email corporativo" v={detail.company.email_corporativo} />
                <Field k="Telefone" v={detail.company.telefone} />
                <Field k="CNPJ" v={detail.company.cnpj} />
                <Field k="Endereço" v={detail.company.endereco} />
                <Field k="Cidade/UF" v={[detail.company.cidade, detail.company.uf].filter(Boolean).join(" / ")} />
                <Field k="Segmento" v={detail.company.segmento} />
                <Field k="Trial até" v={detail.company.trial_ate ? new Date(detail.company.trial_ate).toLocaleString("pt-BR") : "—"} />
                <Field k="Criada" v={new Date(detail.company.created_at).toLocaleString("pt-BR")} />
              </Section>

              <Section title="Assinatura">
                {detail.subscription ? (
                  <>
                    <Field k="Plano" v={detail.subscription.plan?.nome ?? "—"} />
                    <Field k="Status" v={detail.subscription.status} />
                    <Field k="Provider" v={detail.subscription.provider ?? "—"} />
                    <Field k="ID externo" v={detail.subscription.external_subscription_id ?? "—"} />
                    <Field k="Email do comprador" v={detail.subscription.buyer_email ?? "—"} />
                    <Field k="Período atual até" v={detail.subscription.current_period_end ? new Date(detail.subscription.current_period_end).toLocaleString("pt-BR") : "—"} />
                  </>
                ) : (
                  <div className="text-muted-foreground col-span-2">Sem assinatura.</div>
                )}
              </Section>

              <ManualActivation
                detail={detail}
                onSaved={() => { void openDetails(detail.company.id); void reload(); }}
              />

              <Section title="Usuários">
                <div className="col-span-2 space-y-1">
                  {detail.members?.length ? detail.members.map((m: any) => (
                    <div key={m.user_id} className="flex items-center justify-between border rounded-md px-3 py-2">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{m.profile?.nome || m.profile?.email || m.user_id}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {m.profile?.email}{m.profile?.telefone ? ` · ${m.profile.telefone}` : ""}
                        </div>
                      </div>
                      <Badge variant={m.role === "owner" ? "default" : "secondary"}>{m.role}</Badge>
                    </div>
                  )) : <div className="text-muted-foreground">Nenhum usuário.</div>}
                </div>
              </Section>

              <Section title="Uso">
                <Field k="Mensagens" v={String(detail.stats.mensagens)} />
                <Field k="Cards CRM" v={String(detail.stats.cards)} />
              </Section>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={!!activation} onOpenChange={(o) => !o && setActivation(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Ativar plano — {activation?.nome}</DialogTitle>
            <DialogDescription>
              Passa a empresa para ativa no plano escolhido e libera os créditos desse plano.
            </DialogDescription>
          </DialogHeader>
          {activation?.company ? (
            <ManualActivation quick detail={activation} onSaved={() => { setActivation(null); void reload(); }} />
          ) : (
            <div className="grid place-items-center py-8"><Loader2 className="animate-spin text-muted-foreground" /></div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteTarget(null);
            setDeleteName("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" /> Excluir empresa definitivamente
            </DialogTitle>
            <DialogDescription>
              Conversas, contatos, CRM, configurações, assinatura, dados financeiros e todos os logins da empresa (responsável e equipe) serão apagados.
              Se o login do responsável acessar outras empresas, o acesso também será removido delas, sem apagar seus dados. Contas Master e logins da equipe que ainda acessam outra empresa são preservados.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm">
            Esta ação não pode ser desfeita. A conexão externa do WhatsApp também será removida quando possível.
          </div>
          <label className="space-y-2 text-sm">
            <span>Digite <strong>{deleteTarget?.nome}</strong> para confirmar:</span>
            <Input
              autoFocus
              value={deleteName}
              onChange={(e) => setDeleteName(e.target.value)}
              placeholder={deleteTarget?.nome ?? ""}
              disabled={deleting}
              autoComplete="off"
            />
          </label>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => { setDeleteTarget(null); setDeleteName(""); }}
              disabled={deleting}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={doDelete}
              disabled={deleting || !deleteTarget || !isCompanyDeletionConfirmed(deleteTarget.nome, deleteName)}
            >
              {deleting ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Trash2 className="size-4 mr-2" />}
              {deleting ? "Excluindo…" : "Excluir definitivamente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="font-semibold text-sm mb-2">{title}</h3>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">{children}</div>
    </div>
  );
}

function Field({ k, v }: { k: string; v: any }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{k}</span>
      <span className="truncate">{v || "—"}</span>
    </div>
  );
}

function StatusBadge({ s }: { s: string }) {
  if (s === "ativo") return <Badge className="bg-primary">Ativa</Badge>;
  if (s === "trial") return <Badge variant="secondary">Trial</Badge>;
  return <Badge variant="destructive">Suspensa</Badge>;
}

function ManualActivation({ detail, onSaved, quick = false }: { detail: any; onSaved: () => void; quick?: boolean }) {
  const save = useServerFn(setManualSubscription);
  const [plans, setPlans] = useState<{ id: string; nome: string; creditos_mensais: number; intervalo: string }[]>([]);
  const sub = detail.subscription;
  const [planId, setPlanId] = useState<string>(sub?.plan_id ?? sub?.plan?.id ?? "");
  const [status, setStatus] = useState<string>(quick ? "ativo" : detail.company.status_cobranca ?? "pendente");
  const initialEnd = sub?.current_period_end ?? (detail.company.status_cobranca === "trial" ? detail.company.trial_ate : null);
  const [validade, setValidade] = useState<string>(!quick && initialEnd ? String(initialEnd).slice(0, 10) : "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.from("plan").select("id, nome, creditos_mensais, intervalo").order("ordem").then(({ data }) => setPlans(data ?? []));
  }, []);

  // Na ativação rápida, a validade acompanha o período do plano escolhido (ainda editável).
  useEffect(() => {
    if (!quick) return;
    const plan = plans.find((p) => p.id === planId);
    if (plan) setValidade(planValidUntil(plan.intervalo));
  }, [quick, planId, plans]);

  async function submit() {
    if (status === "ativo" && !planId) return toast.error("Escolha o plano antes de ativar.");
    if (quick && !validade) return toast.error("Informe até quando o plano vale.");
    const selectedPlan = plans.find((p) => p.id === planId);
    const creditInfo = status === "ativo" && selectedPlan
      ? `\nNova confirmação: recarrega ${selectedPlan.creditos_mensais.toLocaleString("pt-BR")} créditos de IA.`
      : "";
    if (!confirm(`Confirmar: status "${status}"${validade ? `, válido até ${new Date(validade + "T12:00").toLocaleDateString("pt-BR")}` : ""}?${creditInfo}`)) return;
    setSaving(true);
    try {
      const result = await save({ data: { companyId: detail.company.id, planId: planId || null, status, validade: validade || null } });
      if (result.creditosRecarregados !== null) {
        toast.success(`Pagamento confirmado: ${result.creditosRecarregados.toLocaleString("pt-BR")} créditos disponíveis.`);
      } else {
        toast.success("Assinatura atualizada sem nova recarga");
      }
      onSaved();
    } catch (e: any) {
      toast.error(e?.message || "Falha ao salvar");
    } finally {
      setSaving(false);
    }
  }

  const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
  return (
    <div className={quick ? "space-y-3" : "rounded-lg border p-4 space-y-3"}>
      <div className={quick ? "hidden" : undefined}>
        <h3 className="font-semibold text-sm">Ativação manual (pagamento por link)</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Use depois de conferir o recebimento. Ao salvar como Ativo (pago), os créditos do plano são recarregados. A mesma combinação de plano e validade não recarrega duas vezes; na renovação, informe a nova validade.
        </p>
      </div>
      <div className={quick ? "grid sm:grid-cols-2 gap-3" : "grid sm:grid-cols-3 gap-3"}>
        <label className="text-xs space-y-1">
          <span className="text-muted-foreground">Plano</span>
          <select className={sel} value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">— sem plano —</option>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.nome}{quick ? ` — ${p.creditos_mensais.toLocaleString("pt-BR")} créditos` : ""}</option>)}
          </select>
        </label>
        <label className={quick ? "hidden" : "text-xs space-y-1"}>
          <span className="text-muted-foreground">Status</span>
          <select className={sel} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ativo">Ativo (pago)</option>
            <option value="pendente">Pendente de pagamento</option>
            <option value="trial">Em teste</option>
            <option value="suspenso">Suspenso</option>
          </select>
        </label>
        <label className="text-xs space-y-1">
          <span className="text-muted-foreground">Válido até</span>
          <Input type="date" value={validade} onChange={(e) => setValidade(e.target.value)} />
        </label>
      </div>
      <Button size="sm" onClick={submit} disabled={saving}>
        {saving && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}{quick ? "Ativar plano e liberar créditos" : "Salvar assinatura"}
      </Button>
    </div>
  );
}
