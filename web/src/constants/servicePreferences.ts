import { api } from "@/services/api/client";

export const SERVICE_COLUMNS = {
  date: "Data", workshop: "Oficina", technician: "Técnico", city: "Cidade", country: "País",
  billed: "Preço", status: "Status", brand: "Marca", model: "Modelo", plate: "Placa",
  chassis: "Chassi", technicianPrice: "Preço técnico", disassembly: "Desmontagem",
  technicianPercentage: "Porcentagem técnico", commission: "Comissão empresa", notes: "Observação",
} as const;
export const SPECIFICATION_COLUMNS = {
  piece: "Peça", under25: "<25 mm", between25And50: "25–50 mm", over50: ">50 mm",
  glue: "Cola", aluminum: "Alumínio", paint: "Pintura", percentage: "Percentual", ut: "UT", total: "Total",
} as const;
export type SpecificationColumn = keyof typeof SPECIFICATION_COLUMNS;
export const SPECIFICATION_STORAGE_KEY = "binotto-service-specification-columns";
export function getSpecificationColumns(): SpecificationColumn[] {
  const defaults = Object.keys(SPECIFICATION_COLUMNS) as SpecificationColumn[];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SPECIFICATION_STORAGE_KEY) ?? "null");
    return Array.isArray(saved) ? [...new Set(saved.filter((id): id is SpecificationColumn => defaults.includes(id)))] : defaults;
  } catch { return defaults; }
}
export function saveSpecificationColumns(columns: SpecificationColumn[]) {
  localStorage.setItem(SPECIFICATION_STORAGE_KEY, JSON.stringify(columns));
}
export type WorkshopReference = "nome_fantasia" | "razao_social" | "responsavel";
const WORKSHOP_REFERENCE_KEY = "binotto-service-workshop-reference";
export function getWorkshopReference(): WorkshopReference {
  try {
    const saved = localStorage.getItem(WORKSHOP_REFERENCE_KEY);
    return saved === "razao_social" || saved === "responsavel" ? saved : "nome_fantasia";
  } catch { return "nome_fantasia"; }
}
export function saveWorkshopReference(reference: WorkshopReference) {
  localStorage.setItem(WORKSHOP_REFERENCE_KEY, reference);
}
export type ServiceColumn = keyof typeof SERVICE_COLUMNS;
export type ColumnPreference = { id: ServiceColumn; visible: boolean };
export type VehicleReference = "placa" | "chassi" | "ambos";
const COLUMN_KEY = "binotto-service-columns";
const ids = Object.keys(SERVICE_COLUMNS) as ServiceColumn[];

export function getServiceColumns(): ColumnPreference[] {
  const defaults = ids.map((id, index) => ({ id, visible: index < 7 }));
  try {
    const saved = JSON.parse(localStorage.getItem(COLUMN_KEY) ?? "null");
    if (!Array.isArray(saved)) return defaults;
    const seen = new Set<ServiceColumn>();
    const result: ColumnPreference[] = [];
    for (const column of saved) {
      if (!column || !ids.includes(column.id) || seen.has(column.id) || typeof column.visible !== "boolean") continue;
      seen.add(column.id);
      result.push({ id: column.id, visible: column.visible });
    }
    return [...result, ...defaults.filter(column => !seen.has(column.id))];
  } catch {
    return defaults;
  }
}

export function saveServiceColumns(columns: ColumnPreference[]) {
  localStorage.setItem(COLUMN_KEY, JSON.stringify(columns));
}

export async function getVehicleReference(): Promise<VehicleReference> {
  const { data } = await api.get<{ data: VehicleReference }>("/configuracoes/referencia-veiculo");
  return data.data;
}

export async function saveVehicleReference(reference: VehicleReference) {
  return api.put("/configuracoes/referencia-veiculo", { referencia: reference });
}

export function normalizeVehicleReference(value: string): string {
  return value.replace(/\s/g, "").toUpperCase();
}
