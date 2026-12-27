// @ts-expect-error Bun is the project's test runner; its types are not installed.
import { expect, test } from "bun:test";
import { canTrack } from "./consent";

test("sem aviso, não libera tags em região que exige consentimento", async () => {
  const keys = ["window", "navigator", "localStorage"];
  const originals = keys.map((key) => Object.getOwnPropertyDescriptor(globalThis, key));
  try {
    Object.defineProperty(globalThis, "window", { configurable: true, value: { consentAskEverywhere: true } });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: {} });
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null } });
    expect(await canTrack("advertising")).toBe(false);
    expect(await canTrack("analytics")).toBe(false);
  } finally {
    keys.forEach((key, index) => {
      const descriptor = originals[index];
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
});