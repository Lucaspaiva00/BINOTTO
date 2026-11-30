<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('oficinas', function (Blueprint $table) {
            $table->decimal('preco_reparacao', 12, 2)->nullable();
            $table->decimal('aw_reparacao', 12, 2)->nullable();
            $table->decimal('preco_tecnico_reparacao', 12, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('oficinas', function (Blueprint $table) {
            $table->dropColumn(['preco_reparacao', 'aw_reparacao', 'preco_tecnico_reparacao']);
        });
    }
};
