import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, Save, FileText } from "lucide-react";

// Aviso (não corta): acima disso o texto pode ficar grande demais para o modelo de IA.
export const CUSTOM_PROMPT_WARN_CHARS = 60000;

type Fields = { prompt_personalizado: string; usar_prompt_personalizado: boolean };

export function CustomPromptCard({
  companyId,
  userId,
  onSaved,
}: {
  companyId: string;
  userId: string;
  onSaved?: (f: Fields) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [texto, setTexto] = useState("");
  const [usar, setUsar] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase
        .from("agent_config")
        .select("prompt_personalizado, usar_prompt_personalizado")
        .eq("company_id", companyId)
        .maybeSingle();
      if (!alive) return;
      setTexto(data?.prompt_personalizado ?? "");
      setUsar(data?.usar_prompt_personalizado ?? false);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [companyId]);

  async function persist(nextUsar: boolean, fromToggle: boolean) {
    if (nextUsar && !texto.trim()) {
      toast.error("Cole seu prompt antes de ativar 'Usar meu prompt'.");
      return;
    }
    setSaving(true);
    const fields: Fields = { prompt_personalizado: texto, usar_prompt_personalizado: nextUsar };
    const { data: existing } = await supabase
      .from("agent_config").select("company_id").eq("company_id", companyId).maybeSingle();
    const { error } = existing
      ? await supabase.from("agent_config").update(fields).eq("company_id", companyId)
      : await supabase.from("agent_config").insert({ company_id: companyId, user_id: userId, ...fields });
    if (error) { setSaving(false); toast.error(error.message); return; }
    // Confere se o texto e o estado do interruptor foram salvos no banco.
    const { data: back } = await supabase
      .from("agent_config").select("prompt_personalizado, usar_prompt_personalizado").eq("company_id", companyId).maybeSingle();
    setSaving(false);
    if ((back?.prompt_personalizado ?? "") !== texto || back?.usar_prompt_personalizado !== nextUsar) {
      setUsar(back?.usar_prompt_personalizado ?? false);
      toast.error("Não foi possível confirmar o salvamento do prompt. Tente de novo.");
      return;
    }
    setUsar(nextUsar);
    toast.success(
      fromToggle
        ? (nextUsar ? "Prompt próprio ativado" : "Prompt próprio desativado")
        : (nextUsar ? "Prompt salvo e ativo no agente" : "Prompt salvo (desligado)"),
    );
    onSaved?.(fields);
  }

  const n = texto.length;
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-5 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Label className="text-sm font-semibold flex items-center gap-2">
          <FileText className="size-4 text-[var(--brand-text)]" /> Prompt personalizado
        </Label>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={usar} onCheckedChange={(v) => { void persist(v, true); }} disabled={loading || saving} />
          Usar meu prompt
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        Cole aqui as instruções completas do agente. Com "Usar meu prompt" ligado, este texto é usado exatamente como está,
        no lugar das instruções geradas — no "Testar resposta" e no WhatsApp. Desligado, nada muda.
      </p>
      <Textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        disabled={loading}
        rows={16}
        placeholder="Cole seu prompt completo aqui…"
        className="text-sm leading-relaxed font-mono min-h-[320px]"
      />
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className={`text-[11px] tabular-nums ${n > CUSTOM_PROMPT_WARN_CHARS ? "text-destructive" : "text-muted-foreground"}`}>
          {n.toLocaleString("pt-BR")} caracteres
          {n > CUSTOM_PROMPT_WARN_CHARS && " — texto muito longo: pode ficar lento ou exceder o limite da IA. Nada será cortado."}
        </span>
        <Button onClick={() => { void persist(usar, false); }} disabled={saving || loading}>
          {saving ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <Save className="size-4 mr-1.5" />}
          Salvar
        </Button>
      </div>
    </div>
  );
}
