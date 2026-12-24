// @ts-nocheck -- bun:test types are not installed in this project
import { describe, expect, it } from "bun:test";
import { assertGestorAccess, encryptGestorKey, decryptGestorKey, probeGestorConnection } from "./gestor-tec-pro.server";
import { gestorSaveSchema } from "./gestor-tec-pro";

const companyA = "11111111-1111-4111-8111-111111111111";
const companyB = "22222222-2222-4222-8222-222222222222";
// Synthetic inputs only; never use or print real keys.
const sample = "test-only-value";
const secret = "test-only-encryption-material";

describe("Gestor Tec Pro individual por empresa", () => {
  it("recupera integralmente a chave apenas no contexto da mesma empresa", async () => {
    const stored = await encryptGestorKey(sample, companyA, secret);
    expect(await decryptGestorKey(stored, companyA, secret) === sample).toBe(true);
    await expect(decryptGestorKey(stored, companyB, secret)).rejects.toThrow();
  });
  it("recusa administradores de outra empresa e atendentes", async () => {
    const db = { rpc: async (name, args) => ({ error: null, data: name === "has_company_role" && args._company_id === companyA }) };
    await expect(assertGestorAccess(db, companyA)).resolves.toBeUndefined();
    await expect(assertGestorAccess(db, companyB)).rejects.toThrow("permissão");
    await expect(assertGestorAccess({ rpc: async () => ({ error: null, data: false }) }, companyA)).rejects.toThrow("permissão");
  });
  it("recusa erros na verificação de permissões mesmo para Master", async () => {
    await expect(assertGestorAccess({ rpc: async () => ({ error: {}, data: true }) }, companyA)).rejects.toThrow("permissão");
  });
  it("testa sem escrever no gestor e não retorna dados de clientes", async () => {
    let method, device, path;
    const result = await probeGestorConnection(sample, companyA, async (url, init) => {
      method = init.method; device = init.headers["X-Device-Id"]; path = url;
      return Response.json({ data: [{ nome: "Cliente sintético" }] });
    });
    expect(method).toBe("GET"); expect(device).toBe(companyA);
    expect(path).toBe("https://gestor.gestortecpro.com/api/v1/clientes?per_page=1");
    expect(Object.keys(result)).toEqual(["ok", "message"]);
  });
  it("mostra o bloqueio de assinatura da API sem expor resposta do serviço", async () => {
    await expect(probeGestorConnection(sample, companyA, async () => new Response("private-provider-data", { status: 402 })))
      .rejects.toThrow("assinatura da API está inativa");
  });
  it("não aceita resposta incompatível como conexão válida", async () => {
    await expect(probeGestorConnection(sample, companyA, async () => new Response("<html>blocked</html>", { status: 403, headers: { "content-type": "text/html" } })))
      .rejects.toThrow("bloqueou o servidor");
    await expect(probeGestorConnection(sample, companyA, async () => Response.json({ erro: "x" }, { status: 403 })))
      .rejects.toThrow("clientes:read");
    await expect(probeGestorConnection(sample, companyA, async () => Response.json({ erro: "x" }))).rejects.toThrow("incompatível");
  });
  it("recusa chaves muito grandes em vez de cortar", () => {
    expect(gestorSaveSchema.safeParse({ companyId: companyA, apiKey: "x".repeat(8193) }).success).toBe(false);
    expect(gestorSaveSchema.safeParse({ companyId: companyA, apiKey: "x".repeat(8192) }).success).toBe(true);
  });
});

import { gestorIntent, verifiedGestorPhone, sameGestorPhone } from "./gestor-tec-pro";
import { lookupGestorReply, getGestorWhatsappReply } from "./gestor-tec-pro.server";

