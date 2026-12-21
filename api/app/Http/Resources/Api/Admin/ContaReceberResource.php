<?php

namespace App\Http\Resources\Api\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ContaReceberResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $veiculo = $this->servico?->primeiroVeiculo;
        $refType = $this->referencia_veiculo_tipo ?: ($veiculo?->placa ? 'placa' : ($veiculo?->chassi ? 'chassi' : null));
        return [
            'id' => $this->id,
            'origin' => $this->origem,
            'workshopId' => $this->oficina_id,
            'workshop' => $this->oficina?->nome_fantasia,
            'city' => $this->oficina?->cidade,
            'country' => $this->oficina?->pais,
            'technicianId' => $this->tecnico_id,
            'technician' => $this->tecnico?->nome_completo ?? $this->servico?->tecnico_nome_manual,
            'currency' => $this->servico?->moeda ?: 'EUR',
            'serviceId' => $this->servico_id,
            'serviceDate' => ($this->servico?->data_servico ?? $this->servico?->data_inicio ?? $this->servico?->created_at)?->format('Y-m-d'),
            'brand' => $veiculo?->marca,
            'vehicleModel' => $veiculo?->modelo,
            'plate' => $veiculo?->placa,
            'chassis' => $veiculo?->chassi,
            'vehicleReferenceType' => $refType,
            'vehicleReference' => $refType === 'chassi' ? $veiculo?->chassi : $veiculo?->placa,
            'description' => $this->descricao,
            'serviceAmount' => (float) $this->valor_servico,
            'platformAmount' => (float) $this->valor_plataforma,
            'paidBy' => $this->quem_pagou,
            'client' => $this->cliente,
            'category' => $this->categoria,
            'paymentMethod' => $this->forma_pagamento,
            'vat' => $this->iva === null ? null : (float) $this->iva,
            'accounting' => $this->contabilidade,
            'invoice' => $this->fatura,
            'invoiceAttachment' => (bool) $this->fatura_nome,
            'invoiceFileName' => $this->fatura_nome,
            'invoiceNumber' => $this->numero_fatura,
            'invoiceStatus' => $this->status_fatura,
            'technicianPayment' => $this->when($this->technician_payments !== null, fn () =>
                (int) $this->technician_payments === 0 ? null
                    : ((int) $this->technician_payments_complete === (int) $this->technician_payments ? 'total'
                        : ((int) $this->technician_payments_started > 0 ? 'parcial' : 'pendente'))),
            'installments' => $this->parcelas ?? [],
            'receivedDate' => $this->data_recebimento?->format('Y-m-d'),
            'notes' => $this->observacoes,
            'issueDate' => $this->data_emissao?->format('Y-m-d'),
            'launchDate' => $this->data_lancamento?->format('Y-m-d'),
            'dueDate' => $this->data_vencimento?->format('Y-m-d'),
            'status' => $this->status?->value,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
