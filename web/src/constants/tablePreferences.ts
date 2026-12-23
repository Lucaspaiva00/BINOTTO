export const PERICIA_COLUMNS = { date: "Data", workshop: "Oficina", inspector: "Perito", city: "Cidade", country: "País", value: "Preço", brand: "Marca", model: "Modelo", plate: "Placa", chassis: "Chassi", disassembly: "Desmontagem", notes: "Observação" };
export const FINANCE_COLUMNS = { date: "Data", workshop: "Cliente", city: "Cidade", country: "País", value: "Valor", vat: "IVA", accounting: "Contabilidade", total: "Valor total", model: "Modelo", plate: "Placa", chassis: "Chassi" };
export const PAYABLE_COLUMNS = { date: "Data", number: "Número", workshop: "Técnico", city: "Cidade", country: "País", value: "Valor", vat: "IVA", accounting: "Contabilidade" };

export function getTableColumns<T extends string>(key: string, labels: Partial<Record<T, string>>) {
  const defaults = Object.keys(labels) as T[];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (key === INVOICE_STORAGE && saved === null) {
      const previous = JSON.parse(localStorage.getItem("binotto-invoice-columns") ?? "null");
      if (Array.isArray(previous)) {
        const migrated = previous.flatMap(id => id === "value" ? ["value", "vat"] : [id]);
        return [...new Set(migrated.filter((id): id is T => defaults.includes(id)))];
      }
    }
    return Array.isArray(saved) ? [...new Set(saved.filter((id): id is T => defaults.includes(id)))] : defaults;
  } catch {
    return defaults;
  }
}

export const INVOICE_COLUMNS = {
  date: "Data", number: "Nº da fatura", value: "Valor", vat: "IVA", technician: "Técnico",
  company: "Empresa", country: "País da fatura", accounting: "Contabilidade",
};
export const INVOICE_STORAGE = "binotto-invoice-columns-v2";

// Display value and IVA together while preserving each independent preference.
export function groupValueVat<T extends string>(visible: T[]) {
  const combineVat = visible.some(id => id === "value") && visible.some(id => id === "vat");
  return { columns: visible.filter(id => !combineVat || id !== "vat"), combineVat };
}
