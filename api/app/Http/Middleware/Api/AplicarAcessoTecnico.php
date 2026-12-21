<?php

namespace App\Http\Middleware\Api;

use App\Support\ConfiguracoesApp;
use Closure;
use Illuminate\Http\Request;

final class AplicarAcessoTecnico
{
    public function handle(Request $request, Closure $next)
    {
        $settings = ConfiguracoesApp::read($request->user());
        $request->attributes->set('precos_tecnico', $settings['precos']);
        if (!$settings['todas_oficinas']) {
            $ids = $settings['oficinas'];
            $request->attributes->set('oficinas_tecnico', $ids);
            foreach ([$request->input('oficina_id'), $request->route('oficinaId')] as $id) {
                if ($id !== null) {
                    abort_unless(is_numeric($id) && in_array((int) $id, $ids, true), 403, 'Cliente não autorizado.');
                }
            }
        }
        return $next($request);
    }
}
