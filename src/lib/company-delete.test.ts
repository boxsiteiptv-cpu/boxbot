// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { isCompanyDeletionConfirmed } from "./company-delete";

describe("confirmação de exclusão de empresa", () => {
  test("exige o nome exato da empresa que será excluída", () => {
    expect(isCompanyDeletionConfirmed("Lojastiko", "Lojastiko")).toBe(true);
    expect(isCompanyDeletionConfirmed("Lojastiko", "Boxbot")).toBe(false);
    expect(isCompanyDeletionConfirmed("Lojastiko", "lojastiko")).toBe(false);
  });

  test("ignora somente espaços nas extremidades e rejeita confirmação vazia", () => {
    expect(isCompanyDeletionConfirmed("Lojastiko", "  Lojastiko  ")).toBe(true);
    expect(isCompanyDeletionConfirmed("Lojastiko", "")).toBe(false);
    expect(isCompanyDeletionConfirmed("", "")).toBe(false);
  });
});
