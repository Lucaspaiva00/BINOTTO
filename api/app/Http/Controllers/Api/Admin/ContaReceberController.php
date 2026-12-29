<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Admin\StoreUpdateContaReceberRequest;
use App\Http\Resources\Api\Admin\ContaReceberResource;
use App\Models\ContaReceber;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;
use App\Models\Servico;
use App\Models\ContaPagar;

class ContaReceberController extends Controller
{
    public function index(Request $request)
    {
        $date = ($request->boolean('somente_faturas') || $request->boolean('painel_faturas'))
            ? 'DATE(COALESCE(data_emissao, (SELECT COALESCE(data_servico, data_inicio, servicos.created_at) FROM servicos WHERE servicos.id = contas_receber.servico_id), data_lancamento, data_vencimento))'
            : 'DATE(COALESCE((SELECT COALESCE(data_servico, data_inicio, servicos.created_at) FROM servicos WHERE servicos.id = contas_receber.servico_id), data_emissao, data_lancamento, data_vencimento))';
        $payments = ContaPagar::query()->whereColumn('contas_pagar.servico_id', 'contas_receber.servico_id')
            ->whereNotNull('contas_pagar.tecnico_id')->where('status', '!=', 'cancelado')->where('valor_a_pagar', '>', 0);
        $query = ContaReceber::query()->select(array_diff(\Illuminate\Support\Facades\Schema::getColumnListing('contas_receber'), ['fatura_conteudo']))->with(['oficina', 'tecnico', 'servico.primeiroVeiculo'])
            ->addSelect([
                'technician_payments' => (clone $payments)->selectRaw('COUNT(*)'),
                'technician_payments_complete' => (clone $payments)->where(function ($query) {
                    $query->where('status', 'pago')->orWhereColumn('valor_pago', '>=', 'valor_a_pagar');
                })->selectRaw('COUNT(*)'),
                'technician_payments_started' => (clone $payments)->where(function ($query) {
                    $query->where('status', 'pago')->orWhere('valor_pago', '>', 0);
                })->selectRaw('COUNT(*)'),
            ])
            ->when($request->filled('servico_de'), fn ($query) => $query->whereRaw("$date >= ?", [$request->input('servico_de')]))
            ->when($request->filled('servico_ate'), fn ($query) => $query->whereRaw("$date <= ?", [$request->input('servico_ate')]))
            ->when(is_numeric($request->input('iva')), fn ($query) => $query->where('iva', (float) $request->input('iva')))
            ->when($request->filled('contabilidade'), fn ($query) =>
                $query->whereRaw('LOWER(contabilidade) LIKE ?', ['%'.mb_strtolower($request->contabilidade).'%']))
            ->when($request->boolean('painel_faturas'), fn ($query) => $query->where(function ($rows) {
                $rows->whereNotNull('servico_id')->orWhere('numero_fatura', '<>', '')
                    ->orWhere('fatura', '<>', '')->orWhere('fatura_nome', '<>', '');
            }))
            ->when($request->filled('empresa'), function ($query) use ($request) {
                $term = '%'.mb_strtolower(trim((string) $request->input('empresa'))).'%';
                $query->where(function ($rows) use ($term) {
                    $rows->whereHas('oficina', fn ($shop) => $shop->whereRaw('LOWER(nome_fantasia) LIKE ?', [$term])
                        ->orWhereRaw('LOWER(razao_social) LIKE ?', [$term]));
                    $rows->orWhereRaw('LOWER(cliente) LIKE ?', [$term]);
                });
            })
            ->when($request->boolean('somente_faturas'), fn ($query) => $query->where(function ($invoice) {
                $invoice->where('numero_fatura', '<>', '')->orWhere('fatura', '<>', '')->orWhere('fatura_nome', '<>', '');
            }))
            ->when($request->filled('numero_fatura'), fn ($query) =>
                $query->whereRaw('LOWER(numero_fatura) LIKE ?', ['%'.mb_strtolower($request->numero_fatura).'%']))
            ->when($request->filled('fatura'), fn ($query) => $query->where(function ($invoice) use ($request) {
                $term = '%'.mb_strtolower($request->fatura).'%';
                $invoice->whereRaw('LOWER(numero_fatura) LIKE ?', [$term])->orWhereRaw('LOWER(fatura) LIKE ?', [$term]);
            }))
            ->when($request->filled('cidade'), fn ($query) => $query->whereHas('oficina', fn ($oficina) =>
                $oficina->whereRaw('LOWER(cidade) LIKE ?', ['%'.mb_strtolower($request->cidade).'%'])))
            ->when($request->filled('pais'), fn ($query) => $query->whereHas('oficina', fn ($oficina) =>
                $oficina->whereRaw('LOWER(pais) LIKE ?', ['%'.mb_strtolower($request->pais).'%'])))
            ->when($request->filled('veiculo'), function ($query) use ($request) {
                $text = '%'.strtolower((string) $request->input('veiculo')).'%';
                $query->where(function ($inner) use ($text) {
                    $inner->whereRaw('LOWER(descricao) LIKE ?', [$text])
                        ->orWhereHas('servico.primeiroVeiculo', fn ($vehicle) => $vehicle->whereRaw('LOWER(marca_modelo) LIKE ?', [$text]));
                });
            })
            ->when($request->filled('referencia'), function ($query) use ($request) {
                $ref = '%'.strtoupper(preg_replace('/\s+/u', '', (string) $request->input('referencia')) ?? '').'%';
                $query->whereHas('servico.primeiroVeiculo', fn ($vehicle) => $vehicle->where(function ($inner) use ($ref) {
                    $inner->whereRaw("REPLACE(UPPER(placa), ' ', '') LIKE ?", [$ref])
                        ->orWhereRaw("REPLACE(UPPER(chassi), ' ', '') LIKE ?", [$ref]);
                }));
            })
            ->when($request->filled('placa'), fn ($query) => $query->whereHas('servico.primeiroVeiculo', fn ($vehicle) =>
                $vehicle->whereRaw('UPPER(placa) LIKE ?', ['%'.strtoupper((string) $request->input('placa')).'%'])))
            ->when($request->filled('chassi'), fn ($query) => $query->whereHas('servico.primeiroVeiculo', fn ($vehicle) =>
                $vehicle->whereRaw('UPPER(chassi) LIKE ?', ['%'.strtoupper((string) $request->input('chassi')).'%'])))
            ->when($request->filled('tecnico'), function ($query) use ($request) {
                $name = '%'.strtolower((string) $request->input('tecnico')).'%';
                $query->where(function ($inner) use ($name) {
                    $inner->whereHas('tecnico', fn ($tech) => $tech->whereRaw('LOWER(nome_completo) LIKE ?', [$name]))
                        ->orWhereHas('servico', fn ($service) => $service->whereRaw('LOWER(tecnico_nome_manual) LIKE ?', [$name]));
                });
            })
            ->when($request->filled('valor_de') && is_numeric($request->input('valor_de')), fn ($query) => $query->where('valor_servico', '>=', (float) $request->input('valor_de')))
            ->when($request->filled('valor_ate') && is_numeric($request->input('valor_ate')), fn ($query) => $query->where('valor_servico', '<=', (float) $request->input('valor_ate')))
            ->when($request->filled('total_de') && is_numeric($request->input('total_de')), fn ($query) => $query->whereRaw('(valor_servico + COALESCE(iva, 0)) >= ?', [(float) $request->input('total_de')]))
            ->when($request->filled('total_ate') && is_numeric($request->input('total_ate')), fn ($query) => $query->whereRaw('(valor_servico + COALESCE(iva, 0)) <= ?', [(float) $request->input('total_ate')]))
            ->when($request->input('status'), function ($query, $status) {
                $query->where('status', $status);
            })
            ->when($request->input('origem'), function ($query, $origem) {
                $query->where('origem', $origem);
            })
            ->when($request->input('oficina_id'), function ($query, $oficinaId) {
                $query->where('oficina_id', $oficinaId);
            })
            ->when($request->input('data_de'), function ($query, $dataDe) {
                $query->whereDate('data_vencimento', '>=', $dataDe);
            })
            ->when($request->input('data_ate'), function ($query, $dataAte) {
                $query->whereDate('data_vencimento', '<=', $dataAte);
            })
            ->when($request->input('busca'), function ($query, $busca) {
                $query->where('descricao', 'like', "%{$busca}%");
            })
            ->when($request->filled('ordem_data'), fn ($query) =>
                $query->orderByRaw($date.($request->input('ordem_data') === 'asc' ? ' ASC' : ' DESC')))
            ->when($request->boolean('painel_faturas') && !$request->filled('ordem_data'), fn ($query) => $query->orderByRaw("$date DESC")->orderByDesc('updated_at'))
            ->orderByDesc('id');

        $invoiceTotals = [];
        if ($request->boolean('painel_faturas')) {
            $totals = (clone $query)->reorder()->withoutEagerLoads()
                ->select(['servico_id', 'valor_servico', 'iva'])->with('servico:id,moeda')
                ->where('status', '!=', 'cancelado')->get();
            foreach ($totals as $row) {
                $code = $row->servico?->moeda ?: 'EUR';
                $invoiceTotals[$code] ??= ['value' => 0, 'vat' => 0];
                $invoiceTotals[$code]['value'] += (int) round($row->valor_servico * 100);
                $invoiceTotals[$code]['vat'] += (int) round(($row->iva ?? 0) * 100);
            }
        }
        $summaryQuery = (clone $query)->reorder()->select([
            'id', 'oficina_id', 'status', 'valor_servico', 'parcelas', 'data_vencimento', 'numero_fatura', 'fatura_nome', 'fatura',
        ]);
        $summaryRows = $summaryQuery->get();
        $today = Carbon::today()->toDateString();
        $summary = ['balance' => 0.0, 'overdue' => 0.0, 'open_invoices' => 0];
        $openInvoices = [];
        foreach ($summaryRows as $row) {
            $status = $row->status instanceof \BackedEnum ? $row->status->value : $row->status;
            if ($status === 'cancelado') continue;
            $installments = is_array($row->parcelas) ? $row->parcelas : [];
            $paid = $installments
                ? array_sum(array_map(fn ($part) => (float) ($part['valor_pago'] ?? 0), $installments))
                : (in_array($status, ['confirmado', 'recebido', 'pago'], true) ? (float) $row->valor_servico : 0);
            $pending = max(0, (float) $row->valor_servico - $paid);
            $summary['balance'] += $pending;
            if ($installments) {
                foreach ($installments as $part) {
                    if (($part['vencimento'] ?? '') < $today) {
                        $summary['overdue'] += max(0, (float) ($part['valor'] ?? 0) - (float) ($part['valor_pago'] ?? 0));
                    }
                }
            } elseif ($row->data_vencimento && $row->data_vencimento->toDateString() < $today) {
                $summary['overdue'] += $pending;
            }
            if ($pending > 0 && ($row->numero_fatura || $row->fatura_nome || $row->fatura)) {
                // Uma fatura consolidada pode incluir vários serviços. O número
                // emitido identifica a mesma fatura em todos os lançamentos.
                $number = mb_strtolower(trim((string) $row->numero_fatura));
                $legacy = mb_strtolower(trim((string) $row->fatura));
                $key = $number !== '' ? 'number:'.$number : ($legacy !== '' ? 'legacy:'.($row->oficina_id ?? 'avulsa').':'.$legacy : 'attachment:'.$row->id);
                $openInvoices[$key] = true;
            }
        }

        $summary['open_invoices'] = count($openInvoices);

        $contasReceber = (clone $query)->paginate($request->integer('per_page', 20));

        return ContaReceberResource::collection($contasReceber)->additional(['summary' => $summary, 'invoiceTotals' => (object) $invoiceTotals]);
    }

