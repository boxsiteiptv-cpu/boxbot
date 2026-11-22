export const FILE_MAX_BYTES = 20 * 1024 * 1024;
export const DOCUMENT_BUCKET = "whatsapp-documents";

export interface DocumentAttachment {
  name: string;
  mime: string;
  size: number | null;
  path: string | null;
  error: string | null;
}

// WhatsApp may wrap documents sent with captions or ephemeral messages.
export function unwrapWhatsappMessage(message: any): any {
  let current = message ?? {};
  for (let i = 0; i < 8; i++) {
    const next = current.documentWithCaptionMessage?.message
      ?? current.ephemeralMessage?.message
      ?? current.viewOnceMessage?.message
      ?? current.viewOnceMessageV2?.message;
    if (!next) break;
    current = next;
  }
  return current;
}

export function extractWhatsappContent(message: any): { text: string; attachment: DocumentAttachment | null } {
  const msg = unwrapWhatsappMessage(message);
  const doc = msg.documentMessage || msg.imageMessage || msg.videoMessage || msg.audioMessage || msg.stickerMessage;
  const caption = msg.conversation || msg.extendedTextMessage?.text
    || msg.imageMessage?.caption || msg.videoMessage?.caption || doc?.caption || "";
  if (!doc) return { text: caption, attachment: null };
  const defaultName = msg.imageMessage ? "imagem.jpg" : msg.videoMessage ? "video.mp4"
    : msg.audioMessage ? "audio.ogg" : msg.stickerMessage ? "figurinha.webp" : "documento";
  const name = typeof doc.fileName === "string" && doc.fileName.trim() ? doc.fileName : defaultName;
  const fallbackMime = msg.imageMessage ? "image/jpeg" : msg.videoMessage ? "video/mp4"
    : msg.audioMessage ? "audio/ogg" : msg.stickerMessage ? "image/webp"
    : name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream";
  const mime = String(doc.mimetype || fallbackMime).split(";")[0]?.trim() || "application/octet-stream";
  const rawSize = typeof doc.fileLength === "object" ? doc.fileLength?.low : doc.fileLength;
  const size = Number(rawSize);
  const attachment: DocumentAttachment = {
    name, mime, size: Number.isFinite(size) && size > 0 ? size : null,
    path: null,
    error: size > FILE_MAX_BYTES ? "O arquivo ultrapassa o limite de 20 MB. Envie um arquivo menor; o original não foi cortado." : null,
  };
  return { text: caption || `[Documento recebido: ${name}]`, attachment };
}

export function decodeAttachment(base64: string): Uint8Array {
  const raw = base64.replace(/^data:[^,]*;base64,/, "").replace(/\s/g, "");
  if (raw.length > Math.ceil(FILE_MAX_BYTES / 3) * 4) throw new Error("O arquivo ultrapassa o limite de 20 MB. O original não foi cortado.");
  let binary: string;
  try { binary = atob(raw); } catch { throw new Error("O arquivo recebido está inválido. Solicite o reenvio."); }
  if (!binary.length) throw new Error("O arquivo recebido está vazio. Solicite o reenvio.");
  if (binary.length > FILE_MAX_BYTES) throw new Error("O arquivo ultrapassa o limite de 20 MB. O original não foi cortado.");
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}