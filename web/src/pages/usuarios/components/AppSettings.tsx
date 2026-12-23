import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { api } from "@/services/api/client";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";

type Flags = Record<string, boolean>;
type Settings = { dashboard: Flags } | { resumo: Flags; precos: Flags; todas_oficinas: boolean; oficinas: number[] };
type Client = { id: number; name: string | null };
const summary = {
  amassados: "Número de amassados", menor_25: "< 25", de_25_a_50: "25–50", maior_50: "> 50",
  cola: "Cola", aluminio: "Alumínio", pintura: "Pintura", porcentagem: "Porcentagem", ut: "UT", valor_peca: "Valor da peça",
};
const prices = { oficina: "Preço da oficina", tecnico: "Preço para o técnico", tecnico_sugestao: "Sugestão do técnico" };

function Toggle({ label, checked, update }: { label: string; checked: boolean; update: (value: boolean) => void }) {
  return <label className="flex items-center justify-between gap-3 py-2 text-sm">
    {label}<Switch aria-label={label} checked={checked} onCheckedChange={update} />
  </label>;
}

export default function AppSettings({ userId, technician }: { userId: number; technician: boolean }) {
  const endpoint = `/usuarios/${userId}/configuracoes-app`;
  const [settings, setSettings] = useState<Settings>();
  const [saved, setSaved] = useState<Settings>();
  const [clients, setClients] = useState<Client[]>([]);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setFailure("");
    Promise.all([
      api.get<{ data: Settings }>(endpoint),
      technician ? api.get<{ data: Client[] }>("/usuarios/selecao", { params: { tipo: "OFICINA", somente_ativos: true } }) : null,
    ]).then(([response, list]) => {
      if (!active) return;
      setClients(list?.data.data ?? []);
      setSettings(response.data.data);
      setSaved(response.data.data);
    }).catch(error => { if (active) setFailure(getApiErrorMessage(error)); });
    return () => { active = false; };
  }, [endpoint, technician, retry]);

  async function save() {
    if (!settings || busy) return;
    setBusy(true);
    try {
      const response = await api.put<{ data: Settings }>(endpoint, settings);
      setSettings(response.data.data);
      setSaved(response.data.data);
      toast.success("Configurações do aplicativo salvas.");
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (failure) return <div role="alert">{failure} <Button variant="outline" onClick={() => setRetry(retry + 1)}>Tentar novamente</Button></div>;
  if (!settings) return <p role="status">Carregando configurações do aplicativo…</p>;
  const visible = clients.filter(client => `${client.name ?? ""} #${client.id}`.toLowerCase().includes(filter.toLowerCase().trim()));
  const selectedCount = "oficinas" in settings ? clients.filter(client => settings.oficinas.includes(client.id)).length : 0;
  const dirty = JSON.stringify(saved) !== JSON.stringify(settings);
  return <fieldset disabled={busy} className="min-w-0 space-y-4 rounded-xl border p-4">
    <legend className="px-2 font-semibold">Aplicativo</legend>
    {"dashboard" in settings ? <section>
      <h2 className="font-semibold">Dashboard</h2>
      <p className="text-sm text-muted-foreground">Escolha os botões de contato exibidos para este cliente.</p>
      <div className="grid gap-x-8 sm:grid-cols-2">
        {Object.entries({ whatsapp: "WhatsApp", telefone: "Telefone" }).map(([id, label]) =>
          <Toggle key={id} label={label} checked={settings.dashboard[id]}
            update={value => setSettings({ dashboard: { ...settings.dashboard, [id]: value } })} />)}
      </div>
    </section> : <>
      <div className="grid items-stretch gap-4 lg:grid-cols-2">
      <section className="min-w-0 space-y-2 rounded-lg border p-4">
        <h2 className="font-semibold">Clientes autorizados</h2>
        <Toggle label="Acesso a todas as oficinas" checked={settings.todas_oficinas}
          update={value => setSettings({ ...settings, todas_oficinas: value })} />
        {settings.todas_oficinas ? <p className="text-sm text-muted-foreground">Inclui novas oficinas. Desative para escolher clientes específicos.</p> : <>
          <Input type="search" placeholder="Buscar por cliente ou código" aria-label="Buscar cliente" value={filter} onChange={e => setFilter(e.target.value)} />
          <p aria-live="polite" className="text-sm">{selectedCount ? selectedCount + " de " + clients.length + " oficinas selecionadas" : "Sem seleção, o técnico ficará sem acesso a oficinas."}</p>
          <div className="grid max-h-48 overflow-y-auto rounded-lg border p-2">
            {visible.map(client => <label key={client.id} className="flex cursor-pointer items-center gap-2 rounded p-2 text-sm hover:bg-muted">
              <input type="checkbox" checked={settings.oficinas.includes(client.id)}
                onChange={e => setSettings({ ...settings, oficinas: e.target.checked ? [...settings.oficinas, client.id] : settings.oficinas.filter(id => id !== client.id) })} />
              {client.name || "Cliente"} · #{client.id}
            </label>)}
            {!visible.length && <p className="p-2 text-sm">Nenhum cliente encontrado.</p>}
          </div>
        </>}
      </section>
      <section className="min-w-0 rounded-lg border p-4">
        <h2 className="font-semibold">Resumo</h2>
        <p className="text-sm text-muted-foreground">Campos visíveis para o técnico na perícia.</p>
        <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {Object.entries(summary).map(([id, label]) => <Toggle key={id} label={label} checked={settings.resumo[id]}
            update={value => setSettings({ ...settings, resumo: { ...settings.resumo, [id]: value } })} />)}
        </div>
      </section>
      </div>
      <section className="border-t pt-4">
        <h2 className="font-semibold">Precificação</h2>
        <p className="text-sm text-muted-foreground">Os valores também precisam estar liberados no serviço.</p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {Object.entries({ carro: "Reparação", desmontagem: "Desmontagem" }).map(([item, name]) =>
            <fieldset key={item} className="rounded-lg border px-4 pb-2">
              <legend className="px-1 text-sm font-semibold">{name}</legend>
              {Object.entries(prices).map(([prefix, label]) => {
                const key = prefix + "_" + item;
                return <Toggle key={key} label={label} checked={settings.precos[key]}
                  update={value => setSettings({ ...settings, precos: { ...settings.precos, [key]: value } })} />;
              })}
            </fieldset>)}
        </div>
      </section>
    </>}
    <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
      {dirty && <Button type="button" variant="ghost" onClick={() => setSettings(saved)}>Desfazer</Button>}
      <Button type="button" disabled={!dirty || busy} onClick={save}>{busy ? "Salvando…" : "Salvar configurações do app"}</Button>
    </div>
  </fieldset>;
}
