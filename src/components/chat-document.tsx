import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { downloadWhatsappPdf } from "@/lib/whatsapp-document.functions";
import type { DocumentAttachment } from "@/lib/whatsapp-document";

export function ChatDocument({ attachment, messageId, companyId }: { attachment: DocumentAttachment; messageId: string; companyId: string }) {
  const download = useServerFn(downloadWhatsappPdf);
  const [loading, setLoading] = useState(false);
  async function handleDownload() {
    setLoading(true);
    try {
      const result = await download({ data: { messageId, companyId } });
      const link = document.createElement("a");
      link.href = result.url;
      link.rel = "noopener noreferrer";
      link.click();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível baixar o PDF."); }
    finally { setLoading(false); }
  }
  return <div className="mt-2 flex flex-col gap-2 min-w-0">
    <div className="flex items-start gap-2"><FileText className="size-5 shrink-0 text-muted-foreground" /><span className="break-all font-medium">{attachment.name}</span></div>
    <div className="text-xs text-muted-foreground">PDF{attachment.size ? ` · ${(attachment.size / 1024 / 1024).toFixed(2)} MB` : ""}</div>
    {attachment.error && <p className="text-xs text-destructive break-words">{attachment.error}</p>}
    <Button type="button" size="sm" variant="outline" disabled={loading || attachment.mime !== "application/pdf"} onClick={() => void handleDownload()}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} {loading ? "Obtendo PDF…" : "Baixar PDF"}
    </Button>
  </div>;
}