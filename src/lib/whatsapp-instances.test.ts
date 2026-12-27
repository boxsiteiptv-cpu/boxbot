// @ts-expect-error Bun is the project's test runner; its types are not installed.
import { describe, expect, test } from "bun:test";
import {
  aggregateWhatsappStatus,
  canAddWhatsappInstance,
  deriveWhatsappInstanceName,
  normalizeInstanceLimit,
  pickPreferredInstance,
} from "./whatsapp-instances";

describe("whatsapp-instances", () => {
  test("normaliza limites de plano (Mensal 1, Semestral 6, Anual 12) e bloqueia valores menores que 1", () => {
    expect(normalizeInstanceLimit(1)).toBe(1);
    expect(normalizeInstanceLimit(6)).toBe(6);
    expect(normalizeInstanceLimit(12)).toBe(12);
    expect(normalizeInstanceLimit(0)).toBe(1);
    expect(normalizeInstanceLimit(-3)).toBe(1);
    expect(normalizeInstanceLimit(null)).toBe(1);
  });

  test("permite adicionar número somente abaixo do limite do plano", () => {
    expect(canAddWhatsappInstance(0, 1)).toBe(true);
    expect(canAddWhatsappInstance(1, 1)).toBe(false);
    expect(canAddWhatsappInstance(5, 6)).toBe(true);
    expect(canAddWhatsappInstance(6, 6)).toBe(false);
    expect(canAddWhatsappInstance(11, 12)).toBe(true);
    expect(canAddWhatsappInstance(12, 12)).toBe(false);
  });

  test("agrega status da empresa como conectado se qualquer número estiver conectado", () => {
    expect(aggregateWhatsappStatus([])).toBe("disconnected");
    expect(aggregateWhatsappStatus([{ status: "disconnected" }, { status: "connecting" }])).toBe("connecting");
    expect(aggregateWhatsappStatus([{ status: "disconnected" }, { status: "connected" }])).toBe("connected");
  });

  test("escolhe o mesmo número que recebeu a conversa quando conectado, senão outro conectado", () => {
    const rows = [
      { instance_name: "inst_1", status: "connected" },
      { instance_name: "inst_2", status: "connected" },
      { instance_name: "inst_3", status: "disconnected" },
    ];
    expect(pickPreferredInstance(rows, "inst_2")?.instance_name).toBe("inst_2");
    expect(pickPreferredInstance(rows, "inst_3")?.instance_name).toBe("inst_1");
    expect(pickPreferredInstance(rows, null)?.instance_name).toBe("inst_1");
    expect(pickPreferredInstance([], "inst_1")).toBeNull();
  });

  test("gera nome legado para a primeira instância e nomes únicos para as adicionais", () => {
    const cid = "ff39dbe8-acc9-427b-aa33-e9e09e22b46b";
    const first = deriveWhatsappInstanceName(cid, []);
    expect(first).toBe("atendezap_ff39dbe8acc9427b");
    const second = deriveWhatsappInstanceName(cid, [first], () => "a1b2c3");
    expect(second).toBe("atendezap_ff39dbe8acc9_a1b2c3");
    expect(second).not.toBe(first);
  });
});