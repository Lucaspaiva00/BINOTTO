<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<style>
@page { margin: 34px 38px 48px; }
body {font: 10px "DejaVu Sans", sans-serif; color: #192332}
header {border-top: 5px solid #edb600; padding-top: 12px}
header span {float:right; color:#465363}
h1 {font-size:24px; margin:10px 0}
h2 {font-size:13px; margin:18px 0 8px}
table {width:100%; border-collapse:collapse; table-layout:fixed}
th,td {padding:7px 4px; text-align:left; border-bottom:1px solid #d7dde3; word-wrap:break-word}
th {color:white;background:#202935}
tr {page-break-inside:avoid}
.money {text-align:right;white-space:nowrap}
.total td {background:#fff1bd;font-weight:bold}
footer {position:fixed; bottom:-26px; color:#586778}
</style></head><body>
@php($money = fn($cents) => number_format($cents/100, 2, ',', '.'))
<footer>Binotto PDR &nbsp; | &nbsp; Demonstrativo comercial. A geração deste PDF não altera os pagamentos.</footer>
<header><span>{{ now()->format('d/m/Y') }}</span><strong>BINOTTO PDR</strong></header>
<h1>Fatura consolidada · {{ $entrada ? 'Entrada' : 'Saída' }}</h1>
@foreach($groups as $currency => $group)
<h2>{{ $currency }} · {{ count($group['items']) }} {{ count($group['items']) === 1 ? 'lançamento' : 'lançamentos' }}</h2>
<table><thead><tr>
<th style="width:9%">Data</th><th style="width:8%">Serviço</th><th>Placa</th><th>Nº da fatura</th><th style="width:17%">Empresa</th><th style="width:17%">Técnico</th>
<th class="money">Valor</th><th class="money">IVA</th><th class="money">Total</th>
</tr></thead><tbody>
@foreach($group['items'] as $item)
<tr><td>{{ $item['date'] }}</td><td>#{{ $item['id'] }}</td><td>{{ $item['plate'] ?: '—' }}</td><td>{{ $item['number'] ?: '—' }}</td>
<td>{{ $item['company'] ?: '—' }}</td><td>{{ $item['tech'] ?: '—' }}</td>
<td class="money">{{ $money($item['amount']) }}</td><td class="money">{{ $money($item['vat']) }}</td><td class="money">{{ $money($item['amount']+$item['vat']) }}</td></tr>
@endforeach
<tr class="total"><td colspan="6">Total em {{ $currency }}</td><td class="money">{{ $money($group['amount']) }}</td><td class="money">{{ $money($group['vat']) }}</td><td class="money">{{ $money($group['amount']+$group['vat']) }}</td></tr>
</tbody></table>
@endforeach
</body></html>
