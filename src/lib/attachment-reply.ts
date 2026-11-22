import type { DocumentAttachment } from "./whatsapp-document";

interface AttachmentReplyDependencies {
  isPaused: () => Promise<boolean>;
  hasRecentHumanReply: () => Promise<boolean>;
  throttleReason: () => Promise<string | null>;
  send: (text: string) => Promise<unknown>;
  record: (text: string) => Promise<void>;
}

// Acknowledgement only: never send file bytes to text-only AI or infer settlement.
export async function acknowledgeAttachment(
  attachment: DocumentAttachment,
  dependencies: AttachmentReplyDependencies,
): Promise<string> {
  if (await dependencies.isPaused()) return "paused-contact";
  if (await dependencies.hasRecentHumanReply()) return "human-active";
  const throttled = await dependencies.throttleReason();
  if (throttled) return throttled;
  const text = attachment.error || !attachment.path
    ? attachment.error || "Recebi uma mensagem com arquivo, mas não consegui disponibilizá-lo para conferência. Por favor, envie o arquivo novamente."
    : "Recebi seu arquivo e ele está disponível para conferência pelo responsável. " +
      "Não analisei o conteúdo. Se for um comprovante, o pagamento ainda precisa ser conferido. " +
      "Como posso ajudar?";
  // Check again immediately before sending, including pauses made during the checks.
  if (await dependencies.isPaused()) return "paused-contact";
  await dependencies.send(text);
  await dependencies.record(text);
  return attachment.error || !attachment.path ? "attachment-unavailable" : "attachment-acknowledged";
}