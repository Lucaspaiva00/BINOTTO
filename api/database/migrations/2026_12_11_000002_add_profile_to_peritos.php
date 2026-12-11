<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('peritos', fn (Blueprint $table) => $table->json('perfil')->nullable());
    }

    public function down(): void
    {
        Schema::table('peritos', fn (Blueprint $table) => $table->dropColumn('perfil'));
    }
};
