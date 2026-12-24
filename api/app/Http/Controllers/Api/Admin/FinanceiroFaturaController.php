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

    private function selection(Request $request): array
    {
        $data = $request->validate([
            'tipo' => 'required|in:entrada,saida',
            'ids' => 'required|array|min:1|max:200',
            'ids.*' => 'required|integer|min:1|distinct',
            'numero_fatura' => ['nullable', 'string', 'max:100', 'regex:/^[A-Za-z0-9][A-Za-z0-9._\\/-]*$/'],
        ]);
        $data['ids'] = array_map('intval', $data['ids']);
        sort($data['ids']);
        $data['numero_fatura'] = trim($data['numero_fatura'] ?? '');
        return $data;
    }

    private function model(string $tipo): string
    {
        return $tipo === 'entrada' ? ContaPagar::class : ContaReceber::class;
    }

    private function records(array $data, bool $lock = false)
    {
        $model = $this->model($data['tipo']);
        $query = $model::with(['servico.primeiroVeiculo', 'tecnico.user', 'oficina.user'])
            ->select(array_diff(\Illuminate\Support\Facades\Schema::getColumnListing((new $model)->getTable()), ['fatura_conteudo']))
            ->whereIn('id', $data['ids'])->whereNotNull('servico_id')
            ->where('status', '!=', 'cancelado')->whereHas('servico')->orderBy('id');
        if ($lock) $query->lockForUpdate();
        $records = $query->get();
        abort_if($records->count() !== count($data['ids']), 422, 'Confira a seleção. Existe um lançamento indisponível ou cancelado.');
        return $records;
    }

    private function ensureAvailable($records): void
    {
        abort_if($records->contains(fn ($row) => filled($row->numero_fatura) || filled($row->fatura_nome) || filled($row->fatura)), 422,
            'Um ou mais lançamentos já possuem fatura. Atualize a lista e selecione apenas lançamentos sem fatura.');
    }

    private function suggestedNumber(string $tipo, string $date): string
    {
        // Faturas de entrada são numeradas pelo fornecedor, não pela Binotto.
        if ($tipo === 'entrada') return '';
        $year = substr($date, 0, 4);
        $max = 0;
        foreach (ContaReceber::query()->whereNotNull('numero_fatura')->distinct()->pluck('numero_fatura') as $number) {
            if (preg_match('/^(\d+)\/' . $year . '$/', trim($number), $match)) {
                $max = max($max, (int) $match[1]);
            }
        }
        // Não inventa o início da sequência quando a contabilidade é externa.
        return $max > 0 ? ($max + 1) . '/' . $year : '';
    }

    private function ensureNumberAvailable(array $data, $records): void
    {
        if ($data['numero_fatura'] === '') return;
        $model = $this->model($data['tipo']);
        $query = $model::query()->whereRaw('LOWER(TRIM(numero_fatura)) = ?', [strtolower($data['numero_fatura'])]);
        if ($data['tipo'] === 'entrada') {
            $query->where('tecnico_id', $records->first()->tecnico_id);
        }
        abort_if($query->exists(), 422, 'Esse número de fatura já está cadastrado. Confira a sequência antes de confirmar.');
    }

    private function invoiceData(array $data, $records, string $date): array
    {
        $entrada = $data['tipo'] === 'entrada';
        $first = $records->first();
        $currency = $first->servico->moeda ?: 'EUR';
        $recipientId = $entrada ? $first->tecnico_id : $first->oficina_id;
        abort_if(!$recipientId, 422, 'Selecione serviços com ' . ($entrada ? 'técnico' : 'cliente') . ' cadastrado.');
        // Company and banking data are only configured in the private production environment.
        $issuerConfig = config('binotto_invoice.issuer', []);
        $binotto = [
            'name' => $issuerConfig['name'] ?? 'J. Binotto SRL',
            'address' => array_values(array_filter([$issuerConfig['address'] ?? null])),
            'tax' => $issuerConfig['tax'] ?? '',
            'email' => $issuerConfig['email'] ?? '',
            'bank' => array_values(array_filter([
                $issuerConfig['bank_name'] ?? null,
                $issuerConfig['bank_holder'] ?? null,
                !empty($issuerConfig['bank_bic']) ? 'BIC: SWIFT: ' . $issuerConfig['bank_bic'] : null,
                !empty($issuerConfig['bank_iban']) ? 'IBAN: ' . $issuerConfig['bank_iban'] : null,
            ])),
        ];
        if ($entrada) {
            $tech = $first->tecnico;
            abort_unless($tech, 422, 'Técnico não cadastrado.');
            $party = [
                'name' => $tech->razao_social_empresa ?: ($tech->nome_fantasia_empresa ?: $tech->nome_completo),
                'address' => array_values(array_filter([
                    trim(($tech->endereco_rua ?? '') . ' ' . ($tech->endereco_numero ?? '')),
                    trim(($tech->endereco_cep ?? '') . ' ' . ($tech->endereco_cidade ?? '') . ' ' . ($tech->endereco_estado ?? '')),
                    $tech->pais_atual,
                ])),
                'tax' => $tech->cnpj ?: '', 'email' => $tech->user?->email,
                'bank' => array_values(array_filter([$tech->banco_nome, $tech->nome_completo, $tech->banco_swift ? 'BIC: SWIFT: ' . $tech->banco_swift : null, $tech->banco_iban ? 'IBAN: ' . $tech->banco_iban : null])),
            ];
            $issuer = $party;
            $recipient = $binotto;
        } else {
            $shop = $first->oficina;
            abort_unless($shop, 422, 'Cliente não cadastrado.');
            $issuer = $binotto;
            $recipient = [
                'name' => $shop->razao_social ?: $shop->nome_fantasia,
                'address' => array_values(array_filter([
                    trim(($shop->rua ?? '') . ' ' . ($shop->numero ?? '')),
                    $shop->complemento,
                    trim(($shop->cep ?? '') . ' ' . ($shop->cidade ?? '') . ' ' . ($shop->estado ?? '')),
                    $shop->pais,
                ])),
                'tax' => $shop->cnpj ?: '', 'email' => $shop->user?->email ?: $shop->email_secundario,
            ];
        }
        $items = [];
        $due = [];
        $taxes = [];
        $subtotal = $vatTotal = 0;
        foreach ($records as $row) {
            $service = $row->servico;
            abort_if(($entrada ? $row->tecnico_id : $row->oficina_id) !== $recipientId, 422,
                'Uma fatura deve conter apenas serviços do mesmo ' . ($entrada ? 'técnico' : 'cliente') . '.');
            abort_if(($service->moeda ?: 'EUR') !== $currency, 422, 'Selecione serviços com a mesma moeda.');
            $vehicle = $service->primeiroVeiculo;
            $identifier = trim($vehicle?->placa ?: ($vehicle?->chassi ?: ($service->placa ?? '')));
            $vehicleName = trim(($vehicle?->marca ?? '') . ' ' . ($vehicle?->modelo ?? $service->modelo ?? ''));
            $amount = (int) round(($entrada ? $row->valor_a_pagar : $row->valor_servico) * 100);
            $vat = (int) round(($row->iva ?? 0) * 100);
            $subtotal += $amount;
            $vatTotal += $vat;
            $rate = $amount !== 0 ? rtrim(rtrim(number_format($vat * 100 / $amount, 2, '.', ''), '0'), '.') : '0';
            $taxes[$rate] ??= ['amount' => 0, 'vat' => 0];
            $taxes[$rate]['amount'] += $amount;
            $taxes[$rate]['vat'] += $vat;
            $dueDate = $row->data_vencimento?->format('d/m/Y') ?: '';
            $due[$dueDate] = ($due[$dueDate] ?? 0) + $amount + $vat;
            $items[] = [
                'name' => ($vehicleName ?: 'Servizio #' . $service->id) . ($identifier ? ' - ' . $identifier : ''),
                'description' => 'Riparazione ammaccature mediante tecnica PDR.',
                'amount' => $amount,
            ];
        }
        return [
            'entrada' => $entrada, 'issuer' => $issuer, 'recipient' => $recipient, 'number' => $data['numero_fatura'], 'issueDate' => $date,
            'currency' => $currency, 'items' => $items, 'due' => $due, 'taxes' => $taxes,
            'subtotal' => $subtotal, 'vatTotal' => $vatTotal, 'total' => $subtotal + $vatTotal,
        ];
    }

    private function renderPdf(array $invoice): string
    {
        $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadView('pdf.fatura-consolidada', $invoice)->setPaper('a4', 'portrait');
        $pdf->render();
        $dompdf = $pdf->getDomPDF();
        $dompdf->getCanvas()->page_text(279, 816, '{PAGE_NUM} / {PAGE_COUNT}', $dompdf->getFontMetrics()->getFont('DejaVu Sans'), 6.5, [0.45, 0.45, 0.45]);
        return $pdf->output();
    }

    private function filename(string $number): string
    {
        return 'fatura-' . ($number !== '' ? preg_replace('/[^A-Za-z0-9._-]/', '-', $number) : 'previa') . '.pdf';
    }

    private function fingerprint(array $invoice, $records): string
    {
        return hash('sha256', json_encode([$invoice, $records->map(fn ($r) => [$r->id, $r->updated_at?->toISOString()])->all()], JSON_THROW_ON_ERROR));
    }

    // Legacy endpoint remains available while the web client is being deployed.
    public function consolidada(Request $request)
    {
        $data = $this->selection($request);
        $records = $this->records($data);
        $this->ensureAvailable($records);
        $date = now()->toDateString();
        if ($data['numero_fatura'] === '') $data['numero_fatura'] = $this->suggestedNumber($data['tipo'], $date);
        $invoice = $this->invoiceData($data, $records, $date);
        $this->ensureNumberAvailable($data, $records);
        return response($this->renderPdf($invoice), 200, ['Content-Type' => 'application/pdf', 'Cache-Control' => 'private, no-store']);
    }

    public function preparar(Request $request)
    {
        $data = $this->selection($request);
        $records = $this->records($data);
        $this->ensureAvailable($records);
        $date = now()->toDateString();
        if ($data['numero_fatura'] === '') $data['numero_fatura'] = $this->suggestedNumber($data['tipo'], $date);
        $invoice = $this->invoiceData($data, $records, $date);
        $this->ensureNumberAvailable($data, $records);
        $token = \Illuminate\Support\Facades\Crypt::encryptString(json_encode([
            'data' => $data, 'date' => $date, 'expires' => now()->addMinutes(30)->timestamp,
            'fingerprint' => $this->fingerprint($invoice, $records),
        ], JSON_THROW_ON_ERROR));
        return response()->json(['numero_fatura' => $data['numero_fatura'], 'token' => $token,
            'pdf' => base64_encode($this->renderPdf($invoice)), 'filename' => $this->filename($data['numero_fatura'])]);
    }

    public function confirmar(Request $request)
    {
        $request->validate(['token' => 'required|string|max:30000']);
        try {
            $draft = json_decode(\Illuminate\Support\Facades\Crypt::decryptString($request->input('token')), true, 512, JSON_THROW_ON_ERROR);
        } catch (\Throwable) {
            abort(422, 'Prévia inválida. Gere a fatura novamente.');
        }
        abort_if(($draft['expires'] ?? 0) < now()->timestamp, 422, 'A prévia expirou. Gere a fatura novamente.');
        $data = $draft['data'];
        abort_if($data['numero_fatura'] === '', 422, 'Informe o número da fatura e atualize a prévia antes de confirmar.');
        return \Illuminate\Support\Facades\DB::transaction(function () use ($draft, $data) {
            // Serializa confirmações do mesmo tipo para evitar números duplicados, inclusive com seleções disjuntas.
            if (\Illuminate\Support\Facades\DB::getDriverName() === 'pgsql') {
                \Illuminate\Support\Facades\DB::select('SELECT pg_advisory_xact_lock(?)', [$data['tipo'] === 'entrada' ? 72612241 : 72612242]);
            }
            $records = $this->records($data, true);
            $this->ensureAvailable($records);
            $invoice = $this->invoiceData($data, $records, $draft['date']);
            $this->ensureNumberAvailable($data, $records);
            abort_unless(hash_equals($draft['fingerprint'], $this->fingerprint($invoice, $records)), 409,
                'Os dados dos lançamentos mudaram desde a prévia. Gere novamente antes de confirmar.');

            $pdf = base64_encode($this->renderPdf($invoice));
            $filename = $this->filename($data['numero_fatura']);
            foreach ($records as $row) {
                $row->numero_fatura = $data['numero_fatura'];
                $row->data_emissao = $draft['date'];
                if ($data['tipo'] === 'saida') $row->status_fatura = 'emitida';
                $row->fatura_conteudo = $pdf;
                $row->fatura_mime = 'application/pdf';
                $row->fatura_nome = $filename;
                // Não altera status dos lançamentos, pagamentos, vencimentos ou valores.
                $row->save();
            }
            return response()->json(['numero_fatura' => $data['numero_fatura'], 'ids' => $data['ids'],
                'pdf' => $pdf, 'filename' => $filename]);
        });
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
