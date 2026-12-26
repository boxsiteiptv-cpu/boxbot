// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { companyAccountsToDelete, companyOwnerAccountsToDelete, isCompanyDeletionConfirmed } from "./company-delete";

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

describe("exclusão do acesso do responsável", () => {
  test("exclui o responsável registrado na criação se o vínculo estiver ausente", () => {
    expect(companyOwnerAccountsToDelete({
      companyId: "empresa", memberships: [], protectedUserIds: [], createdBy: "responsavel",
    })).toEqual(["responsavel"]);
  });

  test("não exclui criador Master nem transforma membro da equipe em responsável", () => {
    expect(companyOwnerAccountsToDelete({
      companyId: "empresa", memberships: [], protectedUserIds: ["master"], createdBy: "master",
    })).toEqual([]);
    expect(companyOwnerAccountsToDelete({
      companyId: "empresa", createdBy: "equipe", protectedUserIds: [],
      memberships: [{ user_id: "equipe", company_id: "empresa", role: "admin" }],
    })).toEqual([]);
  });

  test("prefere o responsável atual e não exclui o antigo criador", () => {
    expect(companyOwnerAccountsToDelete({
      companyId: "empresa", createdBy: "antigo", protectedUserIds: [],
      memberships: [{ user_id: "atual", company_id: "empresa", role: "owner" }],
    })).toEqual(["atual"]);
  });

  test("exclui o responsável mesmo quando o mesmo login acessa outra empresa", () => {
    const accounts = companyOwnerAccountsToDelete({
      companyId: "empresa-excluida",
      memberships: [
        { user_id: "responsavel", company_id: "empresa-excluida", role: "owner" },
        { user_id: "responsavel", company_id: "outra-empresa", role: "owner" },
        { user_id: "atendente", company_id: "empresa-excluida", role: "atendente" },
      ],
      protectedUserIds: [],
    });
    expect(accounts).toEqual(["responsavel"]);
  });

  test("preserva a equipe e o responsável quando sua conta é Master", () => {
    const accounts = companyOwnerAccountsToDelete({
      companyId: "empresa-excluida",
      memberships: [
        { user_id: "dono-master", company_id: "empresa-excluida", role: "owner" },
        { user_id: "administrador", company_id: "empresa-excluida", role: "admin" },
        { user_id: "atendente", company_id: "empresa-excluida", role: "atendente" },
      ],
      protectedUserIds: ["dono-master"],
    });
    expect(accounts).toEqual([]);
  });

  test("não repete a exclusão quando o responsável tem vínculo duplicado", () => {
    const accounts = companyOwnerAccountsToDelete({
      companyId: "empresa-excluida",
      memberships: [
        { user_id: "responsavel", company_id: "empresa-excluida", role: "owner" },
        { user_id: "responsavel", company_id: "empresa-excluida", role: "owner" },
      ],
      protectedUserIds: [],
    });
    expect(accounts).toEqual(["responsavel"]);
  });
});

describe("exclusão de todos os logins da empresa", () => {
  test("exclui responsável, administrador e atendente da empresa excluída", () => {
    expect(companyAccountsToDelete({
      companyId: "empresa",
      protectedUserIds: [],
      memberships: [
        { user_id: "responsavel", company_id: "empresa", role: "owner" },
        { user_id: "administrador", company_id: "empresa", role: "admin" },
        { user_id: "atendente", company_id: "empresa", role: "atendente" },
      ],
    })).toEqual(["responsavel", "administrador", "atendente"]);
  });

  test("preserva conta Master e equipe que ainda acessa outra empresa", () => {
    expect(companyAccountsToDelete({
      companyId: "empresa",
      protectedUserIds: ["master"],
      memberships: [
        { user_id: "master", company_id: "empresa", role: "admin" },
        { user_id: "compartilhado", company_id: "empresa", role: "atendente" },
        { user_id: "compartilhado", company_id: "outra", role: "atendente" },
        { user_id: "atendente", company_id: "empresa", role: "atendente" },
      ],
    })).toEqual(["atendente"]);
  });

  test("não exclui logins que pertencem somente a outra empresa", () => {
    expect(companyAccountsToDelete({
      companyId: "empresa",
      protectedUserIds: [],
      memberships: [{ user_id: "alheio", company_id: "outra", role: "owner" }],
    })).toEqual([]);
  });
});
