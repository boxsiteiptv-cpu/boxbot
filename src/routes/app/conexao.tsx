import { createFileRoute } from "@tanstack/react-router";
import { HelpTip } from "@/components/help-tip";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Loader2, RefreshCw, Power, QrCode, Plus, Trash2 } from "lucide-react";
import { brand } from "@/config/brand";
import { connectWhatsapp, checkWhatsappStatus, disconnectWhatsapp } from "@/lib/evolution.functions";
import { usePlanFeatures } from "@/hooks/use-plan-features";
import { PlanUsageBadge } from "@/components/plan-usage-badge";
import { canAddWhatsappInstance, type WhatsappInstanceSummary } from "@/lib/whatsapp-instances";

export const Route = createFileRoute("/app/conexao")({
  head: () => ({ meta: [{ title: `${brand.name} — Conexão` }, { name: "description", content: "Confira a conexão WhatsApp da sua empresa." }, { property: "og:title", content: `${brand.name} — Conexão` }, { property: "og:description", content: "Confira a conexão WhatsApp da sua empresa." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ConexaoPage,
});

function ConexaoPage() {
  const companyId = Route.useRouteContext().company?.id;
  const connect = useServerFn(connectWhatsapp);
  const check = useServerFn(checkWhatsappStatus);
  const disconnect = useServerFn(disconnectWhatsapp);
  const plan = usePlanFeatures();

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [instances, setInstances] = useState<WhatsappInstanceSummary[]>([]);
  const [qrByInstance, setQrByInstance] = useState<Record<string, string>>({});
  const [newLabel, setNewLabel] = useState("");
  const [adding, setAdding] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    void doCheck();
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [companyId]);

  function startPolling() {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(() => { void doCheck(true); }, 5000);
  }
  function stopPolling() {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
  }

  async function doCheck(silent = false) {
    try {
      const r: any = await check({ data: { companyId } });
      const list = (r.instances ?? []) as WhatsappInstanceSummary[];
      setInstances(list);
      setQrByInstance((prev) => {
        const next = { ...prev };
        for (const inst of list) {
          if (inst.status === "connected") delete next[inst.instance_name];
        }
        if (Object.keys(next).length === 0) stopPolling();
        return next;
      });
      if (!silent && r.status === "connected") toast.success("Status atualizado!");
    } catch (e: any) { if (!silent) toast.error(e?.message || "Erro ao consultar status"); }
  }

  async function doConnect(opts?: { instanceName?: string; createNew?: boolean; label?: string }) {
    const key = opts?.instanceName || "__new__";
    setBusyKey(key);
    try {
      const r = await connect({
        data: {
          companyId,
          ...(opts?.instanceName ? { instanceName: opts.instanceName } : {}),
          ...(opts?.createNew ? { createNew: true } : {}),
          ...(opts?.label ? { label: opts.label } : {}),
        },
      });
      if (r.qrBase64 && r.state !== "open") {
        setQrByInstance((prev) => ({ ...prev, [r.instanceName]: r.qrBase64! }));
        startPolling();
      }
      if (r.state === "open") toast.success("Já está conectado!");
      else if (r.qrBase64) toast.message("QR Code gerado. Escaneie no WhatsApp.");
      else { toast.message("Instância criada. Buscando QR…"); startPolling(); }
      setAdding(false);
      setNewLabel("");
      await doCheck(true);
    } catch (e: any) { toast.error(e?.message || "Falha ao conectar"); }
    finally { setBusyKey(null); }
  }

  async function doDisconnect(instanceName: string, remove = false) {
    if (remove && !confirm("Remover este número da empresa? Você poderá conectar outro número depois.")) return;
    setBusyKey(instanceName);
    try {
      await disconnect({ data: { companyId, instanceName, remove } });
      setQrByInstance((prev) => {
        const next = { ...prev };
        delete next[instanceName];
        return next;
      });
      toast.success(remove ? "Número removido" : "Desconectado");
      await doCheck(true);
    } catch (e: any) { toast.error(e?.message || "Falha ao desconectar"); }
    finally { setBusyKey(null); }
  }

  const limit = plan.limites.instancias;
  const canAdd = !plan.loading && canAddWhatsappInstance(instances.length, limit);
  const loadingAny = busyKey !== null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">Conexão WhatsApp <HelpTip text="Pareie seu número escaneando o QR Code no celular. Depois disso, o agente passa a responder automaticamente as mensagens recebidas." /></h1>
          <p className="text-sm text-muted-foreground">Conecte até {limit} {limit === 1 ? "número de WhatsApp" : "números de WhatsApp"} conforme o seu plano.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!plan.loading && <PlanUsageBadge label="números" used={instances.length} limit={limit} />}
          <Button variant="outline" size="sm" onClick={() => doCheck()} disabled={loadingAny}>
            <RefreshCw className="size-4 mr-1.5" /> Atualizar
          </Button>
          {canAdd && instances.length > 0 && (
            <Button size="sm" onClick={() => setAdding((v) => !v)} disabled={loadingAny}>
              <Plus className="size-4 mr-1.5" /> Adicionar número
            </Button>
          )}
        </div>
      </div>

      {adding && canAdd && (
        <Card className="p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px] space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Nome da linha (opcional)</label>
            <Input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder={`Ex.: Vendas, Suporte (padrão: WhatsApp ${instances.length + 1})`} maxLength={60} />
          </div>
          <Button size="sm" onClick={() => doConnect({ createNew: true, label: newLabel })} disabled={loadingAny}>
            {busyKey === "__new__" ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <QrCode className="size-4 mr-1.5" />}
            Gerar QR Code
          </Button>
          <Button variant="ghost" size="sm" onClick={() => { setAdding(false); setNewLabel(""); }} disabled={loadingAny}>Cancelar</Button>
        </Card>
      )}

      {instances.length === 0 ? (
        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm text-muted-foreground">Status</div>
              <div className="mt-1"><Badge variant="outline">Desconectado</Badge></div>
            </div>
            <Button size="sm" onClick={() => doConnect({ createNew: true })} disabled={loadingAny}>
              {busyKey === "__new__" ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <QrCode className="size-4 mr-1.5" />}
              Conectar WhatsApp
            </Button>
          </div>
          <div className="text-sm text-muted-foreground">Clique em <b>Conectar WhatsApp</b> para gerar o QR Code.</div>
        </Card>
      ) : (
        <div className="space-y-4">
          {instances.map((inst, idx) => {
            const qr = qrByInstance[inst.instance_name] ?? null;
            const isBusy = busyKey === inst.instance_name;
            const badge =
              inst.status === "connected" ? <Badge className="bg-primary">Conectado</Badge>
              : inst.status === "connecting" ? <Badge variant="secondary" className="bg-amber-500/15 text-amber-700">Conectando…</Badge>
              : <Badge variant="outline">Desconectado</Badge>;
            return (
              <Card key={inst.instance_name} className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-base">{inst.label || `WhatsApp ${idx + 1}`}</div>
                    <div className="flex items-center gap-2 mt-1">
                      {badge}
                      {inst.numero && <span className="text-sm text-muted-foreground">· {inst.numero}</span>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {inst.status === "connected" ? (
                      <Button variant="destructive" size="sm" onClick={() => doDisconnect(inst.instance_name, false)} disabled={loadingAny}>
                        <Power className="size-4 mr-1.5" /> Desconectar
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => doConnect({ instanceName: inst.instance_name })} disabled={loadingAny}>
                        {isBusy ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <QrCode className="size-4 mr-1.5" />}
                        {qr ? "Gerar novo QR" : "Conectar"}
                      </Button>
                    )}
                    {(instances.length > 1 || inst.status !== "connected") && (
                      <Button variant="ghost" size="sm" onClick={() => doDisconnect(inst.instance_name, true)} disabled={loadingAny} title="Remover número">
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
                {qr ? (
                  <div className="grid md:grid-cols-2 gap-6 items-center">
                    <div className="bg-white p-4 rounded-xl border border-border w-fit mx-auto">
                      <img src={qr} alt="QR Code WhatsApp" className="size-72 object-contain" />
                    </div>
                    <div className="space-y-3 text-sm">
                      <h3 className="font-semibold text-base">Como escanear</h3>
                      <ol className="list-decimal pl-5 space-y-1.5 text-muted-foreground">
                        <li>Abra o WhatsApp no celular.</li>
                        <li>Toque em <b>Aparelhos conectados</b>.</li>
                        <li>Toque em <b>Conectar um aparelho</b>.</li>
                        <li>Aponte para esta tela.</li>
                      </ol>
                      <p className="text-xs text-muted-foreground">Verificando a cada 5 s.</p>
                    </div>
                  </div>
                ) : inst.status === "connected" ? (
                  <div className="text-sm text-muted-foreground">Tudo certo! As mensagens deste número serão respondidas automaticamente.</div>
                ) : (
                  <div className="text-sm text-muted-foreground">Clique em <b>Conectar</b> para gerar o QR Code deste número.</div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
