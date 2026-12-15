<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\OficinaDocumento;
use App\Models\TecnicoDocumento;
use App\Models\User;
use Exception;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Str;

class OficinaDocumentoController extends Controller
{
    public function index(Request $request, int $usuarioId)
    {
        if ($request->has('download')) {
            $documentoId = filter_var($request->query('download'), FILTER_VALIDATE_INT);
            if ($documentoId === false || $documentoId < 1) {
                return response()->json(['message' => 'Documento inválido.'], 422);
            }
            return $this->download($usuarioId, $documentoId);
        }

        $usuario = $this->resolveUsuario($usuarioId);

        if (!$usuario) {
            return response()->json(['message' => __('auth.user_not_found')], 404);
        }

        if ($usuario->perfil === 'OFICINA') {
            if (!$usuario->oficina) {
                return response()->json(['message' => __('main.oficina_not_found')], 404);
            }

            $documentos = OficinaDocumento::query()
                ->where('oficina_id', $usuario->oficina->id)
                ->where('tipo', 'doc_empresa')
                ->latest()
                ->get();
        } elseif ($usuario->perfil === 'TECNICO') {
            if (!$usuario->tecnico) {
                return response()->json(['message' => __('main.tecnico_not_found')], 404);
            }

            $documentos = TecnicoDocumento::query()
                ->where('tecnico_id', $usuario->tecnico->id)
                ->latest()
                ->get();
        } else {
            return response()->json(['message' => __('auth.user_not_found')], 404);
        }

        return response()->json([
            'documents' => $documentos,
        ]);
    }

    public function updateVisibility(Request $request, int $usuarioId, int $documentoId)
    {
        $data = $request->validate(['visivel_app' => ['required', 'boolean']]);
        $usuario = $this->resolveUsuario($usuarioId);
        if ($usuario?->perfil === 'TECNICO' && $usuario->tecnico) {
            $documento = TecnicoDocumento::query()
                ->where('tecnico_id', $usuario->tecnico->id)
                ->find($documentoId);

            if (!$documento) {
                return response()->json(['message' => 'Documento não encontrado.'], 404);
            }

            $documento->update(['visivel_app' => $data['visivel_app']]);

            return response()->json(['document' => $documento->fresh()]);
        }

        if (!$usuario || $usuario->perfil !== 'OFICINA' || !$usuario->oficina) {
            return response()->json(['message' => __('main.oficina_not_found')], 404);
        }

        $documento = OficinaDocumento::query()
            ->where('oficina_id', $usuario->oficina->id)
            ->where('tipo', 'doc_empresa')
            ->find($documentoId);
        if (!$documento) return response()->json(['message' => 'Documento não encontrado.'], 404);

        $documento->update(['visivel_app' => $data['visivel_app']]);
        return response()->json(['document' => $documento->fresh()]);
    }

