import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { payableService } from "@/services/payableService";
import { receivableService } from "@/services/receivableService";
import type { Payable, Receivable } from "@/types/finance";
import { formatCurrency } from "@/utils/currency";
import { formatDate } from "@/utils/date";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";

const columns = ["Data", "Nº da fatura", "Valor / IVA", "Técnico", "Empresa", "País da fatura", "Contabilidade"];
const dash = "—";

export function InvoiceSettingsTable() {
  const [kind, setKind] = useState<"entrada" | "saida">("entrada");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [records, setRecords] = useState<(Payable | Receivable)[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const service = kind === "entrada" ? payableService : receivableService;
    service.list({ page, per_page: 20, somente_faturas: true }).then((result) => {
      if (!active) return;
      setRecords(result.data);
      setLastPage(result.meta.last_page);
    }).catch((cause) => {
      if (active) setError(getApiErrorMessage(cause));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [kind, page]);

  return <div className="space-y-4">
    <div className="flex gap-2" role="group" aria-label="Tipo de fatura">
      {(["entrada", "saida"] as const).map((value) =>
        <Button key={value} type="button" variant={kind === value ? "default" : "outline"}
          aria-pressed={kind === value} onClick={() => { setKind(value); setPage(1); }}>
          {value === "entrada" ? "Entrada" : "Saída"}
        </Button>,
      )}
    </div>
    <Table>
      <TableHeader><TableRow>{columns.map((column) => <TableHead key={column}>{column}</TableHead>)}</TableRow></TableHeader>
      <TableBody>
        {loading || error || records.length === 0 ? <TableRow>
          <TableCell colSpan={columns.length} className="py-8 text-center">
            {loading ? <Spinner className="mx-auto size-5" /> : error ? <span role="alert">{error}</span> : "Nenhuma fatura encontrada."}
          </TableCell>
        </TableRow> : records.map((record) => {
          const payable = "amountDue" in record;
          const value = payable ? record.amountDue : record.serviceAmount;
          return <TableRow key={record.id}>
            <TableCell>{formatDate(record.issueDate ?? record.serviceDate ?? record.launchDate)}</TableCell>
            <TableCell>{record.invoiceNumber || dash}</TableCell>
            <TableCell className="whitespace-nowrap tabular-nums">{formatCurrency(value)} / {record.vat == null ? dash : formatCurrency(record.vat)}</TableCell>
            <TableCell>{record.technician || (payable ? record.supplier : null) || dash}</TableCell>
            <TableCell>{record.workshop || (payable ? null : record.client) || dash}</TableCell>
            <TableCell>{record.country || dash}</TableCell>
            <TableCell>{record.accounting || dash}</TableCell>
          </TableRow>;
        })}
      </TableBody>
    </Table>
    {!error && lastPage > 1 && <div className="flex flex-wrap items-center justify-end gap-3">
      <Button type="button" variant="outline" disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>Anterior</Button>
      <span className="text-sm">Página {page} de {lastPage}</span>
      <Button type="button" variant="outline" disabled={loading || page >= lastPage} onClick={() => setPage(page + 1)}>Próxima</Button>
    </div>}
  </div>;
}
