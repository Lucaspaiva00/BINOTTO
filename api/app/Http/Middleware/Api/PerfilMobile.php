<?php

namespace App\Http\Middleware\Api;

use Closure;
use Illuminate\Http\Request;

final class PerfilMobile
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();
        abort_unless($user && $user->ativo, 403);
        if ($request->is('api/mobile/perfis', 'api/mobile/logout')) return $next($request);
        $primary = $user->getRawOriginal('perfil');
        $selected = $request->header('X-Binotto-Perfil', $primary);
        if ($selected !== $primary) {
            abort_unless(in_array($primary, ['TECNICO', 'OFICINA', 'ADMIN'], true), 403);
            $allowed = match ($selected) {
                'TECNICO' => $user->tecnico()->exists(),
                'OFICINA' => $user->oficina()->exists(),
                default => false,
            };
            abort_unless($allowed, 403, 'Perfil não vinculado.');
            $user->perfilMobile = $selected;
        }
        // Evita aplicar dois filtros de titularidade na mesma consulta de perícias.
        if ($selected === 'TECNICO') $user->setRelation('oficina', null);
        if ($selected === 'OFICINA') $user->setRelation('tecnico', null);
        return $next($request);
    }
}
