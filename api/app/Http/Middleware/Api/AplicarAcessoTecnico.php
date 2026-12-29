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
        // As permissões de preço configuradas no usuário controlam a Nova Perícia,
        // não os serviços já concluídos, execução ou agenda.
        $inspection = $request->isMethod('post') && $request->is('api/mobile/tecnico/pericias', 'api/mobile/tecnico/pericias/*');
        if ($inspection) $request->attributes->set('precos_tecnico', $settings['precos']);
        if ($inspection || ($request->is('api/mobile/tecnico/servicos/iniciar') && $request->isMethod('post'))) {
            foreach (['valor_pericia' => 'oficina_carro', 'preco_sugerido' => 'tecnico_sugestao_carro'] as $field => $key) {
                if ($request->filled($field)) {
                    abort_unless($settings['precos'][$key] ?? false, 403, 'Preço não autorizado.');
                }
            }
            if ($request->has('precos_informados')) {
                $input = $request->validate([
                    'precos_informados' => ['array', 'max:6'],
                    'precos_informados.*' => ['required', 'numeric', 'min:0', 'max:99999999.99', 'decimal:0,2'],
                ])['precos_informados'];
                abort_if(array_diff_key($input, array_filter($settings['precos'])), 403, 'Preço não autorizado.');
            }
        }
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
