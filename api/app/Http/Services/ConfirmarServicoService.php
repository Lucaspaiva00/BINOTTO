<?php

namespace App\Http\Services;

use App\Enums\ServicoLogTipoEnum;
use App\Enums\ServicoStatusEnum;
use App\Models\Servico;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class ConfirmarServicoService
{
    public function confirmar(int $id, User $usuario, array $dados = []): Servico
    {
        return DB::transaction(function () use ($id, $usuario, $dados) {
            $query = Servico::query();
            if ($usuario->perfil === 'OFICINA') {
                $oficina = $usuario->oficina;
                abort_if(!$oficina, 404, __('main.service_not_found'));
                $query->where('oficina_id', $oficina->id);
            } else {
                abort_unless($usuario->perfil === 'ADMIN', 403);
            }

            $servico = $query->lockForUpdate()->find($id);
            abort_if(!$servico, 404, __('main.service_not_found'));

            if ($servico->status === ServicoStatusEnum::CONCLUIDO) {
                return $servico;
            }

            abort_unless($servico->status === ServicoStatusEnum::FINALIZADO, 409, __('main.service_not_finished'));

            $servico->update([
                'status' => ServicoStatusEnum::CONCLUIDO,
                'avaliacao' => $dados['avaliacao'] ?? $servico->avaliacao,
                'valor_total' => $dados['valor_final'] ?? $servico->valor_total,
            ]);

            $servico->logs()->create([
                'oficina_id' => $servico->oficina_id,
                'tipo' => ServicoLogTipoEnum::SERVICO_CONCLUIDO,
                'descricao' => 'Serviço confirmado',
                'payload' => [
                    'confirmado_por_usuario_id' => $usuario->id,
                    'confirmado_por' => $usuario->nome ?: $usuario->oficina?->nome_responsavel ?: $usuario->email,
                    'avaliacao' => $servico->avaliacao,
                    'valor_final' => $servico->valor_total,
                ],
            ]);

            return $servico;
        });
    }
}