describe("consulta e envio de acesso", () => {
  it("distingue pedido de acesso de problema de aplicativo com mídia", () => {
    expect(gestorIntent("qual meu usuário e minha senha?")).toBe("access");
    expect(gestorIntent("quando vence meu plano?")).toBe("subscription");
    expect(gestorIntent("minha TV LG pede usuário e senha")).toBeNull();
    expect(gestorIntent("qual aplicativo uso na Roku?")).toBeNull();
  });
  it("usa o telefone verificado, nunca o identificador LID ou número do texto", () => {
    expect(verifiedGestorPhone({ remoteJid: "123456789012345@lid", remoteJidAlt: "5511999990000@s.whatsapp.net" })).toBe("5511999990000");
    expect(verifiedGestorPhone({ remoteJid: "123456789012345@lid" })).toBeNull();
    expect(sameGestorPhone("+55 (11) 99999-0000", "5511999990000")).toBe(true);
    expect(sameGestorPhone("5511988880000", "5511999990000")).toBe(false);
    expect(sameGestorPhone("11999990000", "5511999990000")).toBe(true);
    expect(sameGestorPhone("11988880000", "5511999990000")).toBe(false);
    expect(sameGestorPhone("999990000", "5511999990000")).toBe(false);
  });
  it("não consulta detalhe de cliente pertencente a outro número", async () => {
    let calls = 0;
    const parts = await lookupGestorReply(sample, companyA, "5511999990000", "access", async () => {
      calls++; return Response.json({ data: [{ id: 1, whatsapp: "5511988880000" }] });
    });
    expect(calls).toBe(1); expect(parts[0]).toContain("Não encontrei");
  });
  it("reconfere o telefone do detalhe antes de enviar qualquer acesso", async () => {
    let calls = 0;
    const parts = await lookupGestorReply(sample, companyA, "5511999990000", "access", async () => {
      calls++; return Response.json(calls === 1 ? { data: [{ id: 1, whatsapp: "5511999990000" }] }
        : { whatsapp: "5511988880000", servicos: [{ usuario: "synthetic", senha: "synthetic" }] });
    });
    expect(parts[0]).toContain("Nenhum acesso foi enviado");
  });
  it("inclui acesso somente em pedidos de acesso, sem alterar serviços", async () => {
    for (const intent of ["access", "subscription"]) {
      const parts = await lookupGestorReply(sample, companyA, "5511999990000", intent, async (url, init) => {
        expect(init.method).toBe("GET");
        return Response.json(url.includes("?telefone=") ? { data: [{ id: 1, whatsapp: "5511999990000" }] } :
          { whatsapp: "5511999990000", servicos: [{ plano: "Mensal", vencimento: "2027-01-31", situacao: "ativo", usuario: "synthetic-user", senha: "synthetic-password" }] });
      });
      expect(parts[0].includes("Usuário:")).toBe(intent === "access");
      expect(parts[0]).toContain("2027-01-31");
    }
  });
  it("seleciona a conexão da empresa recebida, sem fallback global", async () => {
    let selected;
    const db = { from: () => ({ select: () => ({ eq: (column, id) => {
      selected = id; return { maybeSingle: async () => ({ data: null, error: null }) };
    } }) }) };
    expect(await getGestorWhatsappReply(db, companyB, {}, "qual meu usuário?", companyB)).toBeNull();
    expect(selected).toBe(companyB);
  });
  it("responde os dois cadastros do mesmo WhatsApp, inclusive o vencido", async () => {
    for (const intent of ["access", "subscription"]) {
      const parts = await lookupGestorReply(sample, companyA, "5511999990000", intent, async (url) => {
        if (url.includes("?telefone=")) return Response.json({ data: [
          { id: 1, whatsapp: "5511999990000" }, { id: 2, whatsapp: "11999990000" }, { id: 3, whatsapp: "5511988880000" },
        ] });
        const id = Number(url.split("/").pop());
        expect([1, 2]).toContain(id);
        return Response.json({ whatsapp: "11999990000", nome: `Cliente ${id}`, servicos: [{
          plano: `Plano ${id}`, vencimento: `2027-01-0${id}`, situacao: id === 1 ? "ativo" : "vencido",
          usuario: `synthetic-user-${id}`, senha: `synthetic-password-${id}`,
        }] });
      });
      expect(parts).toHaveLength(2);
      expect(parts[0]).toContain("Cadastro 1 — Cliente 1");
      expect(parts[1]).toContain("Cadastro 2 — Cliente 2");
      expect(parts[0]).toContain("2027-01-01");
      expect(parts[1]).toContain("Situação: vencido");
      expect(parts[0].includes("synthetic-password-1")).toBe(intent === "access");
      expect(parts[1].includes("synthetic-password-2")).toBe(intent === "access");
    }
  });
  it("não envia dados parciais se o segundo detalhe pertencer a outro WhatsApp", async () => {
    const parts = await lookupGestorReply(sample, companyA, "5511999990000", "access", async (url) => {
      if (url.includes("?telefone=")) return Response.json({ data: [1, 2].map(id => ({ id, whatsapp: "5511999990000" })) });
      return Response.json({ whatsapp: url.endsWith("/1") ? "5511999990000" : "5511988880000",
        servicos: [{ usuario: "synthetic-user", senha: "synthetic-password" }] });
    });
    expect(parts).toHaveLength(1);
    expect(parts[0]).toContain("Nenhum acesso foi enviado");
    expect(parts.join(" ")).not.toContain("synthetic-password");
  });
  it("lê as páginas dos cadastros e evita repetir o mesmo cadastro", async () => {
    const details = [];
    const parts = await lookupGestorReply(sample, companyA, "5511999990000", "subscription", async (url) => {
      if (url.includes("?telefone=")) {
        const page = Number(new URL(url).searchParams.get("page"));
        return Response.json({ data: (page === 1 ? [1] : [1, 2]).map(id => ({ id, whatsapp: "5511999990000" })),
          meta: { pagina: page, ultima_pagina: 2 } });
      }
      details.push(url.split("/").pop());
      return Response.json({ whatsapp: "5511999990000", servicos: [{ plano: "Mensal" }] });
    });
    expect(parts).toHaveLength(2);
    expect(details).toEqual(["1", "2"]);
  });
  it("recusa excesso sem enviar acessos parcialmente", async () => {
    const parts = await lookupGestorReply(sample, companyA, "5511999990000", "access", async (url) => {
      if (url.includes("?telefone=")) return Response.json({ data: [1, 2].map(id => ({ id, whatsapp: "5511999990000" })) });
      return Response.json({ whatsapp: "5511999990000", servicos: Array.from({ length: 6 }, () => ({ usuario: "synthetic", senha: "synthetic" })) });
    });
    expect(parts).toHaveLength(1);
    expect(parts[0]).toContain("Nada foi cortado nem enviado parcialmente");
    expect(parts[0]).not.toContain("Senha:");
  });
});

