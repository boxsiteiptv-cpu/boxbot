import { buildRouterPrompt, parseRouterChoice, applySpecialist, type Specialist } from "./agent-router";

type Hist = Array<{ direcao: string; texto: string }>;

/** Escolhe o especialista para a conversa e devolve a configuração a usar. */
export async function routeAgent(
  db: any,
  companyId: string,
  numero: string | null,
  cfg: any,
  historico: Hist,
): Promise<{ cfg: any; specialist: Specialist | null }> {
  if (!cfg?.distribuidor_ativo) return { cfg, specialist: null };
  const { data } = await db
    .from("agent_specialist")
    .select("id,nome,quando_usar,prompt")
    .eq("company_id", companyId)
    .eq("ativo", true)
    .order("ordem", { ascending: true });
  const specs = ((data ?? []) as Specialist[]).filter((s) => s.prompt.trim());
  if (!specs.length) return { cfg, specialist: null };

  let atualId: string | null = null;
  if (numero) {
    const { data: r } = await db.from("conversation_route").select("specialist_id")
      .eq("company_id", companyId).eq("numero", numero).maybeSingle();
    atualId = r?.specialist_id ?? null;
  }
  let chosen: Specialist | null = specs.find((s) => s.id === atualId) ?? null;
  try {
    const { lovableAiChat } = await import("./lovable-ai.server");
    const conversa = historico.slice(-10)
      .map((m) => `${m.direcao === "entrada" ? "Cliente" : "Atendente"}: ${m.texto}`).join("\n");
    const raw = await lovableAiChat(
      [{ role: "system", content: buildRouterPrompt(specs, atualId) }, { role: "user", content: conversa }],
      "google/gemini-2.5-flash",
    );
    chosen = parseRouterChoice(raw, specs) ?? chosen;
  } catch (e: any) {
    console.error("[router]", e?.message);
  }
  if (numero && chosen && chosen.id !== atualId) {
    await db.from("conversation_route").upsert(
      { company_id: companyId, numero, specialist_id: chosen.id, updated_at: new Date().toISOString() },
      { onConflict: "company_id,numero" },
    );
  }
  return { cfg: applySpecialist(cfg ?? {}, chosen), specialist: chosen };
}
