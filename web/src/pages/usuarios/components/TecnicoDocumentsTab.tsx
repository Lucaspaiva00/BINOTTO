import axios from "axios";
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
  const [missing, setMissing] = useState(false);
  const [restoring, setRestoring] = useState(false);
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
      const uploaded = await userService.uploadDocument(userId, file, tipo);
      toast.success("Documento enviado");
      await loadDocuments();
      setSelected(uploaded);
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
    setMissing(false);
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
    }).catch(async (error) => {
      if (axios.isAxiosError(error) && error.response?.status === 404 && error.response.data instanceof Blob) {
        const reason = await error.response.data.text().then(text => JSON.parse(text)).catch(() => null);
        if (reason?.code === "document_file_missing") {
          if (active) setMissing(true);
          return;
        }
      }
      if (active) toast.error(getApiErrorMessage(error));
    }).finally(() => {
      if (active) setOpening(false);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selected, userId]);

  async function restore(doc: OficinaDocument, file?: File) {
    if (!file) return;
    if (doc.tamanho && file.size !== doc.tamanho) {
      toast.error("O tamanho difere do original. Confira o arquivo selecionado.");
      return;
    }
    setRestoring(true);
    try {
      const restored = await userService.restoreDocument(userId, doc.id, file);
      setDocuments(list => list.map(item => item.id === doc.id ? restored : item));
      setSelected(current => current?.id === doc.id ? restored : current);
      toast.success("Documento restaurado.");
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setRestoring(false);
    }
  }

  async function changeVisibility(id: number, visible: boolean) {
    setSavingVisibility(true);
    try {
      await userService.updateDocumentVisibility(userId, id, visible);
      setDocuments((current) => current.map((doc) =>
        doc.id === id ? { ...doc, visivel_app: visible } : doc,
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
      <div className="grid items-start gap-5 md:grid-cols-2">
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
                  <ul className="divide-y">
                    {docs.map((doc) => (
                      <li key={doc.id} className="flex items-center gap-2 pr-2">
                        <button type="button" aria-pressed={selected?.id === doc.id}
                          className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left hover:bg-muted aria-pressed:bg-muted"
                          onClick={() => setSelected(doc)}>
                          <span className="flex min-w-0 items-center gap-2">
                            <FileText className="size-4 shrink-0" />
                            <span className="truncate">{doc.nome}</span>
                          </span>
                          <span className="text-xs">{doc.created_at ? new Date(doc.created_at).toLocaleDateString("pt-BR") : "—"}</span>
                        </button>
                        <label className="grid justify-items-center gap-1 text-xs">
                          Visível no APP
                          <Switch aria-label={`Visível no APP: ${doc.nome}`} checked={doc.visivel_app ?? true}
                            disabled={savingVisibility} onCheckedChange={value => void changeVisibility(doc.id, value)} />
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
        </section>
        <section className="min-w-0 overflow-hidden rounded-xl border md:sticky md:top-4">
          <h3 className="border-b px-4 py-3 font-semibold">Prévia do documento</h3>
          <div className="flex min-h-64 items-center justify-center p-4">
            {opening ? <Spinner className="size-6" />
              : missing && selected ? <div role="status" className="space-y-3 text-center text-sm">
                  <p className="break-all font-medium">{selected.nome}</p>
                  <p>O cadastro foi mantido, mas o arquivo original está ausente.</p>
                  {/\.(pdf|png|jpe?g)$/i.test(selected.nome) && <>
                    <p>Selecione o original{selected.tamanho ? ` de ${selected.tamanho.toLocaleString("pt-BR")} bytes` : ""}. A data e a visibilidade serão mantidas.</p>
                    <input type="file" hidden ref={el => { inputRefs.current.restore = el; }}
                      accept=".pdf,.jpg,.jpeg,.png" onChange={event => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        void restore(selected, file);
                      }} />
                    <Button type="button" disabled={restoring} onClick={() => inputRefs.current.restore?.click()}>
                      {restoring ? "Restaurando..." : "Reenviar original"}
                    </Button>
                  </>}
                </div>
              : preview?.mime === "application/pdf" ? <iframe className="h-[440px] w-full rounded" title={selected?.nome} src={preview.url} />
              : preview?.mime.startsWith("image/") ? <img className="max-h-[440px] max-w-full object-contain" src={preview.url} alt={selected?.nome} />
              : preview ? <a className="underline" href={preview.url} download={selected?.nome}>Baixar documento</a>
              : <p className="text-sm text-muted-foreground">{selected ? "Prévia indisponível." : "Selecione um documento."}</p>}
          </div>

        </section>
      </div>
    </div>
  );
}