import { isGestorCompany } from "./gestor-tec-pro.server";
it("reserva o Gestor Tec Pro somente à empresa Boxbot configurada", () => {
  expect(isGestorCompany(companyA, companyA)).toBe(true);
  expect(isGestorCompany(companyB, companyA)).toBe(false);
  expect(isGestorCompany(companyA, "")).toBe(false);
});

import { protectedOutboundEchoText, consumeAppOutboundEcho } from './app-outbound.server';
it('envio protegido é reconhecido sem guardar o acesso em texto no eco', async () => {
  const stored = await protectedOutboundEchoText('synthetic-access');
  expect(stored === 'synthetic-access').toBe(false);
  let matched = false;
  const query = { select() { return this; }, eq() { return this; }, in(_field, values) { matched = values.includes(stored); return this; },
    gte() { return this; }, order() { return this; }, limit() { return this; }, async maybeSingle() { return { data: matched ? { id: 'synthetic' } : null, error: null }; },
    delete() { return this; } };
  expect(await consumeAppOutboundEcho({ from: () => query }, companyA, '5511999990000', 'synthetic-access')).toBe(true);
});

describe("gestor request options", () => {
  it("uses only options the published server accepts and refuses a redirect", async () => {
    const { probeGestorConnection } = await import("./gestor-tec-pro.server");
    let seen: RequestInit | undefined;
    const fetcher = (async (_url: unknown, init?: RequestInit) => { seen = init; return new Response(null, { status: 302, headers: { location: "https://example.com" } }); }) as typeof fetch;
    await expect(probeGestorConnection("key", "device", fetcher)).rejects.toThrow("não concluiu a consulta");
    expect(seen?.redirect).toBe("manual");
    expect(seen && "cache" in seen).toBe(false);
  });
});

it("recusa chave com caracteres que não cabem em um cabeçalho", () => {
  const companyId = "ff39dbe8-acc9-427b-aa33-e9e09e22b46b";
  expect(gestorSaveSchema.safeParse({ companyId, apiKey: "abc••••••" }).success).toBe(false);
  expect(gestorSaveSchema.safeParse({ companyId, apiKey: "chave-ção" }).success).toBe(false);
  expect(gestorSaveSchema.safeParse({ companyId, apiKey: "gtp_live_Ab12-_.|9" }).success).toBe(true);
});
