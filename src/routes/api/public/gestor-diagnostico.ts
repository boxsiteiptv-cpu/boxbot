import { createFileRoute } from "@tanstack/react-router";

// Temporary reachability check: fixed address, no key, returns only status and failure reason.
const URL_ = "https://gestor.gestortecpro.com/api/v1/clientes?per_page=1";

async function attempt(init: RequestInit) {
  const started = Date.now();
  try {
    const response = await fetch(URL_, init);
    const type = response.headers.get("content-type") ?? "";
    const text = (await response.text()).slice(0, 4000);
    const code = /error code:?\s*(\d{3,4})/i.exec(text)?.[1] ?? null;
    const blocked = /you have been blocked|Just a moment|Attention Required/i.exec(text)?.[0] ?? null;
    return { status: response.status, type: type.split(";")[0], code, blocked, server: response.headers.get("server"), ms: Date.now() - started };
  } catch (cause) {
    return { error: cause instanceof Error ? `${cause.name}: ${cause.message.slice(0, 200)}` : "unknown", ms: Date.now() - started };
  }
}

export const Route = createFileRoute("/api/public/gestor-diagnostico")({
  server: {
    handlers: {
      GET: async () => {
        const headers = { Authorization: "Bearer diagnostico", "X-Device-Id": "diagnostico", Accept: "application/json" };
        const ua = (value: string) => attempt({ method: "GET", headers: { ...headers, "User-Agent": value }, signal: AbortSignal.timeout(12000), redirect: "manual" });
        const [asApp, boxbot, browser, curl, noAuth] = await Promise.all([
          attempt({ method: "GET", headers, signal: AbortSignal.timeout(12000), redirect: "manual" }),
          ua("Boxbot/1.0 (+https://boxbotplataforma.com.br)"),
          ua("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"),
          ua("curl/8.5.0"),
          attempt({ method: "GET", headers: { Accept: "application/json", "User-Agent": "Boxbot/1.0" }, redirect: "manual" }),
        ]);
        return Response.json({ asApp, boxbot, browser, curl, noAuth }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
