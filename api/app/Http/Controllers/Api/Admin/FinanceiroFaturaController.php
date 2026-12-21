<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\ContaPagar;
use App\Models\ContaReceber;
use Illuminate\Http\Request;

class FinanceiroFaturaController extends Controller
{
    private function conta(string $tipo, int $id)
    {
        abort_unless(in_array($tipo, ['contas-receber', 'contas-pagar'], true), 404);

        return ($tipo === 'contas-receber' ? ContaReceber::class : ContaPagar::class)::findOrFail($id);
    }

    public function consolidada(Request $request)
    {
        $data = $request->validate([
            'tipo' => 'required|in:entrada,saida',
            'ids' => 'required|array|min:1',
            'ids.*' => 'required|integer|min:1|distinct',
        ]);
        $entrada = $data['tipo'] === 'entrada';
        $model = $entrada ? ContaPagar::class : ContaReceber::class;
        $records = $model::with(['servico.primeiroVeiculo', 'tecnico', 'oficina'])
            ->select(array_diff(\Illuminate\Support\Facades\Schema::getColumnListing((new $model)->getTable()), ['fatura_conteudo']))
            ->whereIn('id', $data['ids'])->whereNotNull('servico_id')
            ->where('status', '!=', 'cancelado')->whereHas('servico')->get()->keyBy('id');
        abort_if($records->count() !== count($data['ids']), 422, 'Confira os serviços selecionados. Há um lançamento indisponível ou cancelado.');

        $groups = [];
        foreach ($data['ids'] as $id) {
            $row = $records->get($id);
            $service = $row->servico;
            $currency = $service->moeda ?: 'EUR';
            $amount = (int) round(($entrada ? $row->valor_a_pagar : $row->valor_servico) * 100);
            $vat = (int) round(($row->iva ?? 0) * 100);
            $groups[$currency] ??= ['items' => [], 'amount' => 0, 'vat' => 0];
            $groups[$currency]['amount'] += $amount;
            $groups[$currency]['vat'] += $vat;
            $groups[$currency]['items'][] = [
                'date' => ($service->data_servico ?? $service->data_inicio ?? $service->created_at)?->format('d/m/Y'),
                'id' => $service->id, 'plate' => $service->primeiroVeiculo?->placa ?? $service->placa,
                'number' => $row->numero_fatura,
                'company' => $row->oficina?->nome_fantasia ?? $row->cliente,
                'tech' => $row->tecnico?->nome_completo ?? $service->tecnico_nome_manual ?? $row->fornecedor,
                'amount' => $amount, 'vat' => $vat,
            ];
        }

        return \Barryvdh\DomPDF\Facade\Pdf::loadView('pdf.fatura-consolidada', compact('groups', 'entrada'))
            ->setPaper('a4', 'landscape')->download('fatura-consolidada.pdf');
    }

    public function store(Request $request, string $tipo, int $id)
    {
        $request->validate(['arquivo' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:5120']]);
        $c = $this->conta($tipo, $id);
        $f = $request->file('arquivo');
        $c->fatura_conteudo = base64_encode(file_get_contents($f->getRealPath()));
        $c->fatura_mime = $f->getMimeType();
        $c->fatura_nome = $f->getClientOriginalName();
        $c->save();

        return response()->json(['message' => 'Fatura anexada.']);
    }

    public function show(string $tipo, int $id)
    {
        $c = $this->conta($tipo, $id);
        abort_unless($c->fatura_conteudo, 404);

        return response(base64_decode($c->fatura_conteudo), 200, ['Content-Type' => $c->fatura_mime, 'Content-Disposition' => 'inline; filename="fatura-'.$id.'.'.($c->fatura_mime === 'application/pdf' ? 'pdf' : ($c->fatura_mime === 'image/png' ? 'png' : 'jpg')).'"', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store']);
    }
}
