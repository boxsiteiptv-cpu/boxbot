// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { calculatePauseUntil, isPauseActive, normalizeIaPauseMinutes } from "./ia-pause";

describe("pausa automática da IA após atendimento humano", () => {
  test("oferece somente 10, 20, 30 minutos ou 1 hora", () => {
    expect([10, 20, 30, 60].map(normalizeIaPauseMinutes)).toEqual([10, 20, 30, 60]);
    expect(normalizeIaPauseMinutes(45)).toBe(30);
    expect(normalizeIaPauseMinutes(null)).toBe(30);
  });

  test("calcula o retorno exatamente pelo tempo escolhido", () => {
    const now = new Date("2026-11-20T20:00:00.000Z");
    expect(calculatePauseUntil(10, now)).toBe("2026-11-20T20:10:00.000Z");
    expect(calculatePauseUntil(20, now)).toBe("2026-11-20T20:20:00.000Z");
    expect(calculatePauseUntil(30, now)).toBe("2026-11-20T20:30:00.000Z");
    expect(calculatePauseUntil(60, now)).toBe("2026-11-20T21:00:00.000Z");
  });

  test("mantém a pausa antes do prazo e retoma automaticamente depois dele", () => {
    const until = "2026-11-20T20:10:00.000Z";
    expect(isPauseActive(true, until, new Date("2026-11-20T20:09:59.999Z"))).toBe(true);
    expect(isPauseActive(true, until, new Date("2026-11-20T20:10:00.000Z"))).toBe(false);
    expect(isPauseActive(true, until, new Date("2026-11-20T20:11:00.000Z"))).toBe(false);
  });

  test("não reativa automaticamente pausa sem prazo, como descadastro", () => {
    expect(isPauseActive(true, null, new Date("2027-01-01T00:00:00.000Z"))).toBe(true);
    expect(isPauseActive(false, null)).toBe(false);
  });
});
