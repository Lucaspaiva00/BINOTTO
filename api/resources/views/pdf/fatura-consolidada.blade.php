<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <style>
        @page { margin: 26pt 30pt 38pt; }
        body { font-family: DejaVu Sans, sans-serif; font-size: 8pt; color: #171717; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        .heading td { vertical-align: middle; padding: 0 0 13pt; }
        .brand { width: 45%; }
        .brand img { width: 132pt; }
        .identification { text-align: right; }
        .identification strong { font-size: 10pt; }
        .identification span { color: #535353; }
        .banner { background: #111; color: #ffce19; font-size: 18pt; font-weight: bold; padding: 12pt 16pt; border-bottom: 4pt solid #ffce19; }
        .banner span { font-size: 10pt; color: #fff; }
        .group-title { margin: 17pt 0 6pt; font-size: 11pt; font-weight: bold; }
        .group-title span { font-size: 8pt; color: #505050; font-weight: normal; }
        .items thead { display: table-header-group; }
        .items th { background: #171717; color: #fff; font-size: 7.6pt; }
        .items th, .items td { text-align: left; padding: 8pt 5pt; word-wrap: break-word; vertical-align: middle; }
        .items td { border-bottom: .5pt solid #d5d5d5; }
        .items tbody tr:nth-child(even) { background: #f5f5f5; }
        .items tr { page-break-inside: avoid; }
        .items .money { text-align: right; white-space: nowrap; }
        .summary { width: 58%; margin: 10pt 0 17pt auto; page-break-inside: avoid; }
        .summary td { padding: 8pt 9pt; text-align: right; border-bottom: .5pt solid #d5d5d5; }
        .summary .label { text-align: left; width: 56%; }
        .summary .grand td { background: #ffda39; font-size: 11pt; font-weight: bold; border: 0; }
        footer { position: fixed; bottom: -22pt; left: 0; right: 0; font-size: 7pt; color: #5b5b5b; border-top: .5pt solid #d0d0d0; padding-top: 5pt; }
    </style>
</head>
<body>
@php($money = fn($cents) => number_format($cents / 100, 2, ',', '.'))
<footer>BINOTTO PDR &nbsp; | &nbsp; Demonstrativo comercial. A geração deste PDF não altera os pagamentos.</footer>
<table class="heading">
    <tr>
        <td class="brand"><img src="{{ public_path('binotto-logo.png') }}" alt="Binotto PDR"></td>
        <td class="identification"><strong>J.BINOTTO SRL</strong><br><span>Data de emissão: {{ now()->format('d/m/Y') }}</span></td>
    </tr>
</table>
<div class="banner">FATURA CONSOLIDADA &nbsp; <span>{{ $entrada ? 'Entrada' : 'Saída' }}</span></div>
@foreach($groups as $currency => $group)
    <div class="group-title">{{ $currency }} &nbsp; <span>{{ count($group['items']) }} {{ count($group['items']) === 1 ? 'lançamento' : 'lançamentos' }}</span></div>
    <table class="items">
        <thead>
            <tr>
                <th style="width:10%">Data</th>
                <th style="width:7%">Serviço</th>
                <th style="width:9%">Placa</th>
                <th style="width:10%">Nº da fatura</th>
                <th style="width:16%">Empresa</th>
                <th style="width:15%">Técnico</th>
                <th class="money" style="width:11%">Valor</th>
                <th class="money" style="width:10%">IVA</th>
                <th class="money" style="width:12%">Total</th>
            </tr>
        </thead>
        <tbody>
        @foreach($group['items'] as $item)
            <tr>
                <td>{{ $item['date'] }}</td>
                <td>#{{ $item['id'] }}</td>
                <td>{{ $item['plate'] ?: '—' }}</td>
                <td>{{ $item['number'] ?: '—' }}</td>
                <td>{{ $item['company'] ?: '—' }}</td>
                <td>{{ $item['tech'] ?: '—' }}</td>
                <td class="money">{{ $money($item['amount']) }}</td>
                <td class="money">{{ $money($item['vat']) }}</td>
                <td class="money">{{ $money($item['amount'] + $item['vat']) }}</td>
            </tr>
        @endforeach
        </tbody>
    </table>
    <table class="summary">
        <tr><td class="label">Subtotal</td><td>{{ $currency }} {{ $money($group['amount']) }}</td></tr>
        <tr><td class="label">IVA</td><td>{{ $currency }} {{ $money($group['vat']) }}</td></tr>
        <tr class="grand"><td class="label">TOTAL</td><td>{{ $currency }} {{ $money($group['amount'] + $group['vat']) }}</td></tr>
    </table>
@endforeach
</body>
</html>
