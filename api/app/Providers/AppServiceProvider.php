<?php

namespace App\Providers;

use Illuminate\Routing\UrlGenerator;
use App\Models\Pericia;
use App\Models\Servico;
use App\Observers\ServicoStatusObserver;
use App\Observers\PericiaStatusObserver;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(UrlGenerator $url): void
    {
        // A restrição é resolvida por requisição, apenas nas rotas do técnico.
        foreach ([\App\Models\Oficina::class => 'id', Servico::class => 'oficina_id', Pericia::class => 'oficina_id'] as $model => $column) {
            $model::addGlobalScope('oficinas_tecnico', static function ($query) use ($column) {
                $ids = request()->attributes->get('oficinas_tecnico');
                if (is_array($ids)) {
                    $query->whereIn($query->getModel()->qualifyColumn($column), $ids);
                }
            });
        }
        Servico::observe(ServicoStatusObserver::class);
        Pericia::observe(PericiaStatusObserver::class);
        if (in_array(env('APP_ENV'), ['production', 'homolog'], true)) {
            $url->forceScheme('https');
        }
    }
}
