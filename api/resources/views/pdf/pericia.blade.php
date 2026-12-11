<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <style>
        @page { size: A4; margin: 0; }
        body { margin: 0; font-family: DejaVu Sans, sans-serif; color: #121214; font-size: 8pt; }
        .banner { background: #000; color: #fff; text-align: center; padding: 5pt 0 10pt; font-size: 17pt; font-weight: bold; letter-spacing: 1.5pt; }
        .sheet { margin: 4pt 42pt 18pt; }
        table { width: 100%; border-collapse: collapse; }
        .heading td { vertical-align: top; }
        .company { width: 42%; font-size: 10pt; line-height: 1.42; }
        .company img { width: 154pt; display: block; margin-bottom: 13pt; }
        .vehicle-title { text-transform: uppercase; color: #1e303d; font-size: 10pt; letter-spacing: .8pt; margin: 7pt 0; }
        .vehicle td { border-bottom: .5pt solid #e8d081; padding: 5pt 8pt; height: 28pt; vertical-align: middle; font-size: 10pt; word-wrap: break-word; }
        .vehicle { table-layout: fixed; }
        .vehicle .label { background: #fff2c8; width: 38%; font-weight: bold; }
        .damage { margin-top: 33pt; table-layout: fixed; }
        .damage th { background: #000; color: #fff; height: 22pt; font-size: 6.5pt; }
        .damage td { height: 24pt; border-bottom: .5pt solid #e8d081; }
        .damage th, .damage td { text-align: center; }
        .damage .part { width: 21%; text-align: left; padding-left: 8pt; }
        .damage .totals td { background: #fff2c8; font-size: 7pt; font-weight: bold; color: #1e303d; }
        .approval { width: 53%; margin: 24pt 0 0 auto; text-align: center; page-break-inside: avoid; }
        .approval h2 { color: #1e303d; font-size: 9pt; margin: 0 0 5pt; }
        .signature { height: 78pt; border: 1pt solid #121214; }
        .signature-line { margin: 52pt 12pt 0; padding: 2pt; border-top: .5pt solid #121214; }
        .appendix { page-break-before: always; padding-top: 28pt; }
        .photos td { width: 33%; padding: 4pt; text-align: center; }
        .photos img { max-width: 155pt; max-height: 120pt; }
        .repair-notes { page-break-inside: avoid; margin-bottom: 12pt; }
    </style>
</head>
<body>
    @php
        $public = $pericia->toArray();
        $total = $public['valor_total'] ?? $public['valor_pericia'] ?? null;
        $disassembly = $public['valor_desmontagem'] ?? null;
        $canShowPartsValue = $total !== null && ($public['valor_pericia'] ?? null) !== null;
        $parts = [
            'capo' => 'Capô',
            'paralama_dianteiro_esq' => 'Para-lama Diant. Esq',
            'porta_dianteira_esq' => 'Porta Diant. Esq',
            'porta_traseira_esq' => 'Porta Tras. Esq',
            'paralama_traseiro_esq' => 'Para-lama Tras. Esq',
            'coluna_esq' => 'Coluna Esq',
            'tampa_superior' => 'Tampa superior',
            'tampa_inferior' => 'Tampa inferior',
            'paralama_traseiro_dir' => 'Para-lama Tras. Dir',
            'porta_traseira_dir' => 'Porta Tras. Dir',
            'porta_dianteira_dir' => 'Porta Diant. Dir',
            'paralama_dianteiro_dir' => 'Para-lama Diant. Dir',
            'coluna_dir' => 'Coluna Dir',
            'teto' => 'Teto',
        ];
        $repairs = collect($pericia->reparos_necessarios ?? [])->filter(fn ($repair) => is_array($repair) && isset($repair['peca']))->keyBy('peca');
        $photos = array_filter(array_merge(array_values($pericia->fotos_pericia_completa ?? []), array_values($pericia->fotos ?? [])), 'is_string');
        $notes = $repairs->filter(fn ($repair, $part) => !empty($repair['observacoes']) || !empty($repair['fotos'])
            || (!isset($parts[$part]) && ($repair['tipoReparo'] ?? 'SEM_DANO') !== 'SEM_DANO')
            || (!isset($repair['especificacoes']['amassados25a50'], $repair['especificacoes']['amassadosMaior50']) && !empty($repair['quantidadeImpactosMaior25'])));
        $counts = [0, 0, 0];
        $totalUt = 0;
        $dash = '—';
        $money = fn ($value) => $value === null ? $dash : number_format((float) $value, 2, ',', '.');
        $vehicle = $pericia->marca_modelo ?: trim(($pericia->marca ?? '') . ' ' . ($pericia->modelo ?? ''));
    @endphp

    <div class="banner">PERÍCIA</div>
    <div class="sheet">
        <table class="heading">
            <tr>
                <td class="company">
                    <img src="{{ public_path('binotto-logo.png') }}" alt="Binotto">
                    <strong>J.BINOTTO SRL</strong><br>
                    P. IVA - 02700660067<br>
                    Via Provinciale, 47 - 15010<br>
                    Prasco (AL) - Italia<br>
                    +39 348 4217201<br>
                    admin@jbinotto.com
                </td>
                <td>
                    <h1 class="vehicle-title">Dados do veículo</h1>
                    <table class="vehicle">
                        <tr><td class="label">Data</td><td>{{ $pericia->created_at?->format('d/m/Y') ?? $dash }}</td></tr>
                        <tr><td class="label">Cliente</td><td>{{ $pericia->oficina?->nome_fantasia ?: ($pericia->oficina?->razao_social ?: $dash) }}</td></tr>
                        <tr><td class="label">Marca/Modelo</td><td>{{ $vehicle ?: $dash }}</td></tr>
                        <tr><td class="label">Placa</td><td>{{ $pericia->placa ?: $dash }}</td></tr>
                    </table>
                </td>
            </tr>
        </table>

        <table class="damage">
            <thead>
                <tr>
                    <th class="part">Peça</th><th>&lt;25<br>mm</th><th>25–50<br>mm</th><th>&gt;50<br>mm</th>
                    <th>Cola</th><th>Alumínio</th><th>Pintura</th><th>Percentual</th><th>UT</th><th>Total</th>
                </tr>
            </thead>
            <tbody>
                @foreach($parts as $part => $label)
                    @php
                        $repair = $repairs->get($part, []);
                        $spec = $repair['especificacoes'] ?? [];
                        $type = $repair['tipoReparo'] ?? 'SEM_DANO';
                        $impacts = [$spec['amassadosMenor25'] ?? $repair['quantidadeImpactosMenor25'] ?? null, $spec['amassados25a50'] ?? null, $spec['amassadosMaior50'] ?? null];
                        foreach ($impacts as $index => $quantity) {
                            $counts[$index] += (int) $quantity;
                        }
                        $ut = $spec['ut'] ?? null;
                        $totalUt += (float) $ut;
                    @endphp
                    <tr>
                        <td class="part">{{ $label }}</td>
                        @foreach($impacts as $quantity)
                            <td>{{ $quantity ?: $dash }}</td>
                        @endforeach
                        <td>{{ !empty($spec['cola']) ? '●' : '○' }}</td>
                        <td>{{ ($spec['aluminio'] ?? str_starts_with($type, 'ALUMINIO_')) ? '●' : '○' }}</td>
                        <td>{{ in_array($type, ['PINTURA', 'ALUMINIO_PINTURA'], true) ? '●' : '○' }}</td>
                        <td>{{ isset($spec['percentual']) ? $spec['percentual'].'%' : $dash }}</td>
                        <td>{{ $ut ?? $dash }}</td>
                        <td>{{ $canShowPartsValue ? $money($spec['total'] ?? null) : $dash }}</td>
                    </tr>
                @endforeach
                <tr class="totals">
                    <td class="part">TOTAL</td>
                    @foreach($counts as $count)
                        <td>{{ $count }}</td>
                    @endforeach
                    <td colspan="4">DESMONTAGEM<br>{{ $money($disassembly) }}</td>
                    <td>{{ $totalUt }}</td>
                    <td>{{ $money($total) }}</td>
                </tr>
            </tbody>
        </table>

        <div class="approval">
            <h2>DE ACORDO</h2>
            <div class="signature"><div class="signature-line">Assinatura</div></div>
        </div>

        @if($photos || $notes->isNotEmpty())
            <div class="appendix">
                <h2>Fotos e observações da perícia</h2>
                @if($photos)
                    <table class="photos">
                        @foreach(array_chunk($photos, 3) as $row)
                            <tr>@foreach($row as $photo)<td><img src="{{ storage_path('app/public/' . $photo) }}" alt="Foto da perícia"></td>@endforeach</tr>
                        @endforeach
                    </table>
                @endif
                @foreach($notes as $part => $repair)
                    <div class="repair-notes">
                        <h3>{{ $parts[$part] ?? \App\Helpers\PdfHelper::partName($part) }} — {{ \App\Helpers\PdfHelper::repairType($repair['tipoReparo'] ?? 'SEM_DANO') }}</h3>
                        @if(!isset($repair['especificacoes']['amassados25a50'], $repair['especificacoes']['amassadosMaior50']) && !empty($repair['quantidadeImpactosMaior25']))
                            <p>Impactos acima de 25 mm sem divisão por faixa: {{ $repair['quantidadeImpactosMaior25'] }}</p>
                        @endif
                        @if(!empty($repair['observacoes']))<p>{{ $repair['observacoes'] }}</p>@endif
                        @if(!empty($repair['fotos']) && is_array($repair['fotos']))
                            <table class="photos">
                                @foreach(array_chunk(array_filter($repair['fotos'], 'is_string'), 3) as $row)
                                    <tr>@foreach($row as $photo)<td><img src="{{ storage_path('app/public/' . $photo) }}" alt="Foto da peça"></td>@endforeach</tr>
                                @endforeach
                            </table>
                        @endif
                    </div>
                @endforeach
            </div>
        @endif
    </div>
</body>
</html>
