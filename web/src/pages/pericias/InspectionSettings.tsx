import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/services/api/client";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";

type Field = "valor_basica" | "coeficiente_eur";
type Values = Record<Field, number | null>;
const fields: { key: Field; tab: string; label: string }[] = [
  { key: "valor_basica", tab: "Básica", label: "Valor padrão da perícia (€)" },
  { key: "coeficiente_eur", tab: "Assicurativa", label: "Coeficiente por amassado (€)" },
];

export function InspectionSettings({ userId }: { userId?: number }) {
  const endpoint = userId ? `/usuarios/${userId}/configuracoes-pericia` : "/configuracoes/pericias";
  const [values, setValues] = useState<Record<Field, string> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api.get<{ data: Values }>(endpoint).then(({ data }) => {
      if (active) setValues({ valor_basica: String(data.data.valor_basica ?? ""), coeficiente_eur: String(data.data.coeficiente_eur ?? "") });
    }).catch(error => { if (active) toast.error(getApiErrorMessage(error)); });
    return () => { active = false; };
  }, [endpoint]);

  async function save(key: Field, value: string) {
    setBusy(true);
    try {
      await api.put(endpoint, { [key]: value === "" ? null : Number(value) });
      toast.success("Configuração de perícia salva.");
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-3 rounded-xl border p-4">
    <h2 className="font-semibold">Configurações de perícia</h2>
    {userId && <p className="text-sm text-muted-foreground">Deixe em branco para usar a configuração padrão.</p>}
    <Tabs defaultValue="valor_basica">
      <TabsList>{fields.map(({ key, tab }) => <TabsTrigger key={key} value={key}>{tab}</TabsTrigger>)}</TabsList>
      {fields.map(({ key, label }) => <TabsContent key={key} value={key}>
        <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); if (values) void save(key, values[key]); }}>
          <div className="space-y-2"><Label htmlFor={key}>{label}</Label>
            <Input id={key} type="number" min="0" max="1000000" step="0.01" className="text-right tabular-nums" required={!userId && key === "coeficiente_eur"}
              disabled={!values || busy} value={values?.[key] ?? ""} onChange={event => { if (values) setValues({ ...values, [key]: event.target.value }); }} />
          </div>
          <Button type="submit" disabled={!values || busy}>Salvar</Button>
        </form>
      </TabsContent>)}
    </Tabs>
  </section>;
}
