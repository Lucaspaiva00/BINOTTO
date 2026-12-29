<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\ConfiguracoesApp;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class ConfiguracoesAppController extends Controller
{
    public function show(int $id)
    {
        return response()->json(['data' => ConfiguracoesApp::read(User::findOrFail($id))]);
    }

    public function mine(Request $request)
    {
        return response()->json(['data' => ConfiguracoesApp::read($request->user())]);
    }

    public function update(Request $request, int $id)
    {
        $user = User::findOrFail($id);
        $defaults = ConfiguracoesApp::defaults($user->perfil);
        $rules = [];
        foreach ($defaults as $group => $options) {
            if ($group === 'oficinas') {
                $rules[$group] = ['present', 'array', 'list', 'exists:oficinas,id'];
                $rules['oficinas.*'] = ['integer', 'distinct', 'min:1'];
            } elseif (is_array($options)) {
                $rules[$group] = ['required', 'array:'.implode(',', array_keys($options))];
                foreach ($options as $key => $_) {
                    $rules["$group.$key"] = ['resumo' === $group && in_array($key, ['tipo_reparo', 'fotos'], true) ? 'sometimes' : 'required', 'boolean'];
                }
            } else {
                $rules[$group] = ['required', 'boolean'];
            }
        }
        $options = $request->validate($rules);
        foreach ($defaults as $group => $value) {
            if ($group === 'oficinas') {
                $options[$group] = array_map('intval', $options[$group]);
            } else {
                if ($group === 'resumo') $options[$group] = array_replace(ConfiguracoesApp::read($user)['resumo'], $options[$group]);
                $options[$group] = is_array($value)
                    ? array_map('boolval', $options[$group]) : (bool) $options[$group];
            }
        }
        if ($options['todas_oficinas'] ?? false) {
            $options['oficinas'] = [];
        }
        DB::table('configuracoes_app')->upsert([[
            'usuario_id' => $id, 'perfil' => $user->perfil,
            'opcoes' => json_encode($options, JSON_THROW_ON_ERROR),
            'created_at' => now(), 'updated_at' => now(),
        ]], ['usuario_id', 'perfil'], ['opcoes', 'updated_at']);
        return response()->json(['data' => $options]);
    }
}
