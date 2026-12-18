import { buildRouterPrompt, findDirectSpecialist, parseRouterChoice, applySpecialist, splitDistributor, type Specialist } from "./agent-router";

type Hist = Array<{ direcao: string; texto: string }>;

/** Escolhe o especialista para a conversa e devolve a configuração a usar. */
export async function routeAgent(
  db: any,
  companyId: string,
  numero: string | null,
  cfg: any,
  historico: Hist,
  classify?: (prompt: string, conversa: string) => Promise<string>,
): Promise<{ cfg: any; specialist: Specialist | null }> {
  if (!cfg?.distribuidor_ativo) return { cfg, specialist: null };
  const { data } = await db
    .from("agent_specialist")
    .select("id,nome,quando_usar,prompt,envia_midia")
    .eq("company_id", companyId)
    .eq("ativo", true)
    .order("ordem", { ascending: true });
  const specs = ((data ?? []) as Specialist[]).filter((s) => s.prompt.trim());
  if (!specs.length) return { cfg, specialist: null };
  const { distributor, specialists } = splitDistributor(specs);
  if (!specialists.length) {
    return { cfg: applySpecialist(cfg ?? {}, distributor), specialist: distributor };
  }

  let atualId: string | null = null;
  if (numero) {
    const { data: r } = await db.from("conversation_route").select("specialist_id")
      .eq("company_id", companyId).eq("numero", numero).maybeSingle();
    atualId = r?.specialist_id ?? null;
  }
  const lastIncoming = historico.slice().reverse().find((m) => m.direcao === "entrada")?.texto ?? "";
  const direct = findDirectSpecialist(specialists, lastIncoming);
  let chosen: Specialist | null = direct ?? specialists.find((s) => s.id === atualId) ?? null;
  try {
    if (!direct) {
      const conversa = historico.slice(-10)
        .map((m) => `${m.direcao === "entrada" ? "Cliente" : "Atendente"}: ${m.texto}`).join("\n");
      const prompt = buildRouterPrompt(specialists, atualId, distributor);
      const raw = classify
        ? await classify(prompt, conversa)
        : await (async () => {
            const { lovableAiChat } = await import("./lovable-ai.server");
            return lovableAiChat(
              [{ role: "system", content: prompt }, { role: "user", content: conversa }],
              "google/gemini-2.5-flash",
            );
          })();
      chosen = parseRouterChoice(raw, specialists) ?? chosen;
    }
  } catch (e: any) {
    console.error("[router]", e?.message);
  }
  if (numero && chosen && chosen.id !== atualId) {
    await db.from("conversation_route").upsert(
      { company_id: companyId, numero, specialist_id: chosen.id, updated_at: new Date().toISOString() },
      { onConflict: "company_id,numero" },
    );
  }
  const effective = chosen ?? distributor;
  return { cfg: applySpecialist(cfg ?? {}, effective), specialist: effective };
}
