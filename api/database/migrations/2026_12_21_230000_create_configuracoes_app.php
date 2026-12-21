<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('configuracoes_app', function (Blueprint $table) {
            $table->foreignId('usuario_id')->constrained('usuarios')->cascadeOnDelete();
            $table->string('perfil', 16);
            $table->json('opcoes');
            $table->timestamps();
            $table->primary(['usuario_id', 'perfil']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('configuracoes_app');
    }
};
