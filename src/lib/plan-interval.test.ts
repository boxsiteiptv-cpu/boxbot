// @ts-nocheck -- bun:test types are not installed in this project
import { describe, expect, it } from "bun:test";
import { planIntervalLabel } from "./plan-interval";

describe("período do plano", () => {
  it("apresenta o plano Prata como semestral", () => {
    expect(planIntervalLabel("semester")).toBe("semestre");
  });

  it("mantém os períodos mensal e anual", () => {
    expect(planIntervalLabel("month")).toBe("mês");
    expect(planIntervalLabel("year")).toBe("ano");
  });
});
