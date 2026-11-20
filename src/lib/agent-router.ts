export type Specialist = { id: string; nome: string; quando_usar: string; prompt: string };

/** Lê a resposta do classificador ("2", "Vendas", "NENHUM") e devolve o especialista. */
export function parseRouterChoice(raw: string, specs: Specialist[]): Specialist | null {
  const t = (raw || "").trim().toLowerCase();
  if (!t || t.includes("nenhum")) return null;
  const n = t.match(/\d+/);
  if (n) {
    const s = specs[Number(n[0]) - 1];
    if (s) return s;
  }
  return specs.find((s) => t.includes(s.nome.trim().toLowerCase())) ?? null;
}

export function buildRouterPrompt(specs: Specialist[], atualId: string | null): string {
  const lista = specs
    .map((s, i) => `${i + 1}. ${s.nome}${s.id === atualId ? " (atendendo agora)" : ""} — ${s.quando_usar || "sem descrição"}`)
    .join("\n");
  return `Você é um distribuidor de atendimento. Leia a conversa e escolha qual especialista deve responder a última mensagem do cliente.
Especialistas:
${lista}
Se o assunto continua o mesmo, mantenha quem está atendendo. Se nenhum se encaixa, responda NENHUM.
Responda SOMENTE com o número do especialista ou NENHUM.`;
}

/** Aplica o prompt do especialista como prompt personalizado, integralmente. */
export function applySpecialist<T extends Record<string, any>>(cfg: T, spec: Specialist | null): T {
  if (!spec || !spec.prompt.trim()) return cfg;
  return { ...cfg, usar_prompt_personalizado: true, prompt_personalizado: spec.prompt };
}
