import { api } from "./api/client";
import type { PaginatedResponse } from "@/types/api";
import type { FinanceOrigin, FinanceStatus, Receivable, ReceivablePayload } from "@/types/finance";

const BASE_URL = "/contas-receber";

export interface ListReceivablesParams {
  servico_de?: string;
  servico_ate?: string;
  veiculo?: string;
  referencia?: string;
  tecnico?: string;
  valor_de?: string;
  valor_ate?: string;
  data_de?: string;
  data_ate?: string;
  status?: FinanceStatus;
  origem?: FinanceOrigin;
  busca?: string;
  oficina_id?: number;
  page?: number;
  per_page?: number;
  somente_faturas?: boolean;
  painel_faturas?: boolean;
}

export interface ReceivableSummary {
  balance: number;
  overdue: number;
  open_invoices: number;
}

export type ReceivablesResponse = PaginatedResponse<Receivable> & { invoiceTotals?: import("@/types/finance").InvoiceTotals; summary: ReceivableSummary };

export const receivableService = {
  async list(params?: ListReceivablesParams): Promise<ReceivablesResponse> {
    const { data } = await api.get<ReceivablesResponse>(BASE_URL, { params });
    return data;
  },

  async show(id: number | string): Promise<Receivable> {
    const { data } = await api.get<{ data: Receivable }>(`${BASE_URL}/${id}`);
    return data.data;
  },

  async create(payload: ReceivablePayload): Promise<Receivable> {
    const { data } = await api.post<{ message: string; data: Receivable }>(BASE_URL, payload);
    return data.data;
  },

  async update(id: number | string, payload: ReceivablePayload): Promise<Receivable> {
    const { data } = await api.put<{ message: string; data: Receivable }>(`${BASE_URL}/${id}`, payload);
    return data.data;
  },

  async remove(id: number | string, deleteService = false): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`${BASE_URL}/${id}`, { params: { excluir_servico: deleteService ? 1 : 0 } });
    return data;
  },
};
