import { normalizeInstanceLimit } from "./whatsapp-instances";

export function planUsageLimits(limits?: { instancias?: number; usuarios?: number; contatos?: number; mensagens?: number } | null) {
  return {
    instancias: normalizeInstanceLimit(limits?.instancias),
    usuarios: limits?.usuarios ?? 1,
    contatos: limits?.contatos ?? 1000,
    mensagens: limits?.mensagens ?? 1500,
  };
}