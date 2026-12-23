<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Admin\DeleteUsuarioRequest;
use App\Http\Requests\Api\Admin\StoreUsuarioRequest;
use App\Http\Requests\Api\Admin\ToggleUsuarioStatusRequest;
use App\Http\Requests\Api\Admin\UpdateUsuarioPasswordRequest;
use App\Http\Requests\Api\Admin\UpdateUsuarioRequest;
use App\Http\Resources\Api\Admin\UsuarioResource;
use App\Http\Services\AdminUsuarioService;
use App\Models\Oficina;
use App\Models\Tecnico;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class UsuarioController extends Controller
{
    public function __construct(
        private readonly AdminUsuarioService $usuarioService,
    ) {
    }

    public function listSelecao(Request $request)
    {
        $tipo = strtoupper((string) $request->input('tipo'));

        if (!in_array($tipo, ['TECNICO', 'OFICINA'])) {
            return response()->json(['message' => __('main.usuario_tipo_invalido')], 422);
        }

        if ($tipo === 'TECNICO') {
            $itens = Tecnico::query()
                ->select('id', 'usuario_id', 'nome_completo')
                ->orderBy('nome_completo')
                ->get()
                ->map(fn ($tecnico) => [
                    'id' => $tecnico->id,
                    'userId' => $tecnico->usuario_id,
                    'name' => $tecnico->nome_completo,
                ]);
        } else {
            $itens = Oficina::query()
                ->when($request->boolean('somente_ativos'), fn ($query) => $query->whereHas('user', fn ($user) => $user->where('ativo', true)))
                ->select('id', 'usuario_id', 'nome_fantasia', 'razao_social', 'rua', 'numero', 'cidade', 'cep', 'estado', 'pais')
                ->orderByRaw("COALESCE(NULLIF(TRIM(nome_fantasia), ''), razao_social) ASC")
                ->get()
                ->map(fn ($oficina) => [
                    'id' => $oficina->id,
                    'userId' => $oficina->usuario_id,
                    'name' => trim((string) $oficina->nome_fantasia) ?: $oficina->razao_social,
                    'canRequestTechnician' => $oficina->podeSolicitarTecnico(),
                ]);
        }

        return response()->json(['data' => $itens]);
    }

    public function listPeritos(Request $request)
    {
        $search = trim((string) $request->input('busca', ''));
        $peritos = DB::table('peritos')
            ->select('id', 'nome', 'perfil')
            ->when($request->filled('id'), fn ($query) => $query->where('id', (int) $request->input('id')))
            ->when($search !== '', fn ($query) => $query->whereRaw('LOWER(nome) LIKE ?', ['%'.mb_strtolower($search).'%']))
            ->orderBy('nome')
            ->get()
            ->map(function ($perito) {
                $perito->perfil = json_decode($perito->perfil ?? '{}', true);
                return $perito;
            });

        return response()->json(['data' => $peritos]);
    }

    public function storePerito(Request $request)
    {
        $validated = $request->validate(['nome' => ['required', 'string', 'max:160']]);
        $nome = trim($validated['nome']);
        if ($nome === '') {
            throw ValidationException::withMessages(['nome' => ['Informe o nome do perito.']]);
        }

        $normalized = mb_strtolower($nome);
        DB::table('peritos')->insertOrIgnore(['nome' => $nome, 'nome_normalizado' => $normalized]);
        $perito = DB::table('peritos')->where('nome_normalizado', $normalized)->first(['id', 'nome']);

        return response()->json(['data' => $perito]);
    }

    public function updatePerito(Request $request, int $id)
    {
        abort_unless(DB::table('peritos')->where('id', $id)->exists(), 404);
        $perfil = $request->validate([
            'apelido' => 'nullable|string|max:160',
            'cidade' => 'nullable|string|max:160',
            'pais' => 'nullable|string|max:80',
            'status' => 'nullable|in:ativo,desativado',
            'cpf' => 'nullable|string|max:40',
            'telefone' => 'nullable|string|max:40',
            'email' => 'nullable|email|max:255',
            'nome_empresa' => 'nullable|string|max:255',
            'razao_social' => 'nullable|string|max:255',
            'cnpj' => 'nullable|string|max:40',
        ]);
        DB::table('peritos')->where('id', $id)->update(['perfil' => json_encode($perfil, JSON_THROW_ON_ERROR)]);

        return response()->noContent();
    }

    public function index(Request $request)
    {
        $validated = $request->validate(['cadastro' => 'nullable|integer|min:0|max:100']);
        $query = User::query()
            ->select('usuarios.*')
            ->leftJoin('oficinas', 'oficinas.usuario_id', '=', 'usuarios.id')
            ->leftJoin('tecnicos', 'tecnicos.usuario_id', '=', 'usuarios.id')
            ->with(['oficina', 'tecnico'])
            ->when($request->filled('id'), fn ($query) => $query->where('usuarios.id', (int) $request->input('id')))
            ->whereIn('usuarios.perfil', ['OFICINA', 'TECNICO'])
            ->where(function ($query) {
                $query->whereNull('usuarios.nome')
                    ->orWhere('usuarios.nome', '!=', '_TEMP');
            })
            ->when($request->input('perfil'), function ($query, $perfil) {
                $query->where('usuarios.perfil', $perfil);
            })
            ->when($request->input('status'), function ($query, $status) {
                $query->where('usuarios.ativo', $status === 'ativo');
            })
            ->when($request->input('pais'), function ($query, $pais) {
                $query->where(function ($sub) use ($pais) {
                    $sub->where('oficinas.pais', $pais)
                        ->orWhere('tecnicos.pais_atual', $pais);
                });
            })
            ->when($request->input('cidade'), function ($query, $cidade) {
                $query->where(function ($sub) use ($cidade) {
                    $sub->where('oficinas.cidade', 'like', "%{$cidade}%")
                        ->orWhere('tecnicos.endereco_cidade', 'like', "%{$cidade}%");
                });
            })
            ->when($request->input('busca'), function ($query, $busca) {
                $query->where(function ($sub) use ($busca) {
                    if (is_numeric($busca)) {
                        $sub->orWhere('usuarios.id', (int) $busca);
                    }

                    $sub->orWhere('usuarios.email', 'like', "%{$busca}%")
                        ->orWhere('oficinas.cnpj', 'like', "%{$busca}%")
                        ->orWhere('oficinas.nome_fantasia', 'like', "%{$busca}%")
                        ->orWhere('oficinas.nome_responsavel', 'like', "%{$busca}%")
                        ->orWhere('tecnicos.cpf', 'like', "%{$busca}%")
                        ->orWhere('tecnicos.cnpj', 'like', "%{$busca}%")
                        ->orWhere('tecnicos.nome_completo', 'like', "%{$busca}%")
                        ->orWhere('tecnicos.apelido', 'like', "%{$busca}%");
                });
            });

        foreach (['responsavel' => 'oficinas.nome_responsavel', 'razao_social' => 'COALESCE(oficinas.razao_social, tecnicos.razao_social_empresa)', 'cnpj' => 'COALESCE(oficinas.cnpj, tecnicos.cnpj)', 'nome_empresa' => 'tecnicos.nome_fantasia_empresa', 'apelido' => 'tecnicos.apelido', 'cpf' => 'tecnicos.cpf', 'telefone' => 'usuarios.numero_telefone', 'email' => 'usuarios.email'] as $filter => $column) {
            if ($request->filled($filter)) {
                $query->whereRaw("LOWER($column) LIKE ?", ['%'.mb_strtolower(trim((string) $request->input($filter))).'%']);
            }
        }
        if (isset($validated['cadastro'])) {
            $completion = app(\App\Http\Services\ProfileCompletionService::class);
            $matching = (clone $query)->lazyById(250, 'usuarios.id', 'id')
                ->filter(fn (User $user) => $completion->percentFor($user) === (int) $validated['cadastro'])
                ->pluck('id')->all();
            $query->whereIntegerInRaw('usuarios.id', $matching);
        }

        $usuarios = $query->orderByRaw("
                CASE usuarios.perfil
                    WHEN 'TECNICO' THEN tecnicos.nome_completo
                    WHEN 'OFICINA' THEN COALESCE(NULLIF(oficinas.nome_fantasia, ''), oficinas.razao_social)
                END ASC
            ")
            ->paginate($request->integer('per_page', 20));

        return UsuarioResource::collection($usuarios);
    }

    public function store(StoreUsuarioRequest $request)
    {
        $usuario = $this->usuarioService->create($request->validated());

        $messageKey = $request->input('perfil') === 'TECNICO'
            ? 'main.admin_tecnico_created_success'
            : 'main.admin_oficina_created_success';

        return response()->json([
            'message' => __($messageKey),
            'data' => new UsuarioResource($usuario),
        ], 201);
    }

    public function show(int $id)
    {
        $usuario = User::with(['oficina', 'tecnico'])->find($id);

        if (!$usuario) {
            return response()->json(['message' => __('auth.user_not_found')], 404);
        }

        return response()->json(['data' => new UsuarioResource($usuario)]);
    }

    public function toggleStatus(ToggleUsuarioStatusRequest $request, int $id)
    {
        $usuario = User::find($id);

        if (!$usuario) {
            return response()->json(['message' => __('auth.user_not_found')], 404);
        }

        try {
            $this->usuarioService->toggleStatus(
                $usuario,
                $request->user(),
                $request->validated('senha'),
            );
        } catch (ValidationException $e) {
            return response()->json([
                'message' => __('main.admin_password_invalid'),
                'errors' => $e->errors(),
            ], 403);
        }

        $usuario->refresh();

        return response()->json([
            'message' => $usuario->ativo
                ? __('main.admin_user_activated_success')
                : __('main.admin_user_deactivated_success'),
            'data' => new UsuarioResource($usuario->fresh(['oficina', 'tecnico'])),
        ]);
    }

    public function update(UpdateUsuarioRequest $request, int $id)
    {
        $usuario = User::with(['oficina', 'tecnico'])->find($id);

        if (!$usuario) {
            return response()->json(['message' => __('auth.user_not_found')], 404);
        }

        $data = $request->validated();
        $userUpdates = [];

        if (array_key_exists('email', $data)) {
            $userUpdates['email'] = strtolower($data['email']);
        }

        $phoneChanged = array_key_exists('codigo_pais_telefone', $data)
            || array_key_exists('numero_telefone', $data);

        if ($phoneChanged) {
            $countryCode = $data['codigo_pais_telefone'] ?? $usuario->codigo_pais_telefone;
            $phoneNumber = $data['numero_telefone'] ?? $usuario->numero_telefone;
            $whatsapp = $countryCode . $phoneNumber;

            if (User::where('whatsapp', $whatsapp)->where('id', '!=', $usuario->id)->exists()) {
                return response()->json(['message' => __('main.user_whatsapp_already_registered')], 422);
            }

            $userUpdates['codigo_pais_telefone'] = $countryCode;
            $userUpdates['numero_telefone'] = $phoneNumber;
            $userUpdates['whatsapp'] = $whatsapp;
        }

        if (array_key_exists('iso_pais_telefone', $data)) {
            $userUpdates['iso_pais_telefone'] = $data['iso_pais_telefone'];
        }

        if (array_key_exists('telefone_titular', $data)) {
            $userUpdates['telefone_titular'] = $data['telefone_titular'];
        }

        if (array_key_exists('status', $data)) {
            $userUpdates['ativo'] = $data['status'];
        }

        if ($userUpdates) {
            $usuario->update($userUpdates);
        }

        $secondaryPhoneKeys = [
            'telefone_secundario',
            'codigo_pais_telefone_secundario',
            'iso_pais_telefone_secundario',
            'telefone_secundario_titular',
        ];
        $secondaryPhoneChanged = collect($secondaryPhoneKeys)->contains(
            fn ($key) => array_key_exists($key, $data)
        );

        $telefoneSecundario = [];
        if ($secondaryPhoneChanged) {
            $secondaryNumber = $data['telefone_secundario'] ?? null;
            $telefoneSecundario = [
                'telefone_secundario' => $secondaryNumber,
                'codigo_pais_telefone_secundario' => !empty($secondaryNumber)
                    ? ($data['codigo_pais_telefone_secundario'] ?? null)
                    : null,
                'iso_pais_telefone_secundario' => !empty($secondaryNumber)
                    ? ($data['iso_pais_telefone_secundario'] ?? null)
                    : null,
                'telefone_secundario_titular' => !empty($secondaryNumber)
                    ? ($data['telefone_secundario_titular'] ?? null)
                    : null,
            ];
        }

        if ($usuario->perfil === 'TECNICO' && $usuario->tecnico) {
            $tecnicoUpdates = $telefoneSecundario;
            if (array_key_exists('telefones_adicionais', $data)) {
                $tecnicoUpdates['telefones_adicionais'] = array_values($data['telefones_adicionais']);
            }
            $map = [
                'nome_completo' => 'nome_completo',
                'apelido' => 'apelido',
                'documento' => 'cpf',
                'nome_fantasia_empresa' => 'nome_fantasia_empresa',
                'razao_social_empresa' => 'razao_social_empresa',
                'cnpj_empresa' => 'cnpj',
                'endereco_empresa' => 'endereco_empresa',
                'rua' => 'endereco_rua',
                'numero' => 'endereco_numero',
                'complemento' => 'endereco_complemento',
                'cidade' => 'endereco_cidade',
                'estado' => 'endereco_estado',
                'cep' => 'endereco_cep',
                'pais' => 'pais_atual',
            ];

            foreach ($map as $input => $column) {
                if (array_key_exists($input, $data)) {
                    $tecnicoUpdates[$column] = $data[$input];
                }
            }

            foreach (['idiomas', 'banco_nome', 'banco_iban', 'banco_swift', 'banco_endereco'] as $field) {
                if (array_key_exists($field, $data)) {
                    $tecnicoUpdates[$field] = $data[$field];
                }
            }

            if ($tecnicoUpdates) {
                $usuario->tecnico->update($tecnicoUpdates);
            }
        }

        if ($usuario->perfil === 'OFICINA' && $usuario->oficina) {
            $oficinaUpdates = $telefoneSecundario;
            $map = [
                'nome_fantasia' => 'nome_fantasia',
                'nome_responsavel' => 'nome_responsavel',
                'razao_social' => 'razao_social',
                'documento' => 'cnpj',
                'rua' => 'rua',
                'numero' => 'numero',
                'complemento' => 'complemento',
                'cidade' => 'cidade',
                'estado' => 'estado',
                'cep' => 'cep',
                'pais' => 'pais',
                'prazo_pagamento' => 'prazo_pagamento',
                'preco_reparacao' => 'preco_reparacao',
                'aw_reparacao' => 'aw_reparacao',
                'preco_tecnico_reparacao' => 'preco_tecnico_reparacao',
            ];

            foreach ($map as $input => $column) {
                if (array_key_exists($input, $data)) {
                    $oficinaUpdates[$column] = $data[$input];
                }
            }

            if (array_key_exists('email_secundario', $data)) {
                $oficinaUpdates['email_secundario'] = $data['email_secundario']
                    ? strtolower($data['email_secundario'])
                    : null;
            }

            if ($oficinaUpdates) {
                $usuario->oficina->update($oficinaUpdates);
            }
        }

        return response()->json([
            'message' => __('main.admin_user_updated_success'),
            'data' => new UsuarioResource($usuario->fresh(['oficina', 'tecnico'])),
        ]);
    }

    public function updatePassword(UpdateUsuarioPasswordRequest $request, int $id)
    {
        $usuario = User::find($id);

        if (!$usuario) {
            return response()->json(['message' => __('auth.user_not_found')], 404);
        }

        $this->usuarioService->updatePassword($usuario, $request->validated('senha'));

        return response()->json([
            'message' => __('main.admin_user_password_updated_success'),
        ]);
    }

    public function destroy(DeleteUsuarioRequest $request, int $id)
    {
        $usuario = User::find($id);

        if (!$usuario) {
            return response()->json(['message' => __('auth.user_not_found')], 404);
        }

        $admin = $request->user();

        try {
            $this->usuarioService->deleteWithAdminPassword(
                $usuario,
                $admin,
                $request->validated('senha'),
            );
        } catch (ValidationException $e) {
            return response()->json([
                'message' => __('main.admin_password_invalid'),
                'errors' => $e->errors(),
            ], 403);
        }

        return response()->json([
            'message' => __('main.account_deleted_success'),
        ]);
    }
}