    public function store(Request $request, int $usuarioId)
    {
        try {
            $usuario = $this->resolveUsuario($usuarioId);

            if (!$usuario) {
                return response()->json(['message' => __('auth.user_not_found')], 404);
            }

            if ($usuario->perfil === 'OFICINA') {
                if (!$usuario->oficina) {
                    return response()->json(['message' => __('main.oficina_not_found')], 404);
                }

                $data = $request->validate([
                    'documento' => ['required', 'file', 'max:10240', 'mimes:pdf,jpg,jpeg,png'],
                    'tipo' => 'nullable|in:doc_empresa',
                ]);

                $file = $request->file('documento');
                $path = $file->storeAs(
                    "oficinas/{$usuario->oficina->id}/documentos",
                    Str::uuid() . '.' . $file->getClientOriginalExtension(),
                    'public',
                );

                if ($path === false) {
                    throw new Exception('Não foi possível salvar o arquivo.');
                }

                $documento = OficinaDocumento::create([
                    'oficina_id' => $usuario->oficina->id,
                    'nome' => $file->getClientOriginalName(),
                    'arquivo' => $path,
                    'url' => $path,
                    'mime_type' => $file->getMimeType(),
                    'tamanho' => $file->getSize(),
                    'tipo' => $data['tipo'] ?? 'doc_empresa',
                ]);
            } elseif ($usuario->perfil === 'TECNICO') {
                if (!$usuario->tecnico) {
                    return response()->json(['message' => __('main.tecnico_not_found')], 404);
                }

                $data = $request->validate([
                    'documento' => ['required', 'file', 'max:10240', 'mimes:pdf,jpg,jpeg,png,pfx,p12'],
                    'tipo' => 'required|in:identidade,passaporte,doc_empresa,doc_ext,certificado_a1',
                ]);

                $file = $request->file('documento');
                $path = $file->storeAs(
                    "tecnicos/{$usuario->tecnico->id}/documentos",
                    Str::uuid() . '.' . $file->getClientOriginalExtension(),
                    'public',
                );

                if ($path === false) {
                    throw new Exception('Não foi possível salvar o arquivo.');
                }

                $documento = TecnicoDocumento::create([
                    'tecnico_id' => $usuario->tecnico->id,
                    'nome' => $file->getClientOriginalName(),
                    'arquivo' => $path,
                    'url' => $path,
                    'mime_type' => $file->getMimeType(),
                    'tamanho' => $file->getSize(),
                    'tipo' => $data['tipo'],
                ]);
            } else {
                return response()->json(['message' => __('auth.user_not_found')], 404);
            }

            return response()->json([
                'message' => __('main.document_uploaded_success'),
                'document' => $documento,
            ], 201);
        } catch (ValidationException $e) {
            throw $e;
        } catch (Exception $e) {
            Log::error('Erro ao fazer upload de documento (admin)', [
                'usuario_id' => $usuarioId,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => __('main.document_upload_error'),
            ], 500);
        }
    }

    private function storedPath(User $usuario, TecnicoDocumento|OficinaDocumento $documento): ?string
    {
        $disk = Storage::disk('public');
        $ownerFolder = $usuario->perfil === 'TECNICO' ? "tecnicos/{$usuario->tecnico->id}/" : "oficinas/{$usuario->oficina->id}/";

        foreach ([$documento?->arquivo, $documento?->url] as $stored) {
            if (! is_string($stored) || $stored === '') continue;
            $candidate = ltrim((string) parse_url($stored, PHP_URL_PATH), '/');
            $candidate = preg_replace('#^(?:public/)?storage/#', '', $candidate);
            if (str_starts_with($candidate, $ownerFolder)
                && ! preg_match('#(?:^|/)\.\.(?:/|$)#', $candidate)
                && ! str_contains($candidate, '\\')
                && $disk->exists($candidate)) {
                return $candidate;
            }
        }
        return null;
    }

    public function restore(Request $request, int $usuarioId, int $documentoId)
    {
        $usuario = $this->resolveUsuario($usuarioId);
        abort_unless($usuario?->perfil === 'TECNICO' && $usuario->tecnico, 404);
        $request->validate(['documento' => ['required', 'file', 'max:10240', 'mimes:pdf,png,jpg,jpeg']]);
        $file = $request->file('documento');
        $disk = Storage::disk('public');
        $path = null;
        try {
            $documento = DB::transaction(function () use ($usuario, $documentoId, $file, $disk, &$path) {
                $owner = $usuario->tecnico->id;
                $doc = TecnicoDocumento::where('tecnico_id', $owner)->lockForUpdate()->findOrFail($documentoId);
                abort_if($this->storedPath($usuario, $doc) !== null, 409, 'O arquivo já existe. Atualize a página.');
                $mime = $file->getMimeType();
                $extension = strtolower(pathinfo($doc->nome, PATHINFO_EXTENSION));
                $expected = ['pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png'];
                if (($expected[$extension] ?? null) !== $mime || ($doc->tamanho && $doc->tamanho !== $file->getSize())) {
                    throw ValidationException::withMessages(['documento' => 'Selecione o original com o mesmo formato e tamanho do registro.']);
                }
                $path = $file->storeAs("tecnicos/{$owner}/documentos", Str::uuid().'.'.$extension, 'public');
                if (!$path || $disk->size($path) !== $file->getSize()) {
                    throw new Exception('Falha ao gravar documento.');
                }
                $doc->update(['arquivo' => $path, 'url' => $path, 'mime_type' => $mime, 'tamanho' => $file->getSize()]);
                return $doc;
            });
        } catch (\Throwable $error) {
            if ($path) $disk->delete($path);
            throw $error;
        }

        return response()->json(['document' => $documento]);
    }

