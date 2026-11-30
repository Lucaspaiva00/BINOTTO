import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, Trash2, Upload } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { userService } from "@/services/userService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import type { OficinaDocument } from "@/types/user";

type Props = { userId: number };

export default function OficinaDocumentsTab({ userId }: Props) {
  const [documents, setDocuments] = useState<OficinaDocument[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<"pdf" | "image" | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingVisibility, setSavingVisibility] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = documents.find((doc) => doc.id === selectedId) ?? null;

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await userService.listDocuments(userId);
      setDocuments(data);
      setSelectedId((current) => data.some((doc) => doc.id === current) ? current : data[0]?.id ?? null);
    } catch (error) { toast.error(getApiErrorMessage(error)); }
    finally { setLoading(false); }
  }, [userId]);

  useEffect(() => { void loadDocuments(); }, [loadDocuments]);
  useEffect(() => {
    if (!selected) { setPreviewUrl(null); setPreviewType(null); return; }
    let active = true;
    let objectUrl: string | null = null;
    setLoadingPreview(true);
    setPreviewUrl(null);
    const extension = (selected.nome || "").split(".").pop()?.toLowerCase();
    const type = extension === "pdf" || selected.mime_type?.includes("pdf") ? "pdf"
      : ["png", "jpg", "jpeg"].includes(extension ?? "") || selected.mime_type?.startsWith("image/") ? "image" : null;
    setPreviewType(type);
    userService.downloadDocument(userId, selected.id).then((blob) => {
      if (blob.type.includes("application/json")) throw new Error("Não foi possível abrir o documento.");
      objectUrl = URL.createObjectURL(new Blob([blob], { type: type === "pdf" ? "application/pdf" : selected.mime_type || "image/jpeg" }));
      if (active) setPreviewUrl(objectUrl);
    }).catch((error) => { if (active) toast.error(getApiErrorMessage(error)); })
      .finally(() => { if (active) setLoadingPreview(false); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [selected, selectedId, userId]);

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const doc = await userService.uploadDocument(userId, file);
      toast.success("Documento enviado");
      const data = await userService.listDocuments(userId);
      setDocuments(data); setSelectedId(doc.id);
    } catch (error) { toast.error(getApiErrorMessage(error)); }
    finally { setUploading(false); if (inputRef.current) inputRef.current.value = ""; }
  }

  async function handleDelete(documentId: number) {
    setDeleting(true);
    try {
      await userService.deleteDocument(userId, documentId);
      toast.success("Documento removido");
      const remaining = documents.filter((doc) => doc.id !== documentId);
      setDocuments(remaining); setSelectedId(remaining[0]?.id ?? null); setPendingDeleteId(null);
    } catch (error) { toast.error(getApiErrorMessage(error)); }
    finally { setDeleting(false); }
  }

  async function handleVisibility(visible: boolean) {
    if (!selected) return;
    setSavingVisibility(true);
    try {
      await userService.updateDocumentVisibility(userId, selected.id, visible);
      setDocuments((current) => current.map((doc) => doc.id === selected.id ? { ...doc, visivel_app: visible } : doc));
    } catch (error) { toast.error(getApiErrorMessage(error)); }
    finally { setSavingVisibility(false); }
  }

  if (loading) return <div className="flex justify-center py-12"><Spinner className="w-6 h-6" /></div>;

  return <div className="space-y-5">
    <AlertDialog open={pendingDeleteId !== null} onOpenChange={(open) => { if (!open && !deleting) setPendingDeleteId(null); }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir documento?</AlertDialogTitle><AlertDialogDescription>O documento será removido definitivamente. Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={deleting} onClick={(e) => { e.preventDefault(); if (pendingDeleteId !== null) void handleDelete(pendingDeleteId); }}>Excluir</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
    <div className="grid min-h-[560px] grid-cols-1 gap-5 xl:grid-cols-2">
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Tipo de documento</h3><input ref={inputRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={(e) => void handleUpload(e.target.files?.[0])} /><Button type="button" variant="outline" disabled={uploading} onClick={() => inputRef.current?.click()}><Upload className="mr-2 size-4" />{uploading ? "Carregando..." : "Carregar"}</Button></div>
        <div className="rounded-xl border border-border"><div className="grid grid-cols-[1fr_auto] border-b bg-muted/40 px-4 py-3 text-xs font-medium text-muted-foreground"><span>Nome do documento</span><span>Data</span></div>
          {documents.length === 0 ? <p className="px-4 py-8 text-sm text-muted-foreground">Nenhum documento carregado.</p> : <ul className="divide-y">{documents.map((doc) => <li key={doc.id} className={`px-4 py-3 ${selectedId === doc.id ? "bg-accent/40" : ""}`}><button type="button" onClick={() => setSelectedId(doc.id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 text-left"><span className="flex min-w-0 items-center gap-2"><FileText className="size-4 shrink-0 text-muted-foreground" /><span className="truncate text-sm font-medium">{doc.nome}</span></span><span className="text-xs text-muted-foreground">{doc.created_at ? new Date(doc.created_at).toLocaleDateString("pt-BR") : "—"}</span></button></li>)}</ul>}
        </div>
      </section>
      <section className="flex min-h-[520px] flex-col overflow-hidden rounded-xl border border-border">
        <div className="border-b px-4 py-3"><h3 className="font-semibold">Preview do documento</h3><p className="truncate text-xs text-muted-foreground">{selected?.nome ?? "Selecione um documento"}</p></div>
        <div className="flex min-h-[360px] flex-1 items-center justify-center bg-muted/20 p-3">
          {loadingPreview ? <Spinner className="size-6" /> : previewUrl && previewType === "pdf" ? <iframe title={`Preview de ${selected?.nome ?? "documento"}`} src={previewUrl} className="h-[440px] w-full rounded border bg-white" /> : previewUrl && previewType === "image" ? <img src={previewUrl} alt={selected?.nome ?? "Documento"} className="max-h-[440px] max-w-full object-contain" /> : <p className="text-sm text-muted-foreground">{selected ? "Formato sem preview disponível." : "Nenhum documento selecionado."}</p>}
        </div>
        <div className="flex flex-col items-start gap-3 border-t p-4"><label className="flex items-center gap-3 text-sm"><Switch checked={selected?.visivel_app ?? false} disabled={!selected || savingVisibility} onCheckedChange={(checked) => void handleVisibility(checked)} />Visível no APP</label><Button type="button" variant="destructive" disabled={!selected} onClick={() => selected && setPendingDeleteId(selected.id)}><Trash2 className="mr-2 size-4" />Deletar</Button></div>
      </section>
    </div>
  </div>;
}
