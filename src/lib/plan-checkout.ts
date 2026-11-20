export function planCheckoutUrl(value: string | null | undefined): string | null {
  const url = value?.trim() ?? "";
  return url || null;
}
