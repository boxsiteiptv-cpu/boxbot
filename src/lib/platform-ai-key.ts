// Chave própria tem prioridade; chave do servidor exige autorização individual do Master.
export type OpenAiKeySource = "empresa" | "plataforma" | "nenhuma";

export function pickOpenAiKey(ownKey: string | null | undefined, platformKey: string | null | undefined, authorized = false): { key: string; source: OpenAiKeySource } {
  const own = (ownKey ?? "").trim();
  if (own) return { key: own, source: "empresa" };
  const platform = (platformKey ?? "").trim();
  if (authorized && platform) return { key: platform, source: "plataforma" };
  return { key: "", source: "nenhuma" };
}

export function isPlausibleOpenAiKey(value: string) {
  return /^sk-[A-Za-z0-9_-]{20,}$/.test(value.trim());
}
