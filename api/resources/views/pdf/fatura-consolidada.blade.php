<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<style>
    @page { margin: 39pt 28pt 37pt; }
    body { margin: 0; font-family: DejaVu Sans, sans-serif; font-size: 8pt; color: #666; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    td, th { vertical-align: top; }
    .header { border-bottom: .65pt solid #c6c6c6; }
    .header td { padding: 6pt 0 20pt; vertical-align: middle; }
    .brand { width: 47%; }
    .brand img { width: 135pt; }
    .issuer { text-align: right; font-size: 7.6pt; line-height: 1.4; }
    .number { display: block; font-size: 10pt; margin-top: 9pt; font-weight: bold; }
    .recipient { margin-top: 8pt; margin-bottom: 27pt; }
    .recipient td { line-height: 1.45; }
    .recipient .email { width: 53%; }
    .label { font-size: 6.4pt; color: #777; }
    .company { font-size: 8.3pt; font-weight: bold; }
    .items { border-top: .65pt solid #bcbcbc; border-bottom: .65pt solid #c6c6c6; }
    .items thead { display: table-header-group; }
    .items th { padding: 6pt 8pt; font-size: 6.2pt; font-weight: bold; text-align: left; border-bottom: .6pt solid #ccc; }
    .items td { padding: 6.4pt 8pt; line-height: 1.35; word-wrap: break-word; }
    .items tr { page-break-inside: avoid; }
    .items tbody tr:nth-child(odd) { background: #ededed; }
    .items .amount { width: 19%; border-left: .6pt solid #d0d0d0; text-align: right; vertical-align: middle; white-space: nowrap; }
    .items th.amount { text-align: center; }
    .note { margin-top: 15pt; page-break-inside: avoid; line-height: 1.4; }
    .note p { margin: 2pt 0 10pt; }
    .due { border-top: .65pt solid #c6c6c6; padding-top: 10pt; page-break-inside: avoid; }
    .due p { margin: 2pt 0 0; }
    .totals { border-top: .65pt solid #c6c6c6; border-bottom: .65pt solid #c6c6c6; margin-top: 40pt; page-break-inside: avoid; }
    .totals > tbody > tr > td { padding: 10pt 0 8pt; }
    .tax { width: 60%; border-right: .65pt solid #c6c6c6; }
    .tax table { font-size: 7.2pt; }
    .tax table td, .tax table th { padding: 0 7pt 4pt 0; text-align: right; }
    .tax table th { font-size: 6.1pt; font-weight: normal; }
    .tax table td:first-child, .tax table th:first-child { text-align: left; width: 65%; }
    .grand { text-align: right; vertical-align: bottom; height: 80pt; line-height: 1.35; }
    .grand .sum { font-size: 22pt; font-weight: bold; color: #707070; white-space: nowrap; }
    .grand .caption { font-size: 7.5pt; }
    footer { position: fixed; bottom: -17pt; left: 0; right: 0; font-size: 6.5pt; color: #777; }
</style>
</head>
<body>
@php
    $symbol = ['EUR' => '€', 'USD' => '$', 'GBP' => '£'][$currency] ?? $currency;
    $money = fn($cents) => number_format($cents / 100, 2, ',', '.');
    $displayDate = \Carbon\Carbon::parse($issueDate)->format('d/m/Y');
    $numberLabel = $number ?: 'da confermare';
@endphp
<footer>
    <table><tr><td>Fattura nr. {{ $numberLabel }} del {{ $displayDate }}</td>
    <td style="text-align:right">{{ $issuer['name'] }} {{ $issuer['email'] ?? '' }}</td></tr></table>
</footer>
<table class="header">
    <tr>
        <td class="brand">
            @if(!$entrada)<img src="{{ public_path('binotto-logo.png') }}" alt="Binotto PDR">
            @else<span style="font-size:16pt;font-weight:bold">{{ $issuer['name'] }}</span>@endif
        </td>
        <td class="issuer">
            <strong>{{ $issuer['name'] }}</strong><br>
            @foreach($issuer['address'] as $line){{ $line }}<br>@endforeach
            {{ $issuer['tax'] ?? '' }}
            <span class="number">FATTURA nr. {{ $numberLabel }} del {{ $displayDate }}</span>
        </td>
    </tr>
</table>
<table class="recipient"><tr>
    <td class="email"><strong>EMAIL</strong> {{ $recipient['email'] ?: '—' }}</td>
    <td>
        <span class="label">DESTINATARIO</span><br>
        <span class="company">{{ $recipient['name'] }}</span><br>
        @foreach($recipient['address'] as $line){{ $line }}<br>@endforeach
        @if(!empty($recipient['tax'])){{ $recipient['tax'] }}@endif
    </td>
</tr></table>
<table class="items">
    <thead><tr><th>DESCRIZIONE</th><th class="amount">IMPORTO</th></tr></thead>
    <tbody>
    @foreach($items as $item)
        <tr><td><strong>{{ $item['name'] }}</strong><br>{{ $item['description'] }}</td>
            <td class="amount">{{ $symbol }} {{ $money($item['amount']) }}</td></tr>
    @endforeach
    </tbody>
</table>
@if(!empty($issuer['bank']))
<div class="note">
    <div class="label">NOTE</div>
    @foreach($issuer['bank'] as $line)<p>{{ $line }}</p>@endforeach
</div>
@endif
<div class="due" style="margin-top:{{ count($items) <= 5 ? 62 : 18 }}pt">
    <div class="label">SCADENZE</div>
    @foreach($due as $deadline => $amount)
        <p>{{ $deadline ?: '—' }}: <strong>{{ $symbol }} {{ $money($amount) }}</strong></p>
    @endforeach
</div>
<table class="totals">
<tr>
    <td class="tax">
        <table>
            <thead><tr><th>RIEPILOGO IVA</th><th>IMPONIBILE</th><th>IMPOSTE</th></tr></thead>
            <tbody>
                @foreach($taxes as $rate => $values)
                <tr><td>{{ str_replace('.', ',', (string) $rate) }}% </td><td>{{ $money($values['amount']) }}</td><td>{{ $money($values['vat']) }}</td></tr>
                @endforeach
            </tbody>
        </table>
    </td>
    <td class="grand">
        <div class="caption">Imponibile &nbsp; {{ $symbol }} {{ $money($subtotal) }}</div>
        @if($vatTotal !== 0)<div class="caption">IVA &nbsp; {{ $symbol }} {{ $money($vatTotal) }}</div>@endif
        <div class="sum">{{ $symbol }} {{ $money($total) }}</div>
    </td>
</tr>
</table>
</body>
</html>
