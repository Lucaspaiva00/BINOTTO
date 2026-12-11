<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tecnico_documentos', function (Blueprint $table) {
            $table->boolean('visivel_app')->default(true);
        });
    }

    public function down(): void
    {
        Schema::table('tecnico_documentos', function (Blueprint $table) {
            $table->dropColumn('visivel_app');
        });
    }
};
