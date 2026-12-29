<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\DB;

final class ConfiguracoesApp
{
    public static function defaults(string $perfil): array
    {
        if ($perfil === 'OFICINA') {
            return ['dashboard' => ['whatsapp' => false, 'telefone' => false]];
        }
        abort_unless($perfil === 'TECNICO', 403);
        return [
            'resumo' => array_fill_keys([
                'amassados', 'menor_25', 'de_25_a_50', 'maior_50', 'cola',
                'aluminio', 'pintura', 'porcentagem', 'ut', 'valor_peca', 'tipo_reparo', 'fotos',
            ], true),
            'precos' => array_fill_keys([
                'oficina_carro', 'tecnico_carro', 'tecnico_sugestao_carro',
                'oficina_desmontagem', 'tecnico_desmontagem', 'tecnico_sugestao_desmontagem',
            ], false),
            'todas_oficinas' => false,
            'oficinas' => [],
        ];
    }

    public static function read(User $user): array
    {
        $defaults = self::defaults($user->perfil);
        $json = DB::table('configuracoes_app')->where('usuario_id', $user->id)
            ->where('perfil', $user->perfil)->value('opcoes');
        return $json === null ? $defaults :
            array_replace_recursive($defaults, json_decode($json, true, 512, JSON_THROW_ON_ERROR));
    }
}