    public function download(int $usuarioId, int $documentoId)
    {
        $usuario = $this->resolveUsuario($usuarioId);
        if (! $usuario) {
            return response()->json(['message' => 'Usuário não encontrado.'], 404);
        }

        if ($usuario->perfil === 'TECNICO' && $usuario->tecnico) {
            $documento = TecnicoDocumento::where('tecnico_id', $usuario->tecnico->id)->find($documentoId);
        } elseif ($usuario->perfil === 'OFICINA' && $usuario->oficina) {
            $documento = OficinaDocumento::where('oficina_id', $usuario->oficina->id)->find($documentoId);
        } else {
            return response()->json(['message' => 'Documento não encontrado.'], 404);
        }

        abort_unless($documento, 404);
        $disk = Storage::disk('public');
        $path = $this->storedPath($usuario, $documento);
        if ($path === null) {
            return response()->json(['code' => 'document_file_missing', 'message' => 'Arquivo ausente no armazenamento.'], 404);
        }

        $extension = strtolower(pathinfo($documento->nome ?: $path, PATHINFO_EXTENSION));
        $previewable = in_array($extension, ['pdf', 'png', 'jpg', 'jpeg'], true);
        if ($previewable) {
            $previewMime = match ($extension) {
                'pdf' => 'application/pdf',
                'png' => 'image/png',
                default => 'image/jpeg',
            };
            // Serve previews inline instead of forcing the browser to download.
            return response()->file($disk->path($path), [
                'Content-Type' => $previewMime,
                'Content-Disposition' => 'inline; filename="' . str_replace(['"', "\\r", "\\n"], '', basename($documento->nome ?: 'documento')) . '"',
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'private, no-store',
            ]);
        }

        return $disk->download($path, $documento->nome);
    }

    public function destroy(int $usuarioId, int $documentoId)
    {
        try {
            $usuario = $this->resolveUsuario($usuarioId);

            if (!$usuario) {
                return response()->json(['message' => __('auth.user_not_found')], 404);
            }

            if ($usuario->perfil === 'OFICINA') {
                if (!$usuario->oficina) {
                    return response()->json(['message' => __('main.oficina_not_found')], 404);
                }

                $documento = OficinaDocumento::query()
                    ->where('oficina_id', $usuario->oficina->id)
                    ->find($documentoId);
            } elseif ($usuario->perfil === 'TECNICO') {
                if (!$usuario->tecnico) {
                    return response()->json(['message' => __('main.tecnico_not_found')], 404);
                }

                $documento = TecnicoDocumento::query()
                    ->where('tecnico_id', $usuario->tecnico->id)
                    ->find($documentoId);
            } else {
                return response()->json(['message' => __('auth.user_not_found')], 404);
            }

            if (!$documento) {
                return response()->json(['message' => __('main.document_not_found')], 404);
            }

            $documento->delete();

            return response()->json([
                'message' => __('main.document_removed_success'),
            ]);
        } catch (Exception $e) {
            Log::error('Erro ao remover documento (admin)', [
                'usuario_id' => $usuarioId,
                'documento_id' => $documentoId,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => __('main.document_remove_error'),
            ], 500);
        }
    }

    private function resolveUsuario(int $usuarioId): ?User
    {
        return User::with(['oficina', 'tecnico'])->find($usuarioId);
    }
}
