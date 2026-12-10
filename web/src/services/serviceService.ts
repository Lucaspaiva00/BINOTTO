import { api } from "./api/client";
import type { PaginatedResponse } from "@/types/api";
import type { Service, ServiceStatus } from "@/types/service";

const BASE_URL = "/servicos";

export interface ListServicesParams {
  page?: number;
  per_page?: number;
  status?: ServiceStatus;
  pais?: string;
  oficina_id?: number;
  cidade?: string;
  tecnico?: string;
  placa?: string;
  chassi?: string;
  data_inicial?: string;
  data_final?: string;
  preco_minimo?: number;
  preco_maximo?: number;
  busca?: string;
}

export interface CreateServiceRequestPayload {
  oficina_id: number;
  data_servico?: string;
  tecnico_nome_manual?: string | null;
  data_inicio: string;
  data_fim?: string;
  quantidade_tipo: "carros" | "dias";
  quantidade: number;
  observacoes?: string;
  modo_completo?: boolean;
  pericia_id?: number | null;
  tecnico_id?: number | null;
  status?: ServiceStatus;
  placa?: string | null;
  chassi?: string | null;
  marca_modelo?: string | null;
  marca?: string | null;
  modelo?: string | null;
  valor_total?: number;
  remuneracao_tipo?: "valor" | "porcentagem" | null;
  remuneracao_tecnico?: number | null;
  reparos_execucao?: Array<{
    peca: string;
    tipoReparo: string;
    quantidadeAmassados: number;
    quantidadeImpactosMaior25: number;
    quantidadeImpactosMenor25: number;
    observacoes: string;
  }>;
}

export interface AdminServicePayload {
  referencia_veiculo?: "placa" | "chassi" | "ambos";
  oficina_id: number;
  data_servico?: string;
  tecnico_nome_manual?: string | null;
  tecnico_id?: number | null;
  status: ServiceStatus;
  data_inicio?: string | null;
  data_fim?: string | null;
  placa?: string | null;
  chassi?: string | null;
  marca_modelo?: string | null;
  marca?: string | null;
  modelo?: string | null;
  valor_total?: number | null;
  remuneracao_tipo?: "valor" | "porcentagem" | null;
  remuneracao_tecnico?: number | null;
  observacoes?: string | null;
}

export type UpdateServicePayload = Partial<AdminServicePayload>;

export const serviceService = {
  async list(params?: ListServicesParams): Promise<PaginatedResponse<Service> & { billedTotals?: Record<string, number> }> {
    const { data } = await api.get<PaginatedResponse<Service> & { billedTotals?: Record<string, number> }>(BASE_URL, { params });
    return data;
  },

  async show(id: number | string): Promise<Service> {
    const { data } = await api.get<{ data: Service }>(`${BASE_URL}/${id}`);
    return data.data;
  },

  async downloadPdf(id: number): Promise<Blob> {
    const { data } = await api.get<Blob>(`${BASE_URL}/${id}/pdf`, { responseType: "blob" });
    return data;
  },

  async createRequest(payload: CreateServiceRequestPayload): Promise<Service> {
    const { data } = await api.post<{ data: Service }>(BASE_URL, payload);
    return data.data;
  },

  // Compatibilidade com chamadas já existentes no painel.
  async create(payload: CreateServiceRequestPayload): Promise<Service> {
    return this.createRequest(payload);
  },

  async createDirect(payload: AdminServicePayload): Promise<Service> {
    const { data } = await api.post<{ data: Service }>(`${BASE_URL}/direto`, payload);
    return data.data;
  },

  async update(id: number | string, payload: UpdateServicePayload): Promise<Service> {
    const { data } = await api.put<{ data: Service }>(`${BASE_URL}/${id}`, payload);
    return data.data;
  },

  async saveDetails(id: number | string, payload: FormData): Promise<Service> {
    const { data } = await api.post<{ data: Service }>(`${BASE_URL}/${id}/detalhes`, payload, {
      headers: { "Content-Type": undefined },
    });
    return data.data;
  },

  async remove(id: number | string, deleteFinance: boolean): Promise<string> {
    const { data } = await api.delete<{ message: string }>(`${BASE_URL}/${id}`, { data: { excluir_financeiro: deleteFinance } });
    return data.message;
  },

  async accept(id: number | string, technicianId: number): Promise<Service> {
    const { data } = await api.patch<{ data: Service }>(`${BASE_URL}/${id}/aceitar`, { tecnico_id: technicianId });
    return data.data;
  },

  async confirm(id: number | string): Promise<Service> {
    const { data } = await api.patch<{ data: Service }>(`${BASE_URL}/${id}/confirmar`);
    return data.data;
  },

  async refuse(id: number | string): Promise<Service> {
    const { data } = await api.patch<{ data: Service }>(`${BASE_URL}/${id}/recusar`);
    return data.data;
  },
};
