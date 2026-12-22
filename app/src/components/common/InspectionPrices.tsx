import React from "react";
import { Text, View } from "react-native";
import { colors } from "@/theme/colors";
import { Input } from "./Input";
import { formatCurrencyInput, parseCurrencyInput } from "@/utils/currency";

const groups = [
  ["carro", "Reparação"],
  ["desmontagem", "Desmontagem"],
] as const;
const labels = [
  ["oficina", "Preço da oficina"],
  ["tecnico", "Preço para o técnico"],
  ["tecnico_sugestao", "Sugestão do técnico"],
] as const;

type Flags = Record<string, boolean> | undefined;
type Values = Record<string, string>;
export function priceFields(flags: Flags, group: string) {
  return labels.map(([prefix, label]) => ({ key: prefix + "_" + group, label }))
    .filter(({ key }) => flags?.[key] === true);
}

export function appendPrices(form: FormData, flags: Flags, values: Values, complete: boolean) {
  for (const [group] of groups) {
    for (const { key } of priceFields(flags, group)) {
      if (!values[key]) continue;
      const amount = (Number(values[key]) / 100).toFixed(2);
      form.append("precos_informados[" + key + "]", amount);
      // Preserve the two original fields used by earlier app versions.
      if (complete && key === "oficina_carro") form.append("valor_pericia", amount);
      if (!complete && key === "tecnico_sugestao_carro") form.append("preco_sugerido", amount);
    }
  }
}

export function pricesFromInspection(inspection: any): Values {
  const amounts = {
    oficina_carro: inspection.valor_pericia,
    oficina_desmontagem: inspection.valor_desmontagem,
    tecnico_sugestao_carro: inspection.preco_sugerido,
    ...inspection.precos_informados,
  };
  return Object.fromEntries(Object.entries(amounts).filter(([, n]) => n != null)
    .map(([key, n]) => [key, String(Math.round(Number(n) * 100))]));
}

export function InspectionPrices({ flags, values, onChange, locale, editable = true }: {
  flags: Flags; values: Values; onChange: (next: Values) => void; locale: string; editable?: boolean;
}) {
  return <>{groups.map(([group, title]) => {
    const fields = priceFields(flags, group);
    if (!fields.length) return null;
    return <View key={group} style={{ backgroundColor: colors.backgroundSurface, padding: 16, borderRadius: 14, gap: 12 }}>
      <Text style={{ color: colors.primary, fontWeight: "700", fontSize: 17 }}>{title}</Text>
      {fields.map(({ key, label }) => <View key={key} style={{ gap: 6 }}>
        <Text style={{ color: colors.white }}>{label} (€)</Text>
        <Input editable={editable} keyboardType="numeric" placeholder={editable ? "0,00" : "Não informado"}
          value={values[key] ? formatCurrencyInput(values[key], locale) : ""}
          onChangeText={text => onChange({ ...values, [key]: parseCurrencyInput(text) })} />
      </View>)}
    </View>;
  })}</>;
}
