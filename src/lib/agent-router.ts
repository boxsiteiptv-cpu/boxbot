export type Specialist = { id: string; nome: string; quando_usar: string; prompt: string; envia_midia?: boolean | null };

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

export function isDistributor(spec: Specialist): boolean {
  const nome = spec.nome.trim().toLocaleLowerCase("pt-BR");
  return nome.includes("distribuidor") || nome.includes("orquestrador");
}

export function splitDistributor(specs: Specialist[]): {
  distributor: Specialist | null;
  specialists: Specialist[];
} {
  const distributor = specs.find(isDistributor) ?? null;
  return { distributor, specialists: specs.filter((s) => s.id !== distributor?.id) };
}

function normalizeRouteText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

/** Regra opcional "DIRETO: termo 1, termo 2" em Quando usar; não chama o classificador. */
export function findDirectSpecialist(specs: Specialist[], message: string): Specialist | null {
  const text = normalizeRouteText(message);
  for (const spec of specs) {
    const rule = spec.quando_usar.match(/^\s*direto\s*:\s*([^;\n]+)/i)?.[1];
    if (!rule) continue;
    const terms = rule.split(",").map(normalizeRouteText).map((term) => term.trim()).filter(Boolean);
    if (terms.some((term) => text.includes(term))) return spec;
  }
  return null;
}

export function buildRouterPrompt(
  specs: Specialist[],
  atualId: string | null,
  distributor?: Specialist | null,
): string {
  const lista = specs
    .map((s, i) => `${i + 1}. ${s.nome}${s.id === atualId ? " (atendendo agora)" : ""} — ${s.quando_usar || "sem descrição"}`)
    .join("\n");
  return `${distributor?.prompt.trim() || "Você é um distribuidor de atendimento."}

Especialistas realmente cadastrados e disponíveis nesta empresa:
${lista}
Leia a conversa e escolha quem deve responder à última mensagem do cliente. Considere somente os especialistas listados acima; agentes mencionados no prompt, mas não cadastrados, não estão disponíveis.
Se o assunto continua o mesmo, mantenha quem está atendendo. Se nenhum se encaixa, responda NENHUM.
Responda SOMENTE com o número do especialista ou NENHUM. Não atenda o cliente e não explique a escolha.`;
}

/** Aplica o prompt do especialista como prompt personalizado, integralmente. */
export function applySpecialist<T extends Record<string, any>>(cfg: T, spec: Specialist | null): T {
  if (!spec || !spec.prompt.trim()) return cfg;
  return { ...cfg, usar_prompt_personalizado: true, prompt_personalizado: spec.prompt };
}
