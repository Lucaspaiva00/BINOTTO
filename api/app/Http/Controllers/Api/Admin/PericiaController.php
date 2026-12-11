<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\Admin\PericiaResource;
use App\Http\Services\PericiaStorageService;
use App\Enums\PericiaStatusEnum;
use App\Models\Pericia;
use App\Models\Servico;
use App\Enums\ServicoStatusEnum;
use Barryvdh\DomPDF\Facade\Pdf;
use Exception;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class PericiaController extends Controller
{
    public function __construct(
        private readonly PericiaStorageService $periciaStorageService,
    ) {
    }

    public function index(Request $request)
    {
        $pericias = Pericia::query()
            ->select([
                'id',
                'placa',
                'chassi',
                'status',
                'prazo',
                'tipo',
                'marca_modelo',
                'marca', 'modelo', 'perito_nome', 'valor_desmontagem', 'valor_total', 'valor_sugerido_tecnico', 'coeficiente_aplicado', 'visibilidade_valores',
                'preco_sugerido',
                'valor_pericia',
                'moeda',
                'created_at',
                'oficina_id',
                'tecnico_id',
                'servico_id',
            ])
            ->with([
                'oficina:id,nome_fantasia,cidade,pais',
                'servico:id,observacoes',
                'tecnico:id,nome_completo',
            ])
            ->when($request->input('status'), function ($query, $status) {
                if (in_array($status, ['aberta', 'em_execucao', 'concluida', 'cancelada'], true)) {
                    $query->where('status', $status);
                }
            })
            ->when($request->input('tipo'), function ($query, $tipo) {
                if (in_array($tipo, ['simples', 'completa'], true)) {
                    $query->where('tipo', $tipo);
                }
            })
            ->when($request->filled('data_inicial'), fn ($query) => $query->whereDate('created_at', '>=', $request->data_inicial))
            ->when($request->filled('data_final'), fn ($query) => $query->whereDate('created_at', '<=', $request->data_final))
            ->when($request->filled('oficina'), fn ($query) => $query->whereHas('oficina', fn ($oficina) =>
                $oficina->whereRaw('LOWER(nome_fantasia) LIKE ?', ['%'.mb_strtolower($request->oficina).'%'])))
            ->when($request->filled('perito'), fn ($query) => $query->where(function ($inner) use ($request) {
                $term = '%'.mb_strtolower((string) $request->input('perito')).'%';
                $inner->whereRaw('LOWER(perito_nome) LIKE ?', [$term])
                    ->orWhereHas('tecnico', fn ($tecnico) => $tecnico->whereRaw('LOWER(nome_completo) LIKE ?', [$term]));
            }))
            ->when($request->filled('cidade'), fn ($query) => $query->whereHas('oficina', fn ($oficina) =>
                $oficina->whereRaw('LOWER(cidade) LIKE ?', ['%'.mb_strtolower((string) $request->input('cidade')).'%'])))
            ->when($request->filled('pais'), fn ($query) => $query->whereHas('oficina', fn ($oficina) =>
                $oficina->whereRaw('LOWER(pais) LIKE ?', ['%'.mb_strtolower((string) $request->input('pais')).'%'])))
            ->when($request->filled('placa'), fn ($query) => $query->whereRaw('UPPER(placa) LIKE ?', ['%'.strtoupper($request->placa).'%']))
            ->when($request->filled('chassi'), fn ($query) => $query->whereRaw('UPPER(chassi) LIKE ?', ['%'.strtoupper((string) $request->input('chassi')).'%']))
            ->when($request->filled('marca'), fn ($query) => $query->whereRaw('LOWER(marca) LIKE ?', ['%'.mb_strtolower((string) $request->input('marca')).'%']))
            ->when($request->filled('modelo'), fn ($query) => $query->where(function ($inner) use ($request) {
                $term = '%'.mb_strtolower((string) $request->input('modelo')).'%';
                $inner->whereRaw('LOWER(modelo) LIKE ?', [$term])->orWhereRaw('LOWER(marca_modelo) LIKE ?', [$term]);
            }))
            ->when($request->filled('observacao'), fn ($query) => $query->whereHas('servico', fn ($servico) =>
                $servico->whereRaw('LOWER(observacoes) LIKE ?', ['%'.mb_strtolower((string) $request->input('observacao')).'%'])))
            ->when(is_numeric($request->input('desmontagem_min')), fn ($query) => $query->where('valor_desmontagem', '>=', (float) $request->input('desmontagem_min')))
            ->when(is_numeric($request->input('desmontagem_max')), fn ($query) => $query->where('valor_desmontagem', '<=', (float) $request->input('desmontagem_max')))
            ->when(is_numeric($request->valor_min), fn ($query) => $query->whereRaw('COALESCE(valor_pericia, preco_sugerido) >= ?', [(float) $request->valor_min]))
            ->when(is_numeric($request->valor_max), fn ($query) => $query->whereRaw('COALESCE(valor_pericia, preco_sugerido) <= ?', [(float) $request->valor_max]))
            ->when($request->filled('busca'), function ($query) use ($request) {
                $term = trim($request->input('busca'));
                $plate = strtoupper(str_replace('-', '', $term));

                $query->where(function ($q) use ($term, $plate) {
                    $q->whereHas('oficina', function ($oficina) use ($term) {
                        $oficina->where('nome_fantasia', 'like', "%{$term}%");
                    })
                        ->orWhereRaw("REPLACE(UPPER(placa), '-', '') LIKE ?", ["%{$plate}%"]);

                    $numberTerm = ltrim($term, '#');
                    if (ctype_digit($numberTerm)) {
                        $number = (int) $numberTerm;
                        $q->orWhere('id', $number >= 1000 ? $number - 999 : $number);
                    }
                });
            })
            ->orderBy('created_at', $request->input('ordem_data') === 'asc' ? 'asc' : 'desc')
            ->orderBy('id', $request->input('ordem_data') === 'asc' ? 'asc' : 'desc')
            ->paginate($request->integer('per_page', 20));

        return PericiaResource::collection($pericias);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'oficina_id' => ['required', 'exists:oficinas,id'],
            'tecnico_id' => ['nullable', 'exists:tecnicos,id'],
            'placa' => ['required', 'string', 'max:20'],
            'chassi' => ['required', 'string', 'max:30'],
            'marca_modelo' => ['required', 'string', 'max:255'],
            'marca' => ['nullable', 'string', 'max:100'],
            'modelo' => ['nullable', 'string', 'max:150'],
            'perito_nome' => ['nullable', 'string', 'max:160'],
            'valor_desmontagem' => ['nullable', 'numeric', 'min:0'],
            'valor_sugerido_tecnico' => ['nullable', 'numeric', 'min:0'],
            'visibilidade_valores' => ['nullable', 'array'],
            'visibilidade_valores.*' => ['boolean'],
            'tipo' => ['required', 'in:simples,completa'],
            'prazo' => ['nullable', 'date'],
            'preco_sugerido' => ['nullable', 'numeric', 'min:0'],
            'valor_pericia' => ['nullable', 'numeric', 'min:0'],
            'reparos_necessarios' => ['nullable', 'json'],
        ]);

        $uploadedPaths = [
            'fotos' => [],
            'fotos_pericia_completa' => [],
            'fotos_reparos' => [],
        ];

        try {
            $repairsJson = json_decode($request->input('reparos_necessarios', '[]'), true) ?? [];
            validator(['reparos' => $repairsJson], [
                'reparos' => ['array'],
                'reparos.*' => ['array'],
                'reparos.*.avaliada' => ['sometimes', 'boolean'],
                'reparos.*.especificacoes' => ['sometimes', 'array:amassadosMenor25,amassados25a50,amassadosMaior50,cola,aluminio,percentual,ut,total'],
                'reparos.*.especificacoes.amassadosMenor25' => ['nullable', 'integer', 'min:0', 'max:9999'],
                'reparos.*.especificacoes.amassados25a50' => ['nullable', 'integer', 'min:0', 'max:9999'],
                'reparos.*.especificacoes.amassadosMaior50' => ['nullable', 'integer', 'min:0', 'max:9999'],
                'reparos.*.especificacoes.cola' => ['boolean'],
                'reparos.*.especificacoes.aluminio' => ['boolean'],
                'reparos.*.especificacoes.percentual' => ['nullable', 'numeric', 'min:0', 'max:100'],
                'reparos.*.especificacoes.ut' => ['nullable', 'integer', 'min:0', 'max:99'],
                'reparos.*.especificacoes.total' => ['nullable', 'numeric', 'min:0', 'max:99999999'],
            ])->validate();
            $repairs = $this->periciaStorageService->normalizeRepairs($repairsJson);
            $isComplete = $data['tipo'] === 'completa';
            $settings = ConfiguracaoPericiaController::resolve((int) $data['oficina_id'], isset($data['tecnico_id']) ? (int) $data['tecnico_id'] : null);
            $coeficiente = (float) $settings['coeficiente_eur'];
            if ($isComplete && $coeficiente <= 0) {
                throw ValidationException::withMessages(['tipo' => ['Defina o coeficiente em Configurações antes de criar perícia assicurativa.']]);
            }
            $dentCount = array_sum(array_map(fn ($repair) => max(0, (int) ($repair['quantidadeAmassados'] ?? 0)), $repairs));
            $carValue = $isComplete ? round($dentCount * $coeficiente, 2) : (float) ($data['valor_pericia'] ?? $settings['valor_basica'] ?? 0);
            $disassembly = (float) ($data['valor_desmontagem'] ?? 0);
            $visibility = array_intersect_key($data['visibilidade_valores'] ?? [], array_flip(['carro', 'desmontagem', 'total', 'sugerido']));
            $visibility = array_merge(['carro' => false, 'desmontagem' => false, 'total' => false, 'sugerido' => false], $visibility);

            DB::beginTransaction();

            $pericia = Pericia::create([
                'oficina_id' => $data['oficina_id'],
                'tecnico_id' => $data['tecnico_id'] ?? null,
                'placa' => $data['placa'],
                'chassi' => $data['chassi'],
                'marca_modelo' => $data['marca_modelo'],
                'marca' => $data['marca'] ?? null,
                'modelo' => $data['modelo'] ?? null,
                'perito_nome' => $data['perito_nome'] ?? null,
                'valor_desmontagem' => $disassembly,
                'valor_total' => round($carValue + $disassembly, 2),
                'valor_sugerido_tecnico' => $data['valor_sugerido_tecnico'] ?? null,
                'coeficiente_aplicado' => $isComplete ? $coeficiente : null,
                'visibilidade_valores' => $visibility,
                'tipo' => $data['tipo'],
                'status' => PericiaStatusEnum::ABERTA->value,
                'prazo' => $data['prazo'] ?? null,
                'moeda' => 'EUR',
                'preco_sugerido' => null,
                'valor_pericia' => $carValue,
            ]);

            $manualInspector = trim((string) ($data['perito_nome'] ?? ''));
            if (empty($data['tecnico_id']) && $manualInspector !== '') {
                DB::table('peritos')->insertOrIgnore([
                    'nome' => $manualInspector,
                    'nome_normalizado' => mb_strtolower($manualInspector),
                ]);
            }

            $attachments = $this->periciaStorageService->persistCreateAttachments(
                $request,
                $pericia->id,
                $repairs,
            );
            $uploadedPaths = $attachments['uploaded_paths'];

            $pericia->update([
                'fotos' => $attachments['fotos'],
                'fotos_pericia_completa' => $attachments['fotos_pericia_completa'],
                'reparos_necessarios' => $attachments['reparos_necessarios'],
            ]);

            DB::commit();

            $pericia = $pericia->fresh()->load([
                'oficina:id,nome_fantasia',
                'tecnico:id,nome_completo',
                'servico:id',
            ]);

            return response()->json(['data' => new PericiaResource($pericia)], 201);
        } catch (ValidationException $e) {
            DB::rollBack();
            throw $e;
        } catch (Exception $e) {
            DB::rollBack();
            $this->periciaStorageService->rollbackUploaded($uploadedPaths);

            Log::error('Erro ao criar perícia (admin)', [
                'message' => $e->getMessage(),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
            ]);

            return response()->json([
                'message' => 'Erro ao criar perícia.',
            ], 500);
        }
    }


    public function update(Request $request, int $id)
    {
        $pericia = Pericia::with(['servico.primeiroVeiculo'])->find($id);
        if (! $pericia) {
            return response()->json(['message' => 'Perícia não encontrada.'], 404);
        }

        $data = $request->validate([
            'senha' => ['required', 'string'],
            'oficina_id' => ['required', 'exists:oficinas,id'],
            'tecnico_id' => ['nullable', 'exists:tecnicos,id'],
            'placa' => ['required', 'string', 'max:20'],
            'chassi' => ['required', 'string', 'max:30'],
            'marca_modelo' => ['required', 'string', 'max:255'],
            'marca' => ['nullable','string','max:100'],
            'modelo' => ['nullable','string','max:150'],
            'perito_nome' => ['nullable','string','max:160'],
            'valor_desmontagem' => ['nullable','numeric','min:0'],
            'valor_sugerido_tecnico' => ['nullable','numeric','min:0'],
            'visibilidade_valores' => ['nullable','array'],
            'visibilidade_valores.*' => ['boolean'],
            'valor_pericia' => ['nullable', 'numeric', 'min:0'],
        ]);

        if (! Hash::check($data['senha'], $request->user()->senha)) {
            return response()->json([
                'message' => 'Senha do administrador inválida.',
                'errors' => ['senha' => ['Senha do administrador inválida.']],
            ], 403);
        }

        DB::transaction(function () use ($pericia, $data) {
            $pericia->update([
                'oficina_id' => $data['oficina_id'],
                'tecnico_id' => array_key_exists('tecnico_id', $data) ? $data['tecnico_id'] : $pericia->tecnico_id,
                'placa' => strtoupper($data['placa']),
                'chassi' => strtoupper($data['chassi']),
                'marca_modelo' => $data['marca_modelo'],
                'valor_pericia' => $data['valor_pericia'] ?? null,
                'marca' => $data['marca'] ?? $pericia->marca,
                'modelo' => $data['modelo'] ?? $pericia->modelo,
                'perito_nome' => array_key_exists('perito_nome', $data) ? $data['perito_nome'] : $pericia->perito_nome,
                'valor_desmontagem' => $data['valor_desmontagem'] ?? $pericia->valor_desmontagem,
                'valor_total' => (float) ($data['valor_pericia'] ?? $pericia->valor_pericia ?? 0) + (float) ($data['valor_desmontagem'] ?? $pericia->valor_desmontagem ?? 0),
                'valor_sugerido_tecnico' => $data['valor_sugerido_tecnico'] ?? $pericia->valor_sugerido_tecnico,
                'visibilidade_valores' => $data['visibilidade_valores'] ?? $pericia->visibilidade_valores,
            ]);

            // Se a perícia já originou um serviço, mantém os dados principais sincronizados.
            if ($pericia->servico) {
                $pericia->servico->update([
                    'oficina_id' => $data['oficina_id'],
                    'tecnico_id' => array_key_exists('tecnico_id', $data) ? $data['tecnico_id'] : $pericia->tecnico_id,
                ]);

                if ($pericia->servico->primeiroVeiculo) {
                    $pericia->servico->primeiroVeiculo->update([
                        'placa' => strtoupper($data['placa']),
                        'chassi' => strtoupper($data['chassi']),
                        'marca' => array_key_exists('marca', $data) ? $data['marca'] : $pericia->marca,
                        'modelo' => array_key_exists('modelo', $data) ? $data['modelo'] : $pericia->modelo,
                        'marca_modelo' => $data['marca_modelo'],
                    ]);
                }
            }
        });

        return response()->json(['data' => new PericiaResource($pericia->fresh()->load(['oficina:id,nome_fantasia', 'tecnico:id,nome_completo', 'servico:id']))]);
    }

    public function iniciarReparacoes(Request $request, int $id)
    {
        $pericia = Pericia::with('servico')->find($id);
        if (! $pericia) {
            return response()->json(['message' => 'Perícia não encontrada.'], 404);
        }

        DB::transaction(function () use ($pericia, $request) {
            $servico = $pericia->servico;

            if (! $servico) {
                $servico = Servico::create([
                    'oficina_id' => $pericia->oficina_id,
                    'tecnico_id' => $pericia->tecnico_id,
                    'criado_por_usuario_id' => $request->user()->id,
                    'quantidade_tipo' => 'carros',
                    'quantidade' => 1,
                    'moeda' => $pericia->moeda ?: 'EUR',
                    'status' => ServicoStatusEnum::EM_EXECUCAO,
                    'observacoes' => 'Serviço iniciado a partir da perícia '.$pericia->numero_publico,
                    'disponivel_para_todos' => false,
                    'liberado_para_todos_em' => now(),
                ]);
                $pericia->servico_id = $servico->id;

                // O serviço nasce com o veículo da perícia para já aparecer completo na tela de Serviços.
                $servico->veiculos()->create([
                    'placa' => $pericia->placa,
                    'chassi' => $pericia->chassi,
                    'marca' => $pericia->marca,
                    'modelo' => $pericia->modelo,
                    'marca_modelo' => $pericia->marca_modelo,
                    'reparos_execucao' => $pericia->reparos_necessarios,
                    'preco_total' => 0,
                ]);
            } else {
                $servico->update([
                    'status' => ServicoStatusEnum::EM_EXECUCAO,
                    'tecnico_id' => $servico->tecnico_id ?: $pericia->tecnico_id,
                ]);

                $veiculo = $servico->primeiroVeiculo;
                if (! $veiculo) {
                    $veiculo = $servico->veiculos()->create([
                        'placa' => $pericia->placa,
                        'chassi' => $pericia->chassi,
                        'marca' => $pericia->marca,
                        'modelo' => $pericia->modelo,
                        'marca_modelo' => $pericia->marca_modelo,
                        'reparos_execucao' => $pericia->reparos_necessarios,
                        'preco_total' => 0,
                    ]);
                }

                // A solicitação pode já ter criado um veículo vazio. Use a perícia concluída
                // como base nessa primeira entrada em execução, preservando edições reais.
                $inspectionRepairs = collect($pericia->reparos_necessarios ?? [])->keyBy('peca');
                $currentRepairs = collect($veiculo->reparos_execucao ?? [])->keyBy('peca');
                $mergedRepairs = $inspectionRepairs->map(function (array $base, string $part) use ($currentRepairs) {
                    $current = $currentRepairs->get($part);
                    if (! is_array($current)) return $base;
                    $hasEdits = (bool) ($current['avaliada'] ?? false)
                        || ($current['tipoReparo'] ?? 'SEM_DANO') !== 'SEM_DANO'
                        || (int) ($current['quantidadeAmassados'] ?? 0) > 0
                        || (int) ($current['quantidadeImpactosMaior25'] ?? 0) > 0
                        || (int) ($current['quantidadeImpactosMenor25'] ?? 0) > 0
                        || trim((string) ($current['observacoes'] ?? '')) !== ''
                        || ! empty($current['fotos'])
                        || ! empty($current['especificacoes']);
                    return $hasEdits ? array_replace($base, $current) : $base;
                })->values()->all();

                $veiculo->update([
                    'placa' => $pericia->placa,
                    'chassi' => $pericia->chassi,
                    'marca' => $pericia->marca,
                    'modelo' => $pericia->modelo,
                    'marca_modelo' => $pericia->marca_modelo,
                    'reparos_execucao' => $mergedRepairs ?: ($veiculo->reparos_execucao ?? []),
                ]);
            }

            $pericia->status = PericiaStatusEnum::EM_EXECUCAO;
            $pericia->save();
        });

        return response()->json([
            'message' => 'Reparações iniciadas.',
            'data' => new PericiaResource($pericia->fresh()->load(['oficina:id,nome_fantasia', 'tecnico:id,nome_completo', 'servico:id'])),
        ]);
    }

    public function destroy(int $id)
    {
        $pericia = Pericia::find($id);
        if (! $pericia) {
            return response()->json(['message' => 'Perícia não encontrada.'], 404);
        }
        if ($pericia->servico_id || $pericia->servico()->exists()) {
            return response()->json(['message' => 'Esta perícia está vinculada a um serviço. Desvincule ou regularize o serviço antes de excluir.'], 409);
        }
        if (in_array((string) ($pericia->status instanceof \BackedEnum ? $pericia->status->value : $pericia->status), ['em_execucao', 'concluida'], true)) {
            return response()->json(['message' => 'Não é possível excluir uma perícia em execução ou concluída.'], 409);
        }
        $pericia->delete();
        return response()->json(['message' => 'Perícia excluída.']);
    }

    public function show(int $id)
    {
        $pericia = Pericia::with([
            'oficina:id,nome_fantasia',
            'tecnico:id,nome_completo',
            'servico:id',
        ])->find($id);

        if (! $pericia) {
            return response()->json(['message' => 'Perícia não encontrada.'], 404);
        }

        return response()->json(['data' => new PericiaResource($pericia)]);
    }

    public function generatePdf(int $id)
    {
        try {
            $pericia = Pericia::with([
                'oficina',
                'tecnico',
                'servico',
            ])->find($id);

            if (! $pericia) {
                return response()->json(['message' => 'Perícia não encontrada.'], 404);
            }

            $pdf = Pdf::loadView('pdf.pericia', [
                'pericia' => $pericia,
                'generatedAt' => now(),
            ]);

            return $pdf->download("pericia-{$pericia->numero_publico}.pdf");
        } catch (Exception $e) {
            Log::error('Erro ao gerar pdf da perícia (admin)', [
                'message' => $e->getMessage(),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
            ]);

            return response()->json([
                'message' => 'Erro ao gerar pdf da perícia.',
            ], 500);
        }
    }
}
