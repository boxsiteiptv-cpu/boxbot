/** Mantém um indicador de digitação breve sem atrasar demais a entrega. */
export function typingDelayMs(text: string): number {
  const length = text.trim().length;
  return Math.min(1200, 250 + length * 8);
}
