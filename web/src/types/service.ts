import type { ServicePartSpecification } from "./carParts";

export type ServiceStatus =
  | "aguardando"
  | "aguardando_aprovacao"
  | "aceito"
  | "em_execucao"
  | "em_breve"
  | "retrabalho"
  | "concluido"
  | "finalizado"
  | "recusado"
  | "cancelado";

export interface ServiceLog {
  id: number;
  type: string | null;
  description: string | null;
  reason: string | null;
  workshop: string | null;
  technician: string | null;
  periciaId: number | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
}

export interface ServiceInspectionSummary {
  id: number;
  publicNumber: string;
  status: string | null;
  statusLabel: string | null;
  licensePlate: string | null;
}

export interface ServiceVehicleRepair {
  especificacoes?: ServicePartSpecification | null;
  avaliada?: boolean;
  peca?: string;
  tipoReparo?: string;
  quantidadeAmassados?: number;
  quantidadeImpactosMaior25?: number;
  quantidadeImpactosMenor25?: number;
  amassadosAte2?: number;
  amassadosAte5?: number;
  amassadosAcima5?: number;
  observacoes?: string;
  fotos?: string[];
}

export interface Service {
  received?: boolean | null;
  paid?: boolean | null;
  id: number;
  status: ServiceStatus | null;
  previousStatusBeforeCancellation?: ServiceStatus | null;
  statusLabel: string | null;
  workshopId: number | null;
  workshop: string | null;
  workshopTradeName?: string | null;
  workshopLegalName?: string | null;
  workshopResponsible?: string | null;
  workshopCity: string | null;
  workshopCountry: string | null;
  technicianId: number | null;
  technician: string | null;
  manualTechnicianName?: string | null;
  serviceDate?: string | null;
  createdBy: string | null;
  vehicleId: number | null;
  licensePlate: string | null;
  chassis: string | null;
  model: string | null;
  brand?: string | null;
  vehicleModel?: string | null;
  vehiclePhotos?: Record<string, string>;
  inspectionType?: "simples" | "completa";
  detailedPrices?: Record<string, {tipo: "valor" | "porcentagem"; valor: number | null; visivel_app: boolean; habilitado_preenchimento_app?: boolean}>;
  calculatedPrices?: Record<string, {oficina: number | null; tecnico: number | null}> | null;
  canAdminAccept?: boolean;
  canAdminRefuse?: boolean;
  vehicleRepairs: ServiceVehicleRepair[];
  referenceInspectionRepairs?: ServiceVehicleRepair[] | null;
  vehiclePrice: number;
  startDate: string | null;
  endDate: string | null;
  quantityType: string | null;
  quantity: number | null;
  currency: string | null;
  totalAmount: number;
  technicianAmount: number | null;
  technicianPercentage: number | null;
  rating: number | null;
  expectedArrivalDate: string | null;
  expectedArrivalTime: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  logs?: ServiceLog[];
  inspections?: ServiceInspectionSummary[];
}
