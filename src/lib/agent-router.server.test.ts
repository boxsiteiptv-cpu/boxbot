// @ts-nocheck
import { test, expect } from "bun:test";
import { routeAgent } from "./agent-router.server";

const distributor = {
  id: "d",
  nome: "Distribuidor",
  quando_usar: "Recebe todas as mensagens",
  prompt: "PROMPT DO DISTRIBUIDOR SEM CORTES",
};
const vendas = {
  id: "v",
  nome: "AGENTE 01 --- VENDAS E RENOVAÇÃO",
  quando_usar: "Preços e renovação",
  prompt: "PROMPT DE VENDAS SEM CORTES",
};

function dbWith(rows: unknown[]) {
  return {
    from(table: string) {
      if (table !== "agent_specialist") throw new Error(`Tabela inesperada: ${table}`);
      const query = {
        select: () => query,
        eq: () => query,
        order: async () => ({ data: rows }),
      };
      return query;
    },
  };
}

test("distribuidor aciona Vendas e entrega somente o prompt de Vendas ao atendimento", async () => {
  let routerPrompt = "";
  let conversa = "";
  const result = await routeAgent(
    dbWith([distributor, vendas]),
    "company-1",
    null,
    { distribuidor_ativo: true, prompt_personalizado: "PROMPT ANTIGO", usar_prompt_personalizado: true },
    [{ direcao: "entrada", texto: "Quero renovar por seis meses" }],
    async (prompt, history) => {
      routerPrompt = prompt;
      conversa = history;
      return "1";
    },
  );

  expect(routerPrompt).toContain(distributor.prompt);
  expect(routerPrompt).toContain("1. AGENTE 01 --- VENDAS E RENOVAÇÃO");
  expect(conversa).toContain("Cliente: Quero renovar por seis meses");
  expect(result.specialist?.id).toBe("v");
  expect(result.cfg.prompt_personalizado).toBe(vendas.prompt);
  expect(result.cfg.usar_prompt_personalizado).toBe(true);
});

test("sem especialista adequado, o distribuidor responde o fallback com seu prompt completo", async () => {
  const result = await routeAgent(
    dbWith([distributor, vendas]),
    "company-1",
    null,
    { distribuidor_ativo: true },
    [{ direcao: "entrada", texto: "Olá" }],
    async () => "NENHUM",
  );

  expect(result.specialist?.id).toBe("d");
  expect(result.cfg.prompt_personalizado).toBe(distributor.prompt);
  expect(result.cfg.usar_prompt_personalizado).toBe(true);
});

test("distribuidor desligado mantém o atendimento atual", async () => {
  const cfg = { distribuidor_ativo: false, prompt_personalizado: "ORIGINAL" };
  const result = await routeAgent(dbWith([distributor, vendas]), "company-1", null, cfg, [], async () => {
    throw new Error("Não deveria classificar");
  });
  expect(result.cfg).toBe(cfg);
  expect(result.specialist).toBeNull();
});

test("pedido de usuário e senha vai direto ao Agente 10 mesmo com outro agente na conversa", async () => {
  const agente03 = { id: "a03", nome: "AGENTE 03 --- ACESSO", quando_usar: "Acesso e cadastro", prompt: "PROMPT 03" };
  const agente10 = {
    id: "a10",
    nome: "AGENTE 10 --- Envia midia",
    quando_usar: "DIRETO: usuário, usuario, senha; enviar mídia ou link quando necessário",
    prompt: "Quando o cliente receber uma mensagem pedindo usuario e senha, enviar a seguinte imagem:\nhttps://i.postimg.cc/Pq1Hqxzj/newerro.jpg",
  };
  let savedRoute = "";
  const db = {
    from(table: string) {
      if (table === "agent_specialist") {
        const query = { select: () => query, eq: () => query, order: async () => ({ data: [distributor, agente03, agente10] }) };
        return query;
      }
      if (table === "conversation_route") {
        const query = {
          select: () => query,
          eq: () => query,
          maybeSingle: async () => ({ data: { specialist_id: "a03" } }),
          upsert: async (row: any) => { savedRoute = row.specialist_id; return { error: null }; },
        };
        return query;
      }
      throw new Error(`Tabela inesperada: ${table}`);
    },
  };
  const result = await routeAgent(
    db,
    "company-1",
    "5511999999999",
    { distribuidor_ativo: true },
    [{ direcao: "entrada", texto: "Recebi uma mensagem pedindo usuario e senha" }],
    async () => { throw new Error("Regra direta não deveria chamar o classificador"); },
  );
  expect(result.specialist?.id).toBe("a10");
  expect(result.cfg.prompt_personalizado).toBe(agente10.prompt);
  expect(savedRoute).toBe("a10");
});
