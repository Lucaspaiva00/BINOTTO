<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ConfiguracaoPericiaController extends Controller
{
    public function show(?int $id = null)
    {
        $row = $id === null
            ? DB::table('configuracoes_pericia')->find(1)
            : User::whereIn('perfil', ['TECNICO', 'OFICINA'])->findOrFail($id);
        $basic = $id === null ? ($row->valor_basica ?? null) : $row->pericia_valor_basica;
        $coefficient = $id === null ? ($row->coeficiente_eur ?? 0) : $row->pericia_coeficiente_eur;

        return response()->json(['data' => [
            'valor_basica' => $basic === null ? null : (float) $basic,
            'coeficiente_eur' => $coefficient === null ? null : (float) $coefficient,
        ]]);
    }

    public function update(Request $request, ?int $id = null)
    {
        $data = $request->validate([
            'valor_basica' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:1000000'],
            'coeficiente_eur' => ['sometimes', ...($id === null ? ['required'] : ['nullable']), 'numeric', 'min:0', 'max:1000000'],
        ]);
        if ($id === null) {
            DB::table('configuracoes_pericia')->upsert(
                [['id' => 1, ...$data, 'updated_at' => now(), 'created_at' => now()]],
                ['id'],
                [...array_keys($data), 'updated_at']
            );
        } else {
            $user = User::whereIn('perfil', ['TECNICO', 'OFICINA'])->findOrFail($id);
            foreach ($data as $key => $value) {
                $user->setAttribute('pericia_'.$key, $value);
            }
            $user->save();
        }

        return $this->show($id);
    }

    public function effective(Request $request)
    {
        $ids = $request->validate([
            'oficina_id' => ['nullable', 'integer'],
            'tecnico_id' => ['nullable', 'integer'],
        ]);

        return response()->json(['data' => self::resolve($ids['oficina_id'] ?? null, $ids['tecnico_id'] ?? null)]);
    }

    public static function resolve(?int $oficinaId, ?int $tecnicoId): array
    {
        $global = DB::table('configuracoes_pericia')->find(1);
        $office = $oficinaId ? DB::table('oficinas')->where('id', $oficinaId)->value('usuario_id') : null;
        $technician = $tecnicoId ? DB::table('tecnicos')->where('id', $tecnicoId)->value('usuario_id') : null;
        $users = User::whereIn('id', array_filter([$office, $technician]))->get()->keyBy('id');

        return [
            'valor_basica' => $users->get($office)?->pericia_valor_basica
                ?? $users->get($technician)?->pericia_valor_basica ?? $global?->valor_basica,
            'coeficiente_eur' => $users->get($office)?->pericia_coeficiente_eur
                ?? $users->get($technician)?->pericia_coeficiente_eur ?? $global?->coeficiente_eur ?? 0,
        ];
    }
}
