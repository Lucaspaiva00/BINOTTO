<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('pericias', function (Blueprint $table) {
            $table->json('precos_informados')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('pericias', function (Blueprint $table) {
            $table->dropColumn('precos_informados');
        });
    }
};
