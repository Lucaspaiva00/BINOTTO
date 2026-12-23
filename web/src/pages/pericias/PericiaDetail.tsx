import { PdfPreview, type PdfDocument } from "@/components/ui/pdf-preview";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, FileText, ExternalLink, Pencil, Play } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { PartDetailDialog } from "@/components/pericia/PartDetailDialog";
import { PhotoGallery } from "@/components/pericia/PhotoGallery";
import { COMPLETE_PHOTO_SLOTS, TECH_PHOTO_SLOTS, VEHICLE_CAMERA_PHOTO_SLOTS } from "@/constants/carParts";
import { periciaService } from "@/services/periciaService";
import { formatCurrency } from "@/utils/currency";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import { normalizeReparos } from "@/utils/normalizeReparos";
import { PERICIA_STATUS_CLASS, PERICIA_STATUS_LABEL } from "@/utils/periciaStatus";
import type { Pericia } from "@/types/pericia";
import { initialServiceForm, ServiceAdminForm } from "../servicos/ServiceAdminForm";

function displayValue(pericia: Pericia): number | null {
  return pericia.inspectionValue ?? pericia.suggestedPrice ?? null;
}

export default function PericiaDetail() {
  const { id = "" } = useParams();
  const navigate = useNavigate();

  const [pericia, setPericia] = useState<Pericia | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [preview, setPreview] = useState<PdfDocument>();
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [partDialogOpen, setPartDialogOpen] = useState(false);
  const [startingRepairs, setStartingRepairs] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadPericia() {
      setLoading(true);
      setNotFound(false);
      try {
        const data = await periciaService.show(id);
        if (!cancelled) setPericia(data);
      } catch {
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPericia();
    return () => { cancelled = true; };
  }, [id]);

  const partsState = useMemo(() => normalizeReparos(pericia?.repairs ?? []), [pericia?.repairs]);

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      setPreview(await periciaService.downloadPdf(id));
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleStartRepairs() {
    setStartingRepairs(true);
    try {
      const updated = await periciaService.startRepairs(id);
      setPericia(updated);
      toast.success("Reparações iniciadas. A perícia foi enviada para Serviços.");
      navigate(updated.serviceId ? `/servicos/${updated.serviceId}` : "/servicos");
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setStartingRepairs(false);
    }
  }

  if (loading) {
    return <AppLayout title="Perícia"><div className="flex justify-center py-20"><Spinner className="w-8 h-8" /></div></AppLayout>;
  }

  if (notFound || !pericia) {
    return (
      <AppLayout title="Perícia">
        <div className="text-center py-20 text-muted-foreground">
          Perícia não encontrada.
          <div className="mt-4"><Button variant="outline" onClick={() => navigate("/pericias")}>Voltar para lista</Button></div>
        </div>
      </AppLayout>
    );
  }

  const value = displayValue(pericia);
  const hasCompletePhotos = Object.keys(pericia.completePhotos ?? {}).length > 0;

  return (
    <AppLayout
      title={pericia.publicNumber || `Perícia #${pericia.id}`}
      subtitle={[pericia.licensePlate, pericia.model].filter(Boolean).join(" · ") || undefined}
    >
      <PdfPreview document={preview} onClose={() => setPreview(undefined)} title="Prévia da perícia" />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Button variant="outline" size="sm" onClick={() => navigate("/pericias")}>
          <ArrowLeft className="w-4 h-4 mr-2" />Voltar
        </Button>

        {pericia.status && (
          <Badge variant="outline" className={PERICIA_STATUS_CLASS[pericia.status]}>
            {PERICIA_STATUS_LABEL[pericia.status]}
          </Badge>
        )}

        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate(`/pericias/${pericia.id}/editar`)}>
            <Pencil className="w-4 h-4 mr-2" />Editar
          </Button>
          {pericia.status !== "em_execucao" && pericia.status !== "concluida" && (
            <Button size="sm" onClick={handleStartRepairs} disabled={startingRepairs}>
              <Play className="w-4 h-4 mr-2" />{startingRepairs ? "Iniciando..." : "Iniciar reparações"}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={handleDownloadPdf} disabled={downloadingPdf}>
            <FileText className="w-4 h-4 mr-2" />{downloadingPdf ? "Gerando PDF..." : "Gerar PDF"}
          </Button>
        </div>
      </div>

      <ServiceAdminForm
        key={pericia.id}
        disabled
        value={{
          ...initialServiceForm(),
          workshopId: String(pericia.workshopId ?? -1),
          technicianId: pericia.technicianId ? String(pericia.technicianId) : "",
          manualTechnicianName: !pericia.technicianId ? pericia.technician ?? "" : "",
          serviceDate: pericia.createdAt.slice(0, 10),
          plate: pericia.licensePlate ?? "",
          chassis: pericia.chassis ?? "",
          brand: pericia.brand ?? "",
          vehicleModel: pericia.vehicleModel ?? pericia.model ?? "",
          inspectionType: pericia.tipo ?? "simples",
          vehiclePhotos: {
            frente_motorista: pericia.photos?.diagonalFrontDriver ?? null,
            traseira_carona: pericia.photos?.diagonalRearPassenger ?? null,
            placa: pericia.photos?.vehicle_plate ?? null,
            chassi: pericia.photos?.vehicle_chassis ?? null,
            marca: pericia.photos?.vehicle_brand ?? null,
            modelo: pericia.photos?.vehicle_model ?? null,
          },
        }}
        workshops={pericia.workshop ? [{ id: pericia.workshopId ?? -1, name: pericia.workshop }] : []}
        technicians={pericia.technicianId && pericia.technician ? [{ id: pericia.technicianId, name: pericia.technician }] : []}
        onChange={() => undefined}
        inspector={{ name: pericia.inspectorName ?? "", options: [], onChange: () => undefined, onSelect: () => undefined, onCreate: () => undefined }}
        partsState={partsState}
        onPartInspect={partId => { setSelectedPartId(partId); setPartDialogOpen(true); }}
        inspectionPricing={<section className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <h2 className="font-semibold">Precificação</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SummaryCard label="Valor do veículo" value={formatCurrency(value)} />
            <SummaryCard label="Desmontagem" value={formatCurrency(pericia.disassemblyValue ?? null)} />
            <SummaryCard label="Total" value={formatCurrency(pericia.totalValue ?? value)} />
            <SummaryCard label="Valor sugerido pelo técnico" value={pericia.technicianSuggestedValue != null ? formatCurrency(pericia.technicianSuggestedValue) : "—"} />
            {pericia.appliedCoefficient != null && <SummaryCard label="Coeficiente aplicado" value={`€ ${pericia.appliedCoefficient.toFixed(2)} por amassado`} />}
            <SummaryCard
              label="Serviço vinculado"
              value={pericia.serviceId ? (
                <Link to={`/servicos/${pericia.serviceId}`} className="inline-flex items-center gap-1 text-[hsl(var(--app-accent))] hover:underline">
                  #{pericia.serviceId}<ExternalLink className="w-3 h-3" />
                </Link>
              ) : "—"}
            />
          </div>
          {pericia.deadline && <p className="text-sm text-muted-foreground">Prazo {new Date(`${pericia.deadline}T12:00:00`).toLocaleDateString("pt-BR")}</p>}
          {pericia.notes && <p className="text-sm">Observação geral. {pericia.notes}</p>}
        </section>}
      />
      <div className="mt-5 space-y-4">
        <PhotoGallery title="Fotos técnicas" slots={TECH_PHOTO_SLOTS} photos={pericia.photos} />
        <PhotoGallery title="Identificação do veículo (T2)" slots={VEHICLE_CAMERA_PHOTO_SLOTS} photos={pericia.photos} />
        {pericia.priceVisibility && <div className="rounded-2xl border border-border bg-card p-4 text-sm"><h3 className="font-semibold mb-2">Exibição dos valores ao técnico</h3><div className="flex flex-wrap gap-3">{Object.entries(pericia.priceVisibility).map(([key,shown]) => <span key={key} className={`rounded-md border px-2 py-1 ${shown ? "text-emerald-600" : "text-muted-foreground"}`}>{({carro:"Veículo",desmontagem:"Desmontagem",total:"Total",sugerido:"Sugerido"} as Record<string,string>)[key] ?? key}: {shown ? "visível" : "oculto"}</span>)}</div></div>}
        {hasCompletePhotos && <PhotoGallery title="Fotos adicionais" slots={COMPLETE_PHOTO_SLOTS} photos={pericia.completePhotos} />}

        {pericia.serviceId && (
          <Button variant="outline" onClick={() => navigate(`/servicos/${pericia.serviceId}`)}>Abrir formulário de reparações</Button>
        )}
      </div>

      <PartDetailDialog
        open={partDialogOpen}
        partId={selectedPartId}
        value={selectedPartId ? partsState[selectedPartId] : null}
        onOpenChange={setPartDialogOpen}
      />
    </AppLayout>
  );
}

function SummaryCard({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="bg-card border border-border rounded-2xl p-4">
      <p className="text-xs text-muted-foreground mb-1">{label}</p>
      <div className="text-sm font-medium text-foreground">{value ?? "—"}</div>
    </div>
  );
}
