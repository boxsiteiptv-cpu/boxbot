export function becameWhatsappConnected(previous: string, next: string): boolean {
  return previous !== 'connected' && previous !== 'open' && next === 'connected';
}
export function whatsappAlertRecipients(masters: string[], owners: string[]): string[] {
  return [...new Set([...masters, ...owners].map(email => email.trim().toLowerCase()).filter(email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))];
}