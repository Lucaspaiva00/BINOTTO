import { useEffect, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "./button";
import { toast } from "sonner";
export type PdfDocument = { blob: Blob; filename: string };
export function PdfPreview({ document: pdf, onClose, title = "Prévia do PDF", controls, confirmAction, busy = false, shareDisabled = false }: {
  document: PdfDocument | undefined; onClose: () => void; title?: string;
  controls?: ReactNode; confirmAction?: ReactNode; busy?: boolean; shareDisabled?: boolean;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!pdf) { setUrl(""); return; }
    const type = pdf.blob.type.startsWith("image/") ? pdf.blob.type : "application/pdf";
    const address = URL.createObjectURL(new Blob([pdf.blob], {type}));
    setUrl(address);
    return () => URL.revokeObjectURL(address);
  }, [pdf]);
  async function share() {
    if (!pdf || busy || shareDisabled) return;
    const file = new File([pdf.blob], pdf.filename, {type:pdf.blob.type.startsWith("image/") ? pdf.blob.type : "application/pdf"});
    if (navigator.canShare?.({files:[file]}) && navigator.share) {
      try { await navigator.share({files:[file]}); }
      catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) toast.error("Não foi possível encaminhar o documento."); }
    } else {
      const link = window.document.createElement("a");
      link.href = url; link.download = pdf.filename; link.click();
      toast.info("Documento salvo para encaminhamento pelo aplicativo de sua preferência.");
    }
  }
  return <Dialog.Root open={Boolean(pdf)} onOpenChange={open => {if (!open && !busy) onClose();}}>
    <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-black"/>
      <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-[101] flex h-dvh w-screen flex-col bg-card p-2 sm:p-4">
        <Dialog.Title className="px-2 pb-2 text-lg font-semibold">{title}</Dialog.Title>
        {url && (pdf?.blob.type.startsWith("image/") ? <div className="min-h-0 flex-1 overflow-auto bg-white"><img src={url} alt={title} className="mx-auto h-auto max-w-full" /></div> : <iframe key={url} title={title} src={url + "#view=FitH&toolbar=0"} className="min-h-0 w-full flex-1 bg-white" />)}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 p-2">
          {controls && <div className="mr-auto flex flex-wrap items-center gap-3">{controls}</div>}
          <Button variant="outline" disabled={busy} onClick={onClose}>Fechar</Button>
          <Button disabled={!url || busy || shareDisabled} onClick={share}>{pdf?.blob.type.startsWith("image/") ? "Encaminhar imagem" : "Encaminhar PDF"}</Button>
          {confirmAction}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
