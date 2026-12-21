<?php

namespace App\Http\Resources\Api\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;
use App\Support\ServicoPrecos;
use App\Support\ServicoFotosVeiculo;

class ServicoResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $veiculo = $this->primeiroVeiculo;
        $pericia = $this->relationLoaded('pericias')
            ? ($this->pericias->where('status.value', 'em_execucao')->sortByDesc('id')->first()
                ?? $this->pericias->sortByDesc('id')->first()) : null;
        $reparos = collect($pericia?->reparos_necessarios ?? [])->map(fn ($part) => array_replace($part, ['fotos' => []]))->keyBy('peca')
            ->replace(collect($veiculo?->reparos_execucao ?? [])->keyBy('peca')->all())->values();

        return [
            'id' => $this->id,
            'received' => $this->received,
            'paid' => $this->paid,
            'status' => $this->status?->value,
            'previousStatusBeforeCancellation' => $this->status_anterior_cancelamento,
            'statusLabel' => $this->status?->label(),
            'workshopId' => $this->oficina_id,
            'workshop' => $this->oficina?->nome_fantasia,
            'workshopTradeName' => $this->oficina?->nome_fantasia,
            'workshopLegalName' => $this->oficina?->razao_social,
            'workshopResponsible' => $this->oficina?->nome_responsavel,
            'workshopCity' => $this->oficina?->cidade,
            'workshopCountry' => $this->oficina?->pais,
            'technicianId' => $this->tecnico_id,
            'technician' => $this->tecnico?->nome_completo ?? $this->tecnico_nome_manual,
            'manualTechnicianName' => $this->tecnico_nome_manual,
            'serviceDate' => ($this->data_servico ?? $this->data_inicio ?? $this->created_at)?->format('Y-m-d'),
            'createdBy' => $this->nomeCriadoPor(),
            'vehicleId' => $this->primeiroVeiculo?->id,
            'licensePlate' => $this->primeiroVeiculo?->placa ?? $this->placa,
            'chassis' => $this->primeiroVeiculo?->chassi,
            'model' => $this->primeiroVeiculo?->marca_modelo ?? $this->modelo,
            'brand' => $this->primeiroVeiculo?->marca,
            'vehicleModel' => $this->primeiroVeiculo?->modelo,
            'vehiclePhotos' => collect(array_replace(ServicoFotosVeiculo::daPericia($this->resource), $this->primeiroVeiculo?->fotos_veiculo ?? []))
                ->filter(fn ($path) => is_string($path) && $path !== '')
                ->map(fn ($path) => Storage::disk('public')->url($path))->all(),
            'inspectionType' => $this->pericia_completa ? 'completa' : 'simples',
            'detailedPrices' => $this->precos_detalhados === null ? null : ServicoPrecos::normalizar($this->precos_detalhados),
            'calculatedPrices' => $this->precos_detalhados === null ? null : ServicoPrecos::calcularSeguro($this->precos_detalhados),
            'calculatedTotals' => $this->precos_detalhados === null ? null : ServicoPrecos::somarCalculados(ServicoPrecos::calcularSeguro($this->precos_detalhados)),
            'canAdminAccept' => in_array($this->status?->value, ['aguardando', 'em_breve', 'aguardando_aprovacao'], true) && $this->tecnico_id !== null,
            'canAdminRefuse' => in_array($this->status?->value, ['aguardando', 'em_breve', 'aguardando_aprovacao'], true) && $this->tecnico_id !== null,
            'vehicleRepairs' => $reparos->map(function ($repair) use ($veiculo) {
                $repair['especificacoes'] = array_replace($veiculo?->especificacoes_pecas[$repair['peca'] ?? ''] ?? [], $repair['especificacoes'] ?? []) ?: null;
                $repair['fotos'] = collect($repair['fotos'] ?? [])->map(fn ($path) => Storage::disk('public')->url($path))->all();
                return $repair;
            })->all(),
            'referenceInspectionRepairs' => $this->whenLoaded('pericias', fn () => $pericia
                ? collect($pericia->reparos_necessarios ?? [])->map(fn ($part) => array_replace($part, ['fotos' => []]))->values()->all()
                : null),
            'vehiclePrice' => (float) ($this->primeiroVeiculo?->preco_total ?? 0),
            'startDate' => $this->data_inicio?->format('Y-m-d'),
            'endDate' => $this->data_fim?->format('Y-m-d'),
            'quantityType' => $this->quantidade_tipo,
            'quantity' => $this->quantidade,
            'currency' => $this->moeda,
            'totalAmount' => (float) ($this->valor_total ?? 0),
            'technicianAmount' => $this->preco_tecnico === null ? null : (float) $this->preco_tecnico,
            'technicianPercentage' => $this->percentual_tecnico === null ? null : (float) $this->percentual_tecnico,
            'rating' => $this->avaliacao,
            'expectedArrivalDate' => $this->data_prevista_chegada?->format('Y-m-d'),
            'expectedArrivalTime' => $this->horario_previsto_chegada,
            'notes' => $this->observacoes,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
            'inspections' => $this->whenLoaded('pericias', fn () => $this->pericias->map(fn ($pericia) => [
                'id' => $pericia->id,
                'publicNumber' => $pericia->numero_publico,
                'status' => $pericia->status?->value,
                'statusLabel' => $pericia->status?->label(),
                'licensePlate' => $pericia->placa,
            ])),
            'logs' => $this->whenLoaded('logs', fn () => $this->logs->map(fn ($log) => [
                'id' => $log->id,
                'type' => $log->tipo?->value,
                'description' => $log->descricao,
                'reason' => $log->motivo,
                'workshop' => $log->oficina?->nome_fantasia,
                'technician' => $log->tecnico?->nome_completo,
                'periciaId' => $log->pericia_id,
                'payload' => $log->payload,
                'createdAt' => $log->created_at,
            ])),
        ];
    }

    private function nomeCriadoPor(): ?string
    {
        $usuario = $this->criadoPor;

        if (! $usuario) {
            return null;
        }

        return match ($usuario->perfil) {
            'OFICINA' => $usuario->oficina?->nome_fantasia,
            'TECNICO' => $usuario->tecnico?->nome_completo,
            default => $usuario->nome,
        };
    }
}
