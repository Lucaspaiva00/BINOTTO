<?php

namespace App\Http\Requests\Api\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreUsuarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'perfil' => ['required', Rule::in(['TECNICO', 'OFICINA'])],
            'email' => 'required|email|unique:usuarios,email',
            'codigo_pais_telefone' => 'required|string|max:5',
            'numero_telefone' => 'required|string|max:15',
            'telefone_titular' => 'required|string|max:120',
            'iso_pais_telefone' => 'required|string|max:2',
            'senha' => 'required|string|min:6',
            'confirmar_senha' => 'required|string|min:6|same:senha',
            'nome_completo' => 'required_if:perfil,TECNICO|nullable|string|max:255',
            'apelido' => 'nullable|string|max:100',
            'nome_fantasia' => 'required_if:perfil,OFICINA|nullable|string|max:255',
            'nome_responsavel' => 'required_if:perfil,OFICINA|nullable|string|max:255',
            'razao_social' => 'nullable|string|max:255',
            'documento' => 'nullable|string|max:30',
            'telefone_secundario' => 'nullable|string|max:15',
            'codigo_pais_telefone_secundario' => 'nullable|string|max:5',
            'iso_pais_telefone_secundario' => 'nullable|string|max:2',
            'telefone_secundario_titular' => 'nullable|string|max:120',
            'rua' => 'nullable|string|max:255', 'numero' => 'nullable|string|max:10',
            'complemento' => 'nullable|string|max:255', 'cidade' => 'nullable|string|max:255',
            'estado' => 'nullable|string|max:100', 'cep' => 'nullable|string|max:20', 'pais' => 'nullable|string|max:255',
            'nome_fantasia_empresa' => 'nullable|string|max:255', 'razao_social_empresa' => 'nullable|string|max:255',
            'cnpj_empresa' => 'nullable|string|max:30', 'endereco_empresa' => 'nullable|string|max:500',
            'banco_nome' => 'nullable|string|max:180', 'banco_iban' => 'nullable|string|max:80',
            'banco_swift' => 'nullable|string|max:40', 'banco_endereco' => 'nullable|string|max:255',
            'prazo_pagamento' => 'nullable|string|max:100',
        ];
    }
}
