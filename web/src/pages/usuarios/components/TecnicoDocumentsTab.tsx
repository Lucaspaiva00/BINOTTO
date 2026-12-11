import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/ui/spinner";
import { userService } from "@/services/userService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import type { OficinaDocument } from "@/types/user";

const SECTIONS = [
  { tipo: "identidade", title: "Identidade", limit: 2 },
  { tipo: "passaporte", title: "Passaporte", limit: 2 },
  { tipo: "doc_empresa", title: "CNPJ", limit: 5 },
  { tipo: "certificado_a1", title: "Certificado A1", limit: 2 },
  { tipo: "doc_ext", title: "Documentos extras", limit: 5 },
] as const;

type Props = {
  userId: number;
};

export default function TecnicoDocumentsTab({ userId }: Props) {
  const [documents, setDocuments] = useState<OficinaDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<OficinaDocument | null>(null);
  const [preview, setPreview] = useState<{ url: string; mime: string } | null>(null);
  const [opening, setOpening] = useState(false);
  const [savingVisibility, setSavingVisibility] = useState(false);
  const [uploadingTipo, setUploadingTipo] = useState<string | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await userService.listDocuments(userId);
      setDocuments(data);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { void loadDocuments(); }, [loadDocuments]);

  async function handleUpload(tipo: string, file: File | undefined) {
    if (!file) return;

    setUploadingTipo(tipo);
    try {
      await userService.uploadDocument(userId, file, tipo);
      toast.success("Documento enviado");
      await loadDocuments();
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setUploadingTipo(null);
      const input = inputRefs.current[tipo];
      if (input) input.value = "";
    }
  }

  useEffect(() => {
    if (!selected) return;
    let active = true;
    let objectUrl: string | undefined;
    const doc = selected;
    setPreview(null);
    setOpening(true);
    userService.downloadDocument(userId, doc.id).then((blob) => {
      if (!active) return;
      if (blob.type.includes("application/json")) throw new Error("Não foi possível abrir o documento.");
      const extension = doc.nome.toLowerCase().split(".").pop();
      const mime = extension === "pdf" ? "application/pdf"
        : extension === "png" ? "image/png"
        : extension === "jpg" || extension === "jpeg" ? "image/jpeg"
        : doc.mime_type ?? blob.type;
      objectUrl = URL.createObjectURL(new Blob([blob], { type: mime }));
      setPreview({ url: objectUrl, mime });
    }).catch((error) => {
      if (active) toast.error(getApiErrorMessage(error));
    }).finally(() => {
      if (active) setOpening(false);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selected, userId]);

  async function changeVisibility(visible: boolean) {
    if (!selected) return;
    setSavingVisibility(true);
    try {
      await userService.updateDocumentVisibility(userId, selected.id, visible);
      setDocuments((current) => current.map((doc) =>
        doc.id === selected.id ? { ...doc, visivel_app: visible } : doc,
      ));
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setSavingVisibility(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner className="w-6 h-6" />
      </div>
    );
  }

  return (
    <div className="@container">
      <div className="grid items-start gap-5 @min-[420px]:grid-cols-2">
        <section className="min-w-0 space-y-6">
        {SECTIONS.map((section) => {
          const docs = documents.filter((doc) => doc.tipo === section.tipo);
          const atLimit = docs.length >= section.limit;
          const uploading = uploadingTipo === section.tipo;

          return (
            <div key={section.tipo} className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">{section.title}</h3>
                <input
                  ref={(el) => {
                    inputRefs.current[section.tipo] = el;
                  }}
                  type="file"
                  accept={section.tipo === "certificado_a1" ? ".pfx,.p12,.pdf" : ".pdf,.jpg,.jpeg,.png"}
                  className="hidden"
                  onChange={(e) => handleUpload(section.tipo, e.target.files?.[0])}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={uploadingTipo !== null || atLimit}
                  onClick={() => inputRefs.current[section.tipo]?.click()}
                >
                  <Upload className="w-4 h-4 mr-2" />
                  {uploading ? "Carregando..." : atLimit ? "Limite atingido" : "Carregar"}
                </Button>
              </div>

              {docs.length === 0 ? (
                <p className="text-sm text-muted-foreground py-2">Nenhum documento enviado.</p>
              ) : (
                <div className="overflow-hidden rounded-xl border">
                  <div className="grid grid-cols-[1fr_auto] gap-3 border-b bg-muted/40 px-4 py-2 text-xs font-medium">
                    <span>Nome do documento</span><span>Data</span>
                  </div>
                  <ul className="divide-y">
                    {docs.map((doc) => (
                      <li key={doc.id}>
                        <button type="button" aria-pressed={selected?.id === doc.id}
                          className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 text-left hover:bg-muted aria-pressed:bg-muted"
                          onClick={() => setSelected(doc)}>
                          <span className="flex min-w-0 items-center gap-2">
                            <FileText className="size-4 shrink-0" />
                            <span className="truncate">{doc.nome}</span>
                          </span>
                          <span className="text-xs">{doc.created_at ? new Date(doc.created_at).toLocaleDateString("pt-BR") : "—"}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
        </section>
        <section className="min-w-0 overflow-hidden rounded-xl border">
          <h3 className="border-b px-4 py-3 font-semibold">Prévia do documento</h3>
          <div className="flex min-h-64 items-center justify-center p-4">
            {opening ? <Spinner className="size-6" />
              : preview?.mime === "application/pdf" ? <iframe className="h-[440px] w-full rounded" title={selected?.nome} src={preview.url} />
              : preview?.mime.startsWith("image/") ? <img className="max-h-[440px] max-w-full object-contain" src={preview.url} alt={selected?.nome} />
              : preview ? <a className="underline" href={preview.url} download={selected?.nome}>Baixar documento</a>
              : <p className="text-sm text-muted-foreground">{selected ? "Prévia indisponível." : "Selecione um documento."}</p>}
          </div>
          <label className="flex items-center gap-3 border-t p-4 text-sm">
            <Switch checked={Boolean(selected && (documents.find((doc) => doc.id === selected.id)?.visivel_app ?? true))}
              disabled={!selected || savingVisibility} onCheckedChange={(value) => void changeVisibility(value)} />
            Visível no APP
          </label>
        </section>
      </div>
    </div>
  );
}
