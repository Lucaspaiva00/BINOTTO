import { getSpecificationColumns, normalizeVehicleReference, SPECIFICATION_COLUMNS, type SpecificationColumn } from "@/constants/servicePreferences";
import type { ReactNode } from "react";
import { useState } from "react";
import { Camera, CarFront, Check, CircleDollarSign, ClipboardList, Loader2, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { CarDiagram } from "@/components/pericia/CarDiagram";
import { CarDiagram2D } from "@/components/pericia/CarDiagram2D";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { DateInput } from "@/components/ui/date-input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { serviceRepairSwatch } from "@/constants/repairTypes";
import { getServiceVehicleView } from "@/constants/serviceVehicleView";
import { VehiclePhotoCard } from "./VehiclePhotoCard";
import { periciaService, type VehiclePhotoField } from "@/services/periciaService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import { SERVICE_STATUS_LABEL } from "@/utils/serviceStatus";
import type { PartInspection, RepairType } from "@/types/carParts";
import type { ServiceStatus } from "@/types/service";
import type { UserSelectionItem } from "@/types/user";
import {
  parseAmount, localTodayISO, defaultPrices, emptyVehiclePhotos, SERVICE_PARTS_ORDER, VEHICLE_PHOTOS, resolveDetailedPrices, servicePartLabel, shortServicePartLabel, summarizeServiceParts,
  type DetailedPrices, type DetailedPriceKey, type SuggestionPriceKey, type VehiclePhotoKey, type VehiclePhotoMap,
} from "./serviceDetails";

const VEHICLE_LEGEND: { type: RepairType | "COLA"; label: string }[] = [
  { type: "COLA", label: "Cola" },
  { type: "PDR", label: "PDR" },
  { type: "PINTURA", label: "Pintura" },
  { type: "ALUMINIO_PDR", label: "Alumínio PDR" },
  { type: "ALUMINIO_PINTURA", label: "Alumínio PTP" },
  { type: "TROCA", label: "Troca" },
  { type: "SEM_DANO", label: "Sem dano" },
];

export type TechnicianCompensationType = "none" | "valor" | "porcentagem";
export interface ServiceAdminFormState {
  workshopId: string;
  status: ServiceStatus;
  technicianId: string;
  registeredTechnician: boolean;
  manualTechnicianName: string;
  serviceDate: string;
  plate: string;
  chassis: string;
  model: string; // legado: marca+modelo para evitar quebrar consumidores antigos
  brand: string;
  vehicleModel: string;
  vehiclePhotos: VehiclePhotoMap;
  inspectionType: "simples" | "completa";
  detailedPrices: DetailedPrices;
  price: string;
  compensationType: TechnicianCompensationType;
  compensationValue: string;
  notes: string;
}
export function initialServiceForm(): ServiceAdminFormState {
  return {
    serviceDate: localTodayISO(), registeredTechnician: false, manualTechnicianName: "",
    workshopId: "", status: "aguardando", technicianId: "", plate: "", chassis: "", model: "",
    brand: "", vehicleModel: "", vehiclePhotos: emptyVehiclePhotos(), inspectionType: "simples",
    detailedPrices: defaultPrices(), price: "0", compensationType: "none", compensationValue: "0", notes: "",
  };
}
interface Props {
  value: ServiceAdminFormState;
  onChange: <K extends keyof ServiceAdminFormState>(field: K, value: ServiceAdminFormState[K]) => void;
  workshops: Pick<UserSelectionItem, "id" | "name">[];
  technicians: Pick<UserSelectionItem, "id" | "name">[];
  partsState: Record<string, PartInspection>;
  referenceParts?: Record<string, PartInspection> | null;
  disabled?: boolean;
  partEditor?: ReactNode;
  onPartInspect?: (id: string) => void;
  inspectionPricing?: ReactNode;
  onPartSelect?: (id: string) => void;
  onPartChange?: (id: string, next: PartInspection) => void;
  onAccept?: () => void;
  onRefuse?: () => void;
  fixedInvoice?: boolean;
  showRepairEditor?: boolean;
  inspector?: { name: string; onChange: (name: string) => void; options: { id: number; nome: string }[]; onSelect: (name: string) => void; onCreate: () => void; creating?: boolean; canCreate?: boolean };
  canAccept?: boolean;
  canRefuse?: boolean;
  actionBusy?: boolean;
  statusOptions?: ServiceStatus[];
  errors?: Record<string, string>;
}
export function ServiceAdminForm({ value, onChange, workshops, technicians, partsState, partEditor, onPartSelect, onPartChange,
  onAccept, onRefuse, fixedInvoice = false, showRepairEditor = true, canAccept = false, canRefuse = false, actionBusy = false, statusOptions, errors = {}, inspector, referenceParts, disabled = false, onPartInspect, inspectionPricing,
}: Props) {
  const [recognizing, setRecognizing] = useState<VehiclePhotoField | null>(null);
  const [inspectorFocused, setInspectorFocused] = useState(false);
  const [selectedPiece, setSelectedPiece] = useState<string | null>(null);
  const [repairView, setRepairView] = useState<"execution" | "reference" | "both" | null>(null);
  const comparing = repairView === "both" && Boolean(referenceParts) && !partEditor;
  const showReference = repairView === "reference" && !partEditor;
  const editingRepairs = !disabled && !showReference && !comparing;
  const displayedParts = showReference ? referenceParts ?? {} : partsState;
  function photoChange(key: VehiclePhotoKey, photo: File | string | null) {
    onChange("vehiclePhotos", { ...value.vehiclePhotos, [key]: photo });
  }
  async function recognize(field: VehiclePhotoField, file: File) {
    photoChange(field, file);
    setRecognizing(field);
    try {
      const result = await periciaService.recognizePhoto(field, file);
      if (result) onChange(({ placa: "plate", chassi: "chassis", marca: "brand", modelo: "vehicleModel" } as const)[field], field === "placa" || field === "chassi" ? normalizeVehicleReference(result) : result);
      else toast.info("Foto anexada. Preencha ou confira o campo manualmente.");
    } catch (e) {
      toast.warning(getApiErrorMessage(e));
    } finally { setRecognizing(null); }
  }
  function cameraField(field: VehiclePhotoField, key: "plate" | "chassis" | "brand" | "vehicleModel", label: string) {
    return <div className="space-y-2" key={key}><Label htmlFor={`vehicle-${key}`}>{label}</Label><div className="flex gap-2">
      <Input id={`vehicle-${key}`} value={value[key]} onChange={e => onChange(key, ["plate", "chassis"].includes(key) ? normalizeVehicleReference(e.target.value) : e.target.value)} placeholder={label} aria-invalid={Boolean(errors[key])} />
      {!onPartInspect && <label className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md border hover:bg-accent" aria-label={`Fotografar ${label}`}>
        {recognizing === field ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        <input className="hidden" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={Boolean(recognizing)} onChange={e => {
          const file = e.target.files?.[0];
          if (file) { if (file.size > 8 * 1024 * 1024) toast.error("Foto maior que 8 MB."); else void recognize(field, file); }
          e.target.value = "";
        }}/>
      </label>}
    </div>{errors[key] && <p role="alert" className="text-xs text-destructive">{errors[key]}</p>}</div>;
  }
  function allPartsAre(type: "PDR" | "PINTURA") {
    return SERVICE_PARTS_ORDER.every(id => {
      const part = partsState[id];
      return part.assessed !== false && (part.repairType === type || part.repairType === `ALUMINIO_${type}`);
    });
  }
  function bulk(type: "PDR" | "PINTURA") {
    if (!onPartChange) return;
    const deselect = allPartsAre(type);
    for (const id of SERVICE_PARTS_ORDER) {
      const current = partsState[id];
      const aluminum = current.specification?.aluminio ?? current.repairType.startsWith("ALUMINIO_");
      const repairType = aluminum ? `ALUMINIO_${type}` as const : type;
      onPartChange(id, { ...current, repairType: deselect ? "SEM_DANO" : repairType, assessed: !deselect });
    }
  }
  function updatePrice(key: DetailedPriceKey | SuggestionPriceKey, update: Partial<DetailedPrices[DetailedPriceKey | SuggestionPriceKey]>) {
    onChange("detailedPrices", { ...value.detailedPrices, [key]: { ...value.detailedPrices[key], ...update } });
  }
  const [vehicleView] = useState(getServiceVehicleView);
  const partTotals = summarizeServiceParts(displayedParts);
  const activeSpecificationColumns = getSpecificationColumns();
  const totals = resolveDetailedPrices(value.detailedPrices);
  const formatted = (amount: number | undefined) => amount == null ? "—" : new Intl.NumberFormat("pt-BR", {minimumFractionDigits: 2, maximumFractionDigits: 2}).format(amount);
  function toggleRepairView(source: "execution" | "reference") {
    setRepairView(current => {
      if (!current || !referenceParts || current === source) return source;
      if (current === "both") return source === "execution" ? "reference" : "execution";
      return "both";
    });
  }

  function diagram(parts: Record<string, PartInspection>, editable: boolean) {
    const onSelectPart = (id: string) => {
      if (!editable) return;
      setSelectedPiece(id);
      (onPartInspect ?? onPartSelect)?.(id);
    };
    const options = { partsState: parts, selectedPartId: editable ? selectedPiece : null, onSelectPart, canEdit: editable };
    return vehicleView === "2d"
      ? <CarDiagram2D square layout="separated" partOrder={SERVICE_PARTS_ORDER} partLabel={servicePartLabel} {...options} />
      : <CarDiagram square servicePalette vehicleModel={`${value.brand} ${value.vehicleModel}`} {...options} />;
  }

  const inspectionTypes = (
    <div className="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-lg border border-border bg-card" role="group" aria-label="Tipo de perícia">
      {([["simples", "Perícia básica"], ["completa", referenceParts === undefined ? "Perícia detalhada" : "Perícia assicurativa"]] as const).map(([type, label]) => (
        <Button key={type} type="button" disabled={disabled} aria-pressed={value.inspectionType === type}
          variant={value.inspectionType === type ? "default" : "ghost"} className="h-auto min-h-10 rounded-none whitespace-normal"
          onClick={() => onChange("inspectionType", type)}>{label}</Button>
      ))}
    </div>
  );

  return <div className="space-y-5">
    <fieldset disabled={disabled} className="min-w-0 space-y-5">
    <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <h2 className="font-semibold flex items-center gap-2"><ClipboardList className="h-5 w-5" />{inspector ? "Solicitante e Perito" : "Solicitante e Técnico"}</h2>
      <div className={inspector ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-4" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(8rem,10rem)_minmax(0,1fr)_minmax(7rem,0.75fr)_auto]"}>
        <div className="min-w-0 space-y-2"><Label>Oficina</Label><SearchableSelect className="[&>button>span:first-child]:truncate" value={value.workshopId} onChange={v => onChange("workshopId", v)} ariaLabel="Oficina" placeholder="Selecione a oficina" options={workshops.map(w => ({ value: String(w.id), label: w.name }))}/>{errors.workshopId && <p className="text-xs text-destructive">{errors.workshopId}</p>}</div>
        <div className="min-w-0 space-y-2"><Label htmlFor="service-date">Data</Label><DateInput id="service-date" required value={value.serviceDate} onChange={e => onChange("serviceDate", e.target.value)} />{errors.serviceDate && <p className="text-xs text-destructive">{errors.serviceDate}</p>}</div>
        <div className="min-w-0 space-y-2"><Label>Técnico</Label><SearchableSelect className="[&>button>span:first-child]:truncate" value={value.technicianId || (value.manualTechnicianName ? "manual" : "")} onChange={v => onChange("technicianId", v)} ariaLabel="Técnico" placeholder="Sem técnico" options={[{ value: "", label: "Sem técnico" }, ...(value.manualTechnicianName ? [{ value: "manual", label: value.manualTechnicianName, disabled: true }] : []), ...technicians.map(t => ({ value: String(t.id), label: t.name }))]} /></div>
        {inspector ? <div className="min-w-0 space-y-2">
          <Label htmlFor="inspection-name">Perito</Label>
          <div className="relative" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setInspectorFocused(false); }}>
            <Input id="inspection-name" autoComplete="off" value={inspector.name} placeholder="Digite para pesquisar um perito" required
              disabled={inspector.creating} onFocus={() => setInspectorFocused(true)} onKeyDown={event => { if (event.key === "Escape") setInspectorFocused(false); }}
              onChange={event => { setInspectorFocused(true); inspector.onChange(event.target.value); }} />
            {inspectorFocused && inspector.name.trim() && <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-lg">
              {inspector.options.map(option => <button type="button" key={option.id} onMouseDown={event => event.preventDefault()}
                onClick={() => { inspector.onSelect(option.nome); setInspectorFocused(false); }}
                className="block w-full rounded px-2 py-2 text-left text-sm hover:bg-accent">{option.nome}</button>)}
              {inspector.canCreate &&
                <button type="button" disabled={inspector.creating} onMouseDown={event => event.preventDefault()}
                  onClick={() => { inspector.onCreate(); setInspectorFocused(false); }}
                  className="block w-full rounded px-2 py-2 text-left text-sm font-medium text-primary hover:bg-accent">
                  {inspector.creating ? "Adicionando…" : `Adicionar perito “${inspector.name.trim()}”`}
                </button>}
              {!inspector.options.length && inspector.name.trim().length < 2 && <p className="px-2 py-2 text-xs text-muted-foreground">Digite pelo menos dois caracteres.</p>}
            </div>}
          </div>
          {errors.inspector && <p className="text-xs text-destructive">{errors.inspector}</p>}
        </div> : <>

        <div className="min-w-0 space-y-2">
          <Label htmlFor="service-status">Status</Label>
          <Select disabled={!statusOptions} value={value.status} onValueChange={v => onChange("status", v as ServiceStatus)}>
            <SelectTrigger id="service-status"><SelectValue>{SERVICE_STATUS_LABEL[value.status]}</SelectValue></SelectTrigger>
            <SelectContent>{(statusOptions ?? [value.status]).map(status => <SelectItem key={status} value={status}>{SERVICE_STATUS_LABEL[status]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2 lg:pt-7">
          <Button type="button" size="sm" className={`bg-green-600 text-white hover:bg-green-700 ${value.status === "aceito" ? "disabled:opacity-100" : ""}`} disabled={actionBusy || !canAccept || !value.technicianId} onClick={onAccept}><ThumbsUp className="mr-1 h-4 w-4"/>{value.status === "aceito" ? "Aceito" : "Aceitar"}</Button>
          <Button type="button" size="sm" className="bg-red-600 text-white hover:bg-red-700" disabled={actionBusy || !canRefuse || !value.technicianId} onClick={onRefuse}><ThumbsDown className="mr-1 h-4 w-4"/>{value.status === "recusado" ? "Recusado" : "Recusar"}</Button>
        </div>
        </>}
      </div>
    </section>

    </fieldset>
    <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <h2 className="font-semibold flex items-center gap-2"><CarFront className="h-5 w-5"/>Carro</h2>
      <fieldset disabled={disabled} className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cameraField("placa", "plate", "Placa")}{cameraField("chassi", "chassis", "Chassi")}
        {cameraField("marca", "brand", "Marca")}{cameraField("modelo", "vehicleModel", "Modelo")}
      </fieldset>

      <h3 className="font-medium">Fotos do veículo</h3><div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {VEHICLE_PHOTOS.slice(0, 4).map(({ key, label }) => <VehiclePhotoCard key={key} label={label} photo={value.vehiclePhotos[key]} onChange={disabled ? undefined : photo => photoChange(key, photo)}/>) }
      </div>
    </section>

    {showRepairEditor && <div className="@container space-y-4">
      {referenceParts !== undefined && inspectionTypes}
      {referenceParts !== undefined && <div className="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-lg border border-border bg-card" role="group" aria-label="Origem dos reparos">
        {([["execution", "Feito pelo técnico"], ["reference", "Perícia"]] as const).map(([source, label]) => {
          const active = (repairView ?? "execution") === source || repairView === "both";
          return <Button key={source} type="button" aria-pressed={active} variant={active ? "default" : "ghost"}
            className="h-auto min-h-10 rounded-none whitespace-normal" disabled={Boolean(partEditor)}
            onClick={() => toggleRepairView(source)}>{label}</Button>;
        })}
      </div>}
      <div className={`grid gap-4 ${comparing ? "@min-[760px]:grid-cols-2" : "@min-[760px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"}`}>
    <section className="min-w-0 space-y-3 rounded-2xl border border-border bg-card p-4" aria-label="Serviço">
      {referenceParts === undefined && inspectionTypes}
      {comparing && <h2 className="font-semibold">Feito pelo técnico</h2>}
      <div className="space-y-px overflow-hidden rounded-xl">
        {!comparing && <div className="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-t-xl border border-border" role="group" aria-label="Reparação de todas as peças">
          {([["PDR", "PDR"], ["PINTURA", "PTP"]] as const).map(([type, label]) => (
            <Button key={type} type="button" size="sm" aria-pressed={allPartsAre(type)}
              variant={allPartsAre(type) ? "default" : "secondary"} disabled={!onPartChange || !editingRepairs} onClick={() => bulk(type)}
              className={`h-9 rounded-none ${allPartsAre(type) ? "" : "bg-slate-950 text-white hover:bg-slate-800"}`}>
              <span aria-hidden className="size-3 rounded-sm" style={{ background: serviceRepairSwatch(type) }} />{label}
            </Button>
          ))}
        </div>}
        <div className={comparing ? undefined : "[&>div]:rounded-t-none"}>
        {showReference && !referenceParts
          ? <p className="p-4 text-sm text-muted-foreground">Não há perícia de referência vinculada a este serviço.</p>
          : diagram(displayedParts, Boolean(onPartInspect) || (editingRepairs && Boolean(onPartSelect)))}
      </div>
      </div>
    </section>
    {comparing && referenceParts ? (
      <section className="min-w-0 space-y-3 rounded-2xl border border-border bg-card p-4" aria-label="Perícia de referência">
        <h2 className="font-semibold">Perícia</h2>
        {diagram(referenceParts, false)}
      </section>
    ) : !(showReference && !referenceParts) && (
    <section className="relative min-w-0 rounded-2xl border border-border bg-card" aria-labelledby="service-spec-title">
      <div className="flex h-full flex-col p-3 sm:p-4" inert={Boolean(partEditor)}>
        <h2 id="service-spec-title" className="mb-3 font-semibold">Especificações</h2>
        <table className="h-full w-full table-fixed text-xs [overflow-wrap:anywhere]">
          <colgroup>{activeSpecificationColumns.map(id => <col key={id} className={id === "piece" ? "w-[22%]" : ""} />)}</colgroup>
          <thead className="text-muted-foreground">
            <tr className="border-b [&>th]:px-0.5 [&>th]:py-2">
              {activeSpecificationColumns.map(id => <th key={id} scope="col" className={id === "piece" ? "text-left" : ""}>{SPECIFICATION_COLUMNS[id]}</th>)}
            </tr>
          </thead>
          <tbody>
            {SERVICE_PARTS_ORDER.map(id => {
              const part = displayedParts[id];
              const spec = part?.specification;
              const type = part?.repairType;
              const assessed = part?.assessed !== false;
              const flags: Partial<Record<SpecificationColumn, boolean | undefined>> = {
                glue: spec?.cola,
                aluminum: spec?.aluminio ?? type?.startsWith("ALUMINIO_"),
                paint: assessed && (type === "PINTURA" || type === "ALUMINIO_PINTURA"),
              };
              const numbers: Partial<Record<SpecificationColumn, string | number>> = {
                under25: spec?.amassadosMenor25 ?? "—", between25And50: spec?.amassados25a50 ?? "—", over50: spec?.amassadosMaior50 ?? "—",
                percentage: spec?.percentual == null ? "—" : `${spec.percentual.toLocaleString("pt-BR")}%`,
                ut: spec?.ut == null ? "—" : String(spec.ut).padStart(2, "0"),
                total: assessed && type === "TROCA" ? "NOVO" : formatted(spec?.total ?? undefined),
              };
              return <tr key={id} className="border-b last:border-0 hover:bg-muted/40 [&>td]:px-0.5 [&>td]:py-1.5 [&>td]:text-center">
                {activeSpecificationColumns.map(column => column === "piece" ? <th key={column} scope="row" className="py-1 text-left font-medium">
                  {(onPartInspect || (editingRepairs && onPartSelect))
                    ? <button type="button" className="w-full rounded px-0.5 py-1 text-left hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => { setSelectedPiece(id); (onPartInspect ?? onPartSelect)?.(id); }} title={servicePartLabel(id)}>{shortServicePartLabel(id)}</button>
                    : shortServicePartLabel(id)}
                </th> : ["glue", "aluminum", "paint"].includes(column) ? <td key={column}>
                  <span className="relative inline-flex size-3.5 items-center justify-center rounded-full border border-muted-foreground/60 align-middle">
                    {flags[column] && <Check aria-hidden="true" strokeWidth={3} className="absolute -right-1 -top-1 size-5 text-emerald-600 dark:text-emerald-400" />}
                    <span className="sr-only">{SPECIFICATION_COLUMNS[column]}: {flags[column] ? "sim" : "não"}</span>
                  </span>
                </td> : <td key={column} className="tabular-nums">{column === "total" ? <span className="font-medium">{numbers[column]}</span> : numbers[column] ?? "—"}</td>)}
              </tr>;
            })}
          </tbody>
          <tfoot className="border-t bg-muted/60 font-semibold tabular-nums">
            <tr className="[&>td]:px-0.5 [&>td]:py-3 [&>td]:text-center">
              {activeSpecificationColumns.map(column => <td key={column} className={column === "piece" ? "px-1 text-left" : ""}>{column === "piece" ? "TOTAL" : column === "under25" ? partTotals.amassadosMenor25 : column === "between25And50" ? partTotals.amassados25a50 : column === "over50" ? partTotals.amassadosMaior50 : column === "ut" ? partTotals.ut : column === "total" ? formatted(partTotals.total) : ""}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>
      {partEditor && <div className="absolute inset-0 z-10 overflow-y-auto rounded-2xl border border-primary/40 bg-card p-4 shadow-lg">
        {partEditor}
      </div>}
    </section>)}
        <ul aria-label="Legenda do veículo" className="flex flex-wrap justify-center gap-x-3 gap-y-2 rounded-xl border border-border bg-card px-3 py-3 text-xs @min-[760px]:col-span-2">
          {VEHICLE_LEGEND.map(({ type, label }) => <li key={type} className="inline-flex items-center gap-1">
            <span aria-hidden className="size-3.5 rounded-sm border border-muted-foreground/50" style={{ background: serviceRepairSwatch(type) }} />{label}
          </li>)}
        </ul>
      </div>
    </div>}

    {inspectionPricing ?? <fieldset disabled={disabled} className="min-w-0 space-y-5">
    <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
      <h2 className="font-semibold flex items-center gap-2"><CircleDollarSign className="h-5 w-5"/>Precificação</h2>

      <div className="overflow-x-auto">
        <div className="min-w-[980px] space-y-2">
          <div className="grid grid-cols-[9rem_minmax(9rem,1fr)_5.5rem_minmax(19rem,1.8fr)_minmax(10rem,1fr)_5.5rem] items-center gap-3 border-b pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <span aria-hidden="true" />
            <span>Fatura</span>
            <span className="text-center">Visível</span>
            <span>Técnico</span>
            <span>Sugestão Técnico</span>
            <span className="text-center">Visível</span>
          </div>

          {(["carro", "desmontagem"] as const).map(item => {
            const officeKey = `oficina_${item}` as DetailedPriceKey;
            const techKey = `tecnico_${item}` as DetailedPriceKey;
            const suggestionKey = `tecnico_sugestao_${item}` as SuggestionPriceKey;
            const office = value.detailedPrices[officeKey];
            const tech = value.detailedPrices[techKey];
            const suggestion = value.detailedPrices[suggestionKey];
            const calculated = totals?.[item];
            const heading = item === "carro" ? "REPARAÇÃO" : "DESMONTAGEM";

            return <div key={item} className="grid grid-cols-[9rem_minmax(9rem,1fr)_5.5rem_minmax(19rem,1.8fr)_minmax(10rem,1fr)_5.5rem] items-center gap-3 rounded-lg border px-3 py-3">
              <span className="font-semibold">{heading}</span>

              <div className="space-y-2">
                {!fixedInvoice && <div className="flex gap-1" role="group" aria-label={`Formato da oficina — ${heading}`}>
                  <Button type="button" size="sm" aria-pressed={office.tipo === "porcentagem"} variant={office.tipo === "porcentagem" ? "default" : "outline"} onClick={() => updatePrice(officeKey, { tipo: "porcentagem" })}>%</Button>
                  <Button type="button" size="sm" aria-pressed={office.tipo === "valor"} variant={office.tipo === "valor" ? "default" : "outline"} onClick={() => updatePrice(officeKey, { tipo: "valor" })}>Valor</Button>
                </div>}
                {fixedInvoice || office.tipo === "valor" ? (
                  <CurrencyInput aria-label={`Fatura — ${heading}`}
                    value={office.tipo === "valor" ? parseAmount(office.valor) : calculated?.oficina ?? 0}
                    onChange={amount => updatePrice(officeKey, { tipo: "valor", valor: String(amount) })} />
                ) : (
                  <>
                    <Input aria-label={`Percentual da oficina — ${heading}`} inputMode="decimal" value={office.valor.replace(".", ",")} onChange={event => updatePrice(officeKey, { valor: event.target.value.replace(/[^0-9,]/g, "") })} />
                    <p className="text-xs text-muted-foreground">Valor calculado: {formatted(calculated?.oficina)}</p>
                  </>
                )}
              </div>

              <div className="flex justify-center">
                <Switch
                  aria-label={`Fatura visível — ${heading}`}
                  checked={office.visivel_app}
                  onCheckedChange={checked => updatePrice(officeKey, { visivel_app: checked })}
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="flex shrink-0 rounded-md border p-0.5">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 px-3"
                    variant={tech.tipo === "porcentagem" ? "default" : "ghost"}
                    onClick={() => updatePrice(techKey, { tipo: "porcentagem" })}
                  >%</Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 px-3"
                    variant={tech.tipo === "valor" ? "default" : "ghost"}
                    onClick={() => updatePrice(techKey, { tipo: "valor" })}
                  >$</Button>
                </div>

                {tech.tipo === "valor" ? <CurrencyInput aria-label={`Técnico — ${heading}`} value={parseAmount(tech.valor)} onChange={amount => updatePrice(techKey, { valor: String(amount) })} /> :
                  <div className="relative"><Input className="min-w-24 pr-7" inputMode="decimal" aria-label={`Técnico — ${heading}`} value={tech.valor.includes(".") ? Number(tech.valor).toFixed(2).replace(".", ",") : tech.valor} onChange={e => updatePrice(techKey, { valor: e.target.value.replace(/[^0-9,]/g, "") })} onBlur={() => updatePrice(techKey, { valor: Math.min(100, Math.max(0, parseAmount(tech.valor))).toFixed(2).replace(".", ",") })} /><span className="absolute right-3 top-2 text-muted-foreground">%</span></div>}


                {tech.tipo === "porcentagem" && <Input
                  className="min-w-28"
                  readOnly
                  aria-label={`Valor do técnico — ${heading}`}
                  value={formatted(calculated?.tecnico)}
                  title="Valor do técnico em dinheiro"
                />}
                <label className="flex items-center gap-2 text-xs">
                <Switch
                  aria-label={`Preço do técnico visível para a oficina — ${heading}`}
                  checked={tech.visivel_app}
                  onCheckedChange={checked => updatePrice(techKey, { visivel_app: checked })}
                />
                Mostrar à oficina
                </label>
              </div>

              <CurrencyInput aria-label={`Sugestão técnico — ${heading}`} value={parseAmount(suggestion.valor)} onChange={amount => updatePrice(suggestionKey, { tipo: "valor", valor: String(amount) })} />

              <div className="flex justify-center">
                <Switch
                  aria-label={`Sugestão técnico visível — ${heading}`}
                  checked={suggestion.habilitado_preenchimento_app}
                  onCheckedChange={checked => updatePrice(suggestionKey, { habilitado_preenchimento_app: checked })}
                />
              </div>
            </div>;
          })}

          <div className="grid grid-cols-[9rem_1fr_1fr_1fr] items-center gap-3 rounded-lg border bg-muted/40 px-3 py-3">
            <span className="font-semibold">TOTAL</span>
            <div className="flex items-center gap-2">
              <Label className="w-24 shrink-0 text-xs">Oficina / Fatura</Label>
              <Input readOnly aria-label="Total oficina" value={totals ? formatted(totals.carro.oficina + totals.desmontagem.oficina) : "—"} />
            </div>
            <div className="flex items-center gap-2">
              <Label className="w-16 shrink-0 text-xs">Técnico</Label>
              <Input readOnly aria-label="Total técnico" value={totals ? formatted(totals.carro.tecnico + totals.desmontagem.tecnico) : "—"} />
            </div>
            <div className="flex items-center gap-2">
              <Label className="w-16 shrink-0 text-xs">Empresa</Label>
              <Input readOnly aria-label="Total empresa" value={totals ? formatted(totals.carro.oficina + totals.desmontagem.oficina - totals.carro.tecnico - totals.desmontagem.tecnico) : "—"} />
            </div>
          </div>
        </div>
      </div>
    </section>
    <section className="rounded-2xl border border-border bg-card p-5"><Label>Observação geral</Label><Input className="mt-2" maxLength={255} value={value.notes} onChange={e => onChange("notes", e.target.value)} placeholder="Uma linha" /></section>
    </fieldset>}
  </div>;
}
export function parseDecimalInput(value: string): number {
  const normalized = value.trim().replace(/\./g, "").replace(",", ".");
  if (normalized === "") return 0;
  const n = Number(normalized); return Number.isFinite(n) ? n : Number.NaN;
}
export function formatEditableDecimal(value: number | null | undefined): string {
  return value == null ? "" : String(value).replace(".", ",");
}
