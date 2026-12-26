// Regra de qual chave do GPT uma empresa usa: a própria, quando preenchida; senão, a da plataforma (Master).
export type OpenAiKeySource = "empresa" | "plataforma" | "nenhuma";

export function pickOpenAiKey(ownKey: string | null | undefined, platformKey: string | null | undefined): { key: string; source: OpenAiKeySource } {
  const own = (ownKey ?? "").trim();
  if (own) return { key: own, source: "empresa" };
  const platform = (platformKey ?? "").trim();
  if (platform) return { key: platform, source: "plataforma" };
  return { key: "", source: "nenhuma" };
}

export function isPlausibleOpenAiKey(value: string) {
  return /^sk-[A-Za-z0-9_-]{20,}$/.test(value.trim());
}
