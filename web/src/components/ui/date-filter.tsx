import { DateInput } from "./date-input";

export function DateFilter({ filters, start = "data_inicial", end = "data_final" }: {
  filters: Partial<Record<string, string>>;
  start?: string;
  end?: string;
}) {
  return <div className="space-y-2">
    {(["asc", "desc"] as const).map(order =>
      <label key={order} className="flex cursor-pointer items-center gap-2 rounded p-1 hover:bg-muted">
        <input type="radio" name="ordem_data" value={order} defaultChecked={filters.ordem_data === order} />
        {order === "asc" ? "Crescente" : "Decrescente"}
      </label>
    )}
    <DateInput name={start} aria-label="Data inicial" defaultValue={filters[start]} />
    <DateInput name={end} aria-label="Data final" defaultValue={filters[end]} />
  </div>;
}