    public function store(StoreUpdateContaReceberRequest $request)
    {
        $contaReceber = ContaReceber::create($request->validated());

        return response()->json([
            'message' => __('main.conta_receber_created_success'),
            'data' => new ContaReceberResource($contaReceber),
        ], 201);
    }

    public function show(int $id)
    {
        $contaReceber = ContaReceber::with(['oficina', 'tecnico', 'servico.primeiroVeiculo'])->find($id);

        if (!$contaReceber) {
            return response()->json(['message' => __('main.conta_receber_not_found')], 404);
        }

        return response()->json(['data' => new ContaReceberResource($contaReceber)]);
    }

    public function update(StoreUpdateContaReceberRequest $request, int $id)
    {
        $contaReceber = ContaReceber::with(['oficina', 'tecnico', 'servico.primeiroVeiculo'])->find($id);

        if (!$contaReceber) {
            return response()->json(['message' => __('main.conta_receber_not_found')], 404);
        }

        $contaReceber->update($request->validated());

        return response()->json([
            'message' => __('main.conta_receber_updated_success'),
            'data' => new ContaReceberResource($contaReceber->fresh()->load(['oficina', 'tecnico', 'servico.primeiroVeiculo'])),
        ]);
    }

    public function destroy(Request $request, int $id)
    {
        $validated = $request->validate(['excluir_servico' => ['sometimes', 'boolean']]);
        $excluirServico = (bool) ($validated['excluir_servico'] ?? false);

        return DB::transaction(function () use ($id, $excluirServico) {
            $conta = ContaReceber::query()->lockForUpdate()->find($id);
            if (!$conta) {
                return response()->json(['message' => __('main.conta_receber_not_found')], 404);
            }

            $servico = $conta->servico_id
                ? Servico::query()->lockForUpdate()->find($conta->servico_id)
                : null;

            if ($excluirServico && $servico) {
                $outrasContas = ContaReceber::where('servico_id', $servico->id)
                    ->where('id', '!=', $id)->exists()
                    || ContaPagar::where('servico_id', $servico->id)
                    ->exists();
                if ($outrasContas || $servico->pericias()->exists()) {
                    return response()->json([
                        'message' => 'Este serviço possui outras movimentações financeiras ou perícias. Exclua apenas o lançamento ou trate os vínculos antes de excluir o serviço.',
                    ], 409);
                }
            }

            $conta->delete();
            if ($excluirServico && $servico) {
                $servico->delete();
            }

            return response()->json([
                'message' => $excluirServico && $servico
                    ? 'Lançamento e serviço excluídos com sucesso.'
                    : __('main.conta_receber_deleted_success'),
            ]);
        });
    }
}
