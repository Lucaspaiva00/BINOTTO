<?php

namespace App\Http\Controllers\Api\Mobile;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;

final class PerfilMobileController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $primary = $user->getRawOriginal('perfil');
        abort_unless(in_array($primary, ['TECNICO', 'OFICINA', 'ADMIN'], true), 403);
        $profiles = [];
        $tech = $user->tecnico()->first();
        $shop = $user->oficina()->first();
        if ($tech) {
            $profiles[] = ['profile' => 'TECNICO', 'profileId' => $tech->id, 'name' => $tech->nome_completo ?: $user->nome, 'canRequestTechnician' => false];
        }
        if ($shop) {
            $profiles[] = ['profile' => 'OFICINA', 'profileId' => $shop->id, 'name' => $shop->nome_fantasia ?: $user->nome, 'canRequestTechnician' => $shop->podeSolicitarTecnico()];
        }
        if ($primary === 'ADMIN') {
            $profiles[] = ['profile' => 'ADMIN', 'profileId' => null, 'name' => $user->nome, 'canRequestTechnician' => false];
        }
        return response()->json(['data' => $profiles]);
    }
}
