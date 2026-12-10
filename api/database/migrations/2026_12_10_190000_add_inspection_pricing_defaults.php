<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('configuracoes_pericia', function (Blueprint $table) {
            $table->decimal('valor_basica', 12, 2)->nullable();
        });
        Schema::table('usuarios', function (Blueprint $table) {
            $table->decimal('pericia_valor_basica', 12, 2)->nullable();
            $table->decimal('pericia_coeficiente_eur', 12, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('configuracoes_pericia', fn (Blueprint $table) => $table->dropColumn('valor_basica'));
        Schema::table('usuarios', fn (Blueprint $table) => $table->dropColumn(['pericia_valor_basica', 'pericia_coeficiente_eur']));
    }
};
