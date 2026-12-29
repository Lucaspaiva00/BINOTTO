<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\ServicoLogTipoEnum;
use App\Enums\ServicoStatusEnum;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Admin\StoreServicoRequest;
use App\Http\Resources\Api\Admin\ServicoResource;
use App\Http\Services\ConfirmarServicoService;
use App\Http\Services\CriarServicoService;
use App\Models\Oficina;
use App\Models\Pericia;
use App\Models\ContaReceber;
use App\Models\ContaPagar;
use App\Models\Servico;
use App\Models\ServicoLog;
use App\Support\ServicoPrecos;
use Barryvdh\DomPDF\Facade\Pdf;
use Exception;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ServicoController extends Controller
{
    public function __construct(
        private readonly CriarServicoService $criarServicoService,
    ) {
    }

    public function index(Request $request)
    {
        $ordem = $request->validate(['ordem_data' => 'nullable|in:asc,desc'])['ordem_data'] ?? 'desc';
        $preco = $request->validate([
            'preco_minimo' => ['sometimes', 'numeric', 'min:0'],
            'preco_maximo' => ['sometimes', 'numeric', 'min:0', ...($request->filled('preco_minimo') ? ['gte:preco_minimo'] : [])],
        ]);
        $query = Servico::query()
            ->when($request->input('status'), function ($query, $status) {
                $query->where('status', $status);
            })
            ->when($request->input('pais'), function ($query, $pais) {
                $query->whereHas('oficina', fn ($o) => $o->whereRaw('LOWER(pais) = LOWER(?)', [$pais]));
            })
            ->when($request->filled('oficina_id'), function ($query) use ($request) {
                $query->where('oficina_id', $request->integer('oficina_id'));
            })
            ->when($request->filled('tecnico'), function ($query) use ($request) {
                $term = '%'.strtolower((string) $request->input('tecnico')).'%';
                $query->where(function ($inner) use ($term) {
                    $inner->whereRaw('LOWER(tecnico_nome_manual) LIKE ?', [$term])
                        ->orWhereHas('tecnico', fn ($tech) => $tech->whereRaw('LOWER(nome_completo) LIKE ?', [$term]));
                });
            })
            ->when($request->filled('cidade'), function ($query) use ($request) {
                $cidade = trim((string) $request->input('cidade'));
                $query->whereHas('oficina', fn ($oficina) => $oficina->whereRaw('LOWER(cidade) LIKE LOWER(?)', ["%{$cidade}%"]));
            })
            // A data do serviço corresponde à coluna exibida na listagem; legados usam início/criação.
            ->when($request->filled('data_inicial'), function ($query) use ($request) {
                $query->whereRaw('DATE(COALESCE(data_servico, data_inicio, created_at)) >= ?', [$request->input('data_inicial')]);
            })
            ->when($request->filled('data_final'), function ($query) use ($request) {
                $query->whereRaw('DATE(COALESCE(data_servico, data_inicio, created_at)) <= ?', [$request->input('data_final')]);
            })
            ->when($request->input('busca'), function ($query, $busca) {
                $termo = trim($busca);
                $placa = strtoupper(str_replace('-', '', $termo));

                $query->where(function ($q) use ($termo, $placa) {
                    $q->whereHas('oficina', function ($o) use ($termo) {
                        $o->where('nome_fantasia', 'like', "%{$termo}%")
                            ->orWhere('cidade', 'like', "%{$termo}%");
                    })
                        ->orWhere('tecnico_nome_manual', 'like', "%{$termo}%")
                        ->orWhereHas('tecnico', fn ($t) => $t->where('nome_completo', 'like', "%{$termo}%"))
                        ->orWhereHas('criadoPor.oficina', fn ($o) => $o->where('nome_fantasia', 'like', "%{$termo}%"))
                        ->orWhereHas('criadoPor.tecnico', fn ($t) => $t->where('nome_completo', 'like', "%{$termo}%"))
                        ->orWhereHas('primeiroVeiculo', function ($v) use ($placa, $termo) {
                            $v->where('placa', 'like', "%{$placa}%")
                                ->orWhere('marca_modelo', 'like', "%{$termo}%")
                                ->orWhere('chassi', 'like', "%{$termo}%");
                        });

                    if (is_numeric($termo)) {
                        $q->orWhere('id', $termo);
                    }
                });
            });

        foreach (['marca', 'modelo'] as $field) {
            if ($request->filled($field)) {
                $term = '%'.mb_strtolower(trim((string) $request->input($field))).'%';
                $query->whereHas('primeiroVeiculo', fn ($vehicle) => $vehicle->where(function ($match) use ($field, $term) {
                    $match->whereRaw("LOWER($field) LIKE ?", [$term])
                        ->orWhere(fn ($legacy) => $legacy->whereNull($field)->whereRaw('LOWER(marca_modelo) LIKE ?', [$term]));
                }));
            }
        }
        if ($request->filled('observacoes')) {
            $query->whereRaw('LOWER(observacoes) LIKE ?', ['%'.mb_strtolower((string) $request->input('observacoes')).'%']);
        }

        foreach (['placa', 'chassi'] as $field) {
            if (! $request->filled($field)) continue;
            $term = '%'.strtoupper(preg_replace('/\s+/u', '', (string) $request->input($field)) ?? '').'%';
            $query->whereHas('primeiroVeiculo', fn ($vehicle) =>
                $vehicle->whereRaw("REPLACE(UPPER($field), ' ', '') LIKE ?", [$term]));
        }

        $financialFilters = $request->validate([
            'preco_tecnico' => 'sometimes|required|numeric',
            'desmontagem' => 'sometimes|required|numeric',
            'percentual_tecnico' => 'sometimes|required|numeric',
            'comissao' => 'sometimes|required|numeric',
        ]);
        $billedTotals = [];
        $matchingIds = [];
        foreach ((clone $query)->select('id', 'moeda', 'valor_total', 'precos_detalhados', 'preco_tecnico', 'percentual_tecnico')->lazyById() as $servico) {
            $calculados = ServicoPrecos::calcularSeguro($servico->precos_detalhados ?? []);
            $total = round(($calculados['carro']['oficina'] ?? (float) $servico->valor_total)
                + ($calculados['desmontagem']['oficina'] ?? 0), 2);
            if ($preco && ($total < ($preco['preco_minimo'] ?? 0) || $total > ($preco['preco_maximo'] ?? INF))) {
                continue;
            }
            if ($financialFilters) {
                $technician = $calculados['carro']['tecnico'] ?? $servico->preco_tecnico;
                $amounts = [
                    'preco_tecnico' => $technician,
                    'desmontagem' => $calculados['desmontagem']['oficina'] ?? null,
                    'percentual_tecnico' => $servico->percentual_tecnico,
                    'comissao' => $total - ($technician ?? 0) - ($calculados['desmontagem']['tecnico'] ?? 0),
                ];
                foreach ($financialFilters as $field => $amount) {
                    if ($amounts[$field] === null || round((float) $amounts[$field], 2) !== round((float) $amount, 2)) {
                        continue 2;
                    }
                }
            }
            if ($preco || $financialFilters) {
                $matchingIds[] = $servico->id;
            }
            $currency = $servico->moeda ?: 'EUR';
            $billedTotals[$currency] = ($billedTotals[$currency] ?? 0) + (int) round($total * 100);
        }
        if ($preco || $financialFilters) {
            $query->whereIntegerInRaw('id', $matchingIds);
        }

        $servicos = $query->with(['oficina', 'tecnico', 'primeiroVeiculo', 'criadoPor.oficina', 'criadoPor.tecnico'])
            ->orderByRaw('COALESCE(data_servico, data_inicio, created_at) '.$ordem)
            ->orderBy('id', $ordem)
            ->paginate($request->integer('per_page', 20));

        $ids = $servicos->getCollection()->modelKeys();
        $receipts = \App\Models\ContaReceber::whereIn('servico_id', $ids)->where('status', '<>', 'cancelado')
            ->get(['servico_id', 'status', 'status_fatura', 'valor_servico', 'parcelas'])->groupBy('servico_id');
        $payments = \App\Models\ContaPagar::whereIn('servico_id', $ids)->where('status', '<>', 'cancelado')
            ->whereNotNull('tecnico_id')->where('valor_a_pagar', '>', 0)
            ->get(['servico_id', 'status', 'valor_pago', 'valor_a_pagar'])->groupBy('servico_id');
        foreach ($servicos as $service) {
            $in = $receipts->get($service->id, collect());
            $out = $payments->get($service->id, collect());
            $service->received = $in->isEmpty() ? null : $in->every(fn ($row) =>
                in_array($row->status?->value, ['recebido', 'pago'], true) || $row->status_fatura === 'paga'
                || ($row->valor_servico > 0 && collect($row->parcelas)->sum('valor_pago') >= $row->valor_servico));
            $service->paid = $out->isEmpty() ? null : $out->every(fn ($row) =>
                $row->status?->value === 'pago' || $row->valor_pago >= $row->valor_a_pagar);
        }

        return ServicoResource::collection($servicos)->additional([
            'billedTotals' => (object) array_map(fn (int $cents) => $cents / 100, $billedTotals),
        ]);
    }

    public function confirm(int $id, Request $request, ConfirmarServicoService $confirmacao)
    {
        $confirmacao->confirmar($id, $request->user());

        return $this->show($id);
    }

    public function generatePdf(int $id)
    {
        $servico = Servico::with(['tecnico', 'oficina', 'primeiroVeiculo'])->findOrFail($id);

        return Pdf::loadView('pdf.executado', [
            'servico' => $servico,
            'podeVerValor' => true,
            'painelAdmin' => true,
        ])->download("servico-{$servico->id}.pdf");
    }

    public function show(int $id)
    {
        $servico = Servico::with([
            'oficina',
            'tecnico',
            'primeiroVeiculo',
            'pericias',
            'criadoPor.oficina',
            'criadoPor.tecnico',
            'logs.oficina',
            'logs.tecnico',
        ])->find($id);

        if (! $servico) {
            return response()->json(['message' => __('main.service_not_found')], 404);
        }

        return response()->json(['data' => new ServicoResource($servico)]);
    }

    /**
     * Cria uma solicitação administrativa, seguindo o mesmo fluxo do app da oficina.
     */
    public function store(StoreServicoRequest $request)
    {
        // Solicitação completa enviada pelo painel: mantém todos os campos do serviço e
        // não confunde "sem técnico" (aberto a interessados) com "técnico designado".
        if ($request->boolean('modo_completo')) {
            $data = $request->validated();
            if (($data['remuneracao_tipo'] ?? null) === 'porcentagem' && ($data['remuneracao_tecnico'] ?? 0) > 100) {
                throw ValidationException::withMessages(['remuneracao_tecnico' => ['A porcentagem deve estar entre 0 e 100.']]);
            }
            $oficina = Oficina::findOrFail($data['oficina_id']);
            if (! $oficina->podeSolicitarTecnico()) {
                throw ValidationException::withMessages(['oficina_id' => [__('main.service_workshop_address_required')]]);
            }
            $servico = DB::transaction(function () use ($data, $request, $oficina) {
                $pericia = null;
                if (! empty($data['pericia_id'])) {
                    $pericia = Pericia::whereKey($data['pericia_id'])->lockForUpdate()->firstOrFail();
                    if ((int) $pericia->oficina_id !== (int) $oficina->id || $pericia->status?->value !== 'concluida' || $pericia->servico_id) {
                        throw ValidationException::withMessages(['pericia_id' => ['Selecione uma perícia concluída, da mesma oficina e ainda sem serviço.']]);
                    }
                }
                $assigned = ! empty($data['tecnico_id']);
                $servico = Servico::create([
                    'oficina_id' => $oficina->id,
                    'tecnico_id' => $data['tecnico_id'] ?? null,
                    'tecnico_nome_manual' => empty($data['tecnico_id']) ? ($data['tecnico_nome_manual'] ?? null) : null,
                    'data_servico' => $data['data_servico'] ?? now()->toDateString(),
                    'tecnico_label' => $oficina->cidade,
                    'criado_por_usuario_id' => $request->user()->id,
                    'data_inicio' => $data['data_inicio'] ?? null,
                    'data_fim' => $data['data_fim'] ?? null,
                    'quantidade_tipo' => $data['quantidade_tipo'] ?? 'carros',
                    'quantidade' => $data['quantidade'] ?? 1,
                    'moeda' => 'EUR',
                    'status' => $data['status'] ?? ServicoStatusEnum::EM_BREVE->value,
                    'observacoes' => $data['observacoes'] ?? null,
                    'valor_total' => $data['valor_total'] ?? 0,
                    'preco_tecnico' => ($data['remuneracao_tipo'] ?? null) === 'valor' ? ($data['remuneracao_tecnico'] ?? 0) : null,
                    'percentual_tecnico' => ($data['remuneracao_tipo'] ?? null) === 'porcentagem' ? ($data['remuneracao_tecnico'] ?? 0) : null,
                    'disponivel_para_todos' => ! $assigned,
                    'liberado_para_todos_em' => $assigned ? null : now(),
                ]);
                $servico->veiculos()->create([
                    'placa' => $this->nullableUpper($data['placa'] ?? null),
                    'chassi' => $this->nullableUpper($data['chassi'] ?? null),
                    'marca' => $data['marca'] ?? $pericia?->marca,
                    'modelo' => $data['modelo'] ?? $pericia?->modelo,
                    'marca_modelo' => $data['marca_modelo'] ?? null,
                    'preco_total' => $data['valor_total'] ?? 0,
                    'reparos_execucao' => $data['reparos_execucao'] ?? [],
                ]);
                if ($pericia) {
                    $pericia->update(['servico_id' => $servico->id]);
                }
                ServicoLog::create([
                    'servico_id' => $servico->id,
                    'oficina_id' => $oficina->id,
                    'tecnico_id' => $servico->tecnico_id,
                    'tipo' => ServicoLogTipoEnum::SERVICO_CRIADO,
                    'descricao' => 'Administrador criou solicitação completa',
                    'payload' => [
                        'status' => $servico->status?->value,
                        'disponivel_para_todos' => $servico->disponivel_para_todos,
                    ],
                ]);
                return $servico;
            });
            $notify = ! empty($data['tecnico_id']) ? [(int) $data['tecnico_id']] : [];
            $this->criarServicoService->notificarTecnicos($notify, $servico);
            return response()->json(['data' => new ServicoResource($servico->fresh()->load([
                'oficina', 'tecnico', 'primeiroVeiculo', 'criadoPor.oficina', 'criadoPor.tecnico',
            ]))], 201);
        }
        try {
            $oficina = Oficina::findOrFail($request->integer('oficina_id'));

            $resultado = $this->criarServicoService->criar(
                $oficina,
                $request->user(),
                [
                    // A moeda não é mais solicitada na tela. O sistema trabalha com EUR nesse fluxo.
                    'moeda' => 'EUR',
                    'observacoes' => $request->input('observacoes'),
                    'data_inicio' => $request->input('data_inicio'),
                    'data_fim' => $request->input('data_fim'),
                    'quantidade' => $request->input('quantidade'),
                    'quantidade_tipo' => $request->input('quantidade_tipo'),
                    'descricaoLog' => 'Administrador criou a solicitação',
                ]
            );

            $servico = $resultado['servico']->load([
                'oficina',
                'tecnico',
                'primeiroVeiculo',
                'criadoPor.oficina',
                'criadoPor.tecnico',
            ]);

            return response()->json(['data' => new ServicoResource($servico)], 201);
        } catch (ValidationException $e) {
            throw $e;
        } catch (Exception $e) {
            Log::error('Erro ao criar solicitação (admin)', [
                'message' => $e->getMessage(),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
            ]);

            return response()->json(['message' => __('main.service_create_error')], 500);
        }
    }

    /**
     * Cria um serviço completo diretamente pelo painel administrativo.
     */
    public function storeDirect(Request $request)
    {
        $request->merge([
            'placa' => preg_replace('/\s+/u', '', (string) $request->input('placa', '')),
            'chassi' => preg_replace('/\s+/u', '', (string) $request->input('chassi', '')),
        ]);
        $request->validate([
            'referencia_veiculo' => ['nullable', Rule::in(['placa', 'chassi', 'ambos'])],
            'placa' => ['required_without:chassi', 'required_if:referencia_veiculo,placa,ambos', 'nullable', 'string', 'max:20'],
            'chassi' => ['required_without:placa', 'required_if:referencia_veiculo,chassi,ambos', 'nullable', 'string', 'max:30'],
        ]);
        $data = $this->validateAdminService($request, true);

        try {
            $servico = DB::transaction(function () use ($request, $data) {
                $servico = Servico::create([
                    'oficina_id' => $data['oficina_id'],
                    'tecnico_id' => $data['tecnico_id'] ?? null,
                    'tecnico_nome_manual' => empty($data['tecnico_id']) ? ($data['tecnico_nome_manual'] ?? null) : null,
                    'data_servico' => $data['data_servico'] ?? now()->toDateString(),
                    'criado_por_usuario_id' => $request->user()->id,
                    'data_inicio' => $data['data_inicio'] ?? null,
                    'data_fim' => $data['data_fim'] ?? null,
                    'quantidade_tipo' => 'carros',
                    'quantidade' => 1,
                    'moeda' => 'EUR',
                    'valor_total' => $data['valor_total'] ?? 0,
                    'preco_tecnico' => ($data['remuneracao_tipo'] ?? null) === 'valor'
                        ? ($data['remuneracao_tecnico'] ?? null)
                        : null,
                    'percentual_tecnico' => ($data['remuneracao_tipo'] ?? null) === 'porcentagem'
                        ? ($data['remuneracao_tecnico'] ?? null)
                        : null,
                    'status' => $data['status'],
                    'aceito_em' => $data['status'] === ServicoStatusEnum::ACEITO->value && ! empty($data['tecnico_id']) ? now() : null,
                    'observacoes' => $data['observacoes'] ?? null,
                    'disponivel_para_todos' => false,
                    'liberado_para_todos_em' => now(),
                ]);

                $servico->veiculos()->create([
                    'placa' => $this->nullableUpper($data['placa'] ?? null),
                    'chassi' => $this->nullableUpper($data['chassi'] ?? null),
                    'marca' => $data['marca'] ?? null,
                    'modelo' => $data['modelo'] ?? null,
                    'marca_modelo' => $data['marca_modelo'] ?? null,
                    'preco_total' => $data['valor_total'] ?? 0,
                    'reparos_execucao' => [],
                ]);

                ServicoLog::create([
                    'servico_id' => $servico->id,
                    'oficina_id' => $servico->oficina_id,
                    'tecnico_id' => $servico->tecnico_id,
                    'tipo' => ServicoLogTipoEnum::SERVICO_CRIADO,
                    'descricao' => 'Administrador criou o serviço diretamente',
                    'payload' => [
                        'status' => $servico->status?->value,
                        'valor_total' => $servico->valor_total,
                        'preco_tecnico' => $servico->preco_tecnico,
                        'percentual_tecnico' => $servico->percentual_tecnico,
                    ],
                ]);

                return $servico;
            });

            return response()->json([
                'data' => new ServicoResource($servico->fresh()->load([
                    'oficina', 'tecnico', 'primeiroVeiculo', 'criadoPor.oficina', 'criadoPor.tecnico',
                ])),
            ], 201);
        } catch (Exception $e) {
            Log::error('Erro ao criar serviço completo (admin)', [
                'message' => $e->getMessage(),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
            ]);

            return response()->json(['message' => __('main.service_create_error')], 500);
        }
    }

    /**
     * Edição centralizada da tela de serviço do painel.
     */
    public function update(Request $request, int $id)
    {
        $servico = Servico::with('primeiroVeiculo')->find($id);
        if (! $servico) {
            return response()->json(['message' => __('main.service_not_found')], 404);
        }

        $data = $this->validateAdminService($request, false);

        try {
            DB::transaction(function () use ($servico, $data) {
                $updates = [];
                foreach (['oficina_id', 'tecnico_id', 'tecnico_nome_manual', 'data_servico', 'data_inicio', 'data_fim', 'status', 'observacoes'] as $field) {
                    if (array_key_exists($field, $data)) {
                        $updates[$field] = $data[$field];
                    }
                }

                if (! empty(array_key_exists('tecnico_id', $updates) ? $updates['tecnico_id'] : $servico->tecnico_id)) {
                    $updates['tecnico_nome_manual'] = null;
                }

                if (array_key_exists('valor_total', $data)) {
                    // Zero é um valor válido e não pode ser convertido em null por lógica truthy/falsy.
                    $updates['valor_total'] = $data['valor_total'];
                }

                if (array_key_exists('remuneracao_tipo', $data)) {
                    $valor = $data['remuneracao_tecnico'] ?? null;
                    if ($data['remuneracao_tipo'] === 'porcentagem') {
                        $updates['percentual_tecnico'] = $valor;
                        $updates['preco_tecnico'] = null;
                    } elseif ($data['remuneracao_tipo'] === 'valor') {
                        $updates['preco_tecnico'] = $valor;
                        $updates['percentual_tecnico'] = null;
                    } else {
                        $updates['preco_tecnico'] = null;
                        $updates['percentual_tecnico'] = null;
                    }
                }

                if ($updates) {
                    $servico->update($updates);
                }

                $hasVehicleFields = collect(['placa', 'chassi', 'marca_modelo', 'marca', 'modelo', 'valor_total'])
                    ->contains(fn ($key) => array_key_exists($key, $data));

                if ($hasVehicleFields) {
                    $veiculo = $servico->primeiroVeiculo ?: $servico->veiculos()->create([
                        'preco_total' => 0,
                        'reparos_execucao' => [],
                    ]);

                    $vehicleUpdates = [];
                    if (array_key_exists('placa', $data)) {
                        $vehicleUpdates['placa'] = $this->nullableUpper($data['placa']);
                    }
                    if (array_key_exists('chassi', $data)) {
                        $vehicleUpdates['chassi'] = $this->nullableUpper($data['chassi']);
                    }
                    if (array_key_exists('marca_modelo', $data)) {
                        $vehicleUpdates['marca_modelo'] = $data['marca_modelo'];
                    }
                    foreach (['marca', 'modelo'] as $field) {
                        if (array_key_exists($field, $data)) $vehicleUpdates[$field] = $data[$field];
                    }
                    if (array_key_exists('valor_total', $data)) {
                        $vehicleUpdates['preco_total'] = $data['valor_total'];
                    }
                    if ($vehicleUpdates) {
                        $veiculo->update($vehicleUpdates);
                    }
                }

                ServicoLog::create([
                    'servico_id' => $servico->id,
                    'oficina_id' => $servico->oficina_id,
                    'tecnico_id' => $servico->tecnico_id,
                    'tipo' => ServicoLogTipoEnum::SERVICO_ATUALIZADO,
                    'descricao' => 'Administrador atualizou o serviço',
                    'payload' => [
                        'status' => $servico->status?->value,
                        'valor_total' => $servico->valor_total,
                        'preco_tecnico' => $servico->preco_tecnico,
                        'percentual_tecnico' => $servico->percentual_tecnico,
                    ],
                ]);
            });

            return response()->json([
                'data' => new ServicoResource($servico->fresh()->load([
                    'oficina',
                    'tecnico',
                    'primeiroVeiculo',
                    'pericias',
                    'criadoPor.oficina',
                    'criadoPor.tecnico',
                    'logs.oficina',
                    'logs.tecnico',
                ])),
            ]);
        } catch (Exception $e) {
            Log::error('Erro ao atualizar serviço (admin)', [
                'servico_id' => $id,
                'message' => $e->getMessage(),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
            ]);

            return response()->json(['message' => 'Erro ao atualizar serviço.'], 500);
        }
    }

    /**
     * Exclusão administrativa segura: nunca remove perícias ou registros financeiros.
     */
    public function destroy(Request $request, int $id)
    {
        $validated = $request->validate(['excluir_financeiro' => ['sometimes', 'boolean']]);

        return DB::transaction(function () use ($id, $validated) {
            $servico = Servico::query()->lockForUpdate()->find($id);
            if (! $servico) {
                return response()->json(['message' => 'Serviço não encontrado.'], 404);
            }

            // Apenas serviços em breve, aguardando, aceitos ou cancelados podem ser excluídos.
            if (! in_array($servico->status, [
                ServicoStatusEnum::EM_BREVE,
                ServicoStatusEnum::AGUARDANDO,
                ServicoStatusEnum::ACEITO,
                ServicoStatusEnum::CANCELADO,
            ], true)) {
                return response()->json([
                    'message' => 'Apenas serviços em breve, aguardando, aceitos ou cancelados podem ser excluídos.',
                ], 409);
            }

            $receber = ContaReceber::where('servico_id', $id);
            $pagar = ContaPagar::where('servico_id', $id);
            if (! array_key_exists('excluir_financeiro', $validated) && ($receber->exists() || $pagar->exists())) {
                return response()->json([
                    'message' => 'Escolha se deseja excluir os lançamentos financeiros vinculados.',
                ], 409);
            }

            if ($validated['excluir_financeiro'] ?? false) {
                $receber->delete();
                $pagar->delete();
            }

            // A perícia permanece no histórico da oficina, sem vínculo com o serviço excluído.
            $servico->pericias()->update(['servico_id' => null]);

            $servico->logs()->delete();
            $servico->recusas()->delete();
            $servico->veiculos()->delete();
            $servico->delete();

            return response()->json(['message' => 'Serviço excluído com sucesso.']);
        });
    }

    private function validateAdminService(Request $request, bool $creating): array
    {
        $required = $creating ? 'required' : 'sometimes';
        $statusValues = array_column(ServicoStatusEnum::cases(), 'value');

        return $request->validate([
            'oficina_id' => [$required, 'integer', 'exists:oficinas,id'],
            'tecnico_id' => ['sometimes', 'nullable', 'integer', 'exists:tecnicos,id'],
            'status' => [$required, 'string', Rule::in($statusValues)],
            'data_servico' => ['sometimes', 'date_format:Y-m-d'],
            'tecnico_nome_manual' => ['sometimes', 'nullable', 'string', 'max:150'],
            'data_inicio' => ['sometimes', 'nullable', 'date'],
            'data_fim' => ['sometimes', 'nullable', 'date', 'after_or_equal:data_inicio'],
            'placa' => ['sometimes', 'nullable', 'string', 'max:20'],
            'chassi' => ['sometimes', 'nullable', 'string', 'max:30'],
            'marca_modelo' => ['sometimes', 'nullable', 'string', 'max:255'],
            'marca' => ['sometimes', 'nullable', 'string', 'max:120'],
            'modelo' => ['sometimes', 'nullable', 'string', 'max:120'],
            'valor_total' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'remuneracao_tipo' => ['sometimes', 'nullable', Rule::in(['valor', 'porcentagem'])],
            'remuneracao_tecnico' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'observacoes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);
    }

    private function nullableUpper(?string $value): ?string
    {
        $value = trim((string) $value);
        return $value === '' ? null : strtoupper($value);
    }
}
