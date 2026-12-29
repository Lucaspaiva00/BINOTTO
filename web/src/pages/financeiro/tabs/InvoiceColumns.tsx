import type { Dispatch, SetStateAction } from "react";
import { CircleDollarSign, Send, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TableCell, TableHead } from "@/components/ui/table";
import { INVOICE_COLUMNS } from "@/constants/tablePreferences";
import type { Payable, Receivable } from "@/types/finance";
import { amount } from "./InvoiceFooter";
import { formatDate } from "@/utils/date";
import { InvoiceAttachment } from "./InvoiceAttachment";

export function SelectPage({ items, selected, setSelected }: {
  items: { id: number }[];
  selected: number[];
  setSelected: Dispatch<SetStateAction<number[]>>;
}) {
  const ids = items.map(item => item.id);
  const count = ids.filter(id => selected.includes(id)).length;
  return <TableHead>
    <input type="checkbox" aria-label="Selecionar todos os lançamentos visíveis"
      ref={node => { if (node) node.indeterminate = count > 0 && count < ids.length; }}
      disabled={!ids.length} checked={ids.length > 0 && count === ids.length}
      onChange={event => {
        const checked = event.target.checked;
        setSelected(old => checked ? [...new Set([...old, ...ids])] : old.filter(id => !ids.includes(id)));
      }} />
  </TableHead>;
}

const fixed = "sticky z-10 w-[50px] min-w-[50px] max-w-[50px] border-l bg-card text-center px-0!";
const statuses = [
  { label: "Enviada", Icon: Send, position: "right-[100px]" },
  { label: "Recebida", Icon: CircleDollarSign, position: "right-[50px]" },
  { label: "Paga", Icon: Users, position: "right-0" },
];

export function StatusHeaders() {
  return <>{statuses.map(({ label, Icon, position }) =>
    <TableHead key={label} className={fixed + " " + position}>
      <span role="img" title={label} aria-label={label}><Icon className="mx-auto size-5" /></span>
    </TableHead>)}</>;
}

export function IncomingStatus({ record }: { record: Payable }) {
  const paid = record.status === "pago" || (record.amountDue > 0 && record.amountPaid >= record.amountDue);
  const received = record.invoiceAttachment;
  const values = [null, received ? "Documento recebido" : null,
    paid ? "Pagamento integral" : record.amountPaid > 0 ? "Pagamento parcial" : null];
  return <>{statuses.map(({ label, position }, index) =>
    <TableCell key={label} className={fixed + " " + position}>
      {values[index] ? <span title={values[index]} role="img" aria-label={values[index]}
        className={values[index] === "Pagamento parcial" ? "text-amber-500" : "text-emerald-500"}>●</span>
        : <span title={label + " sem confirmação"}>—</span>}
    </TableCell>)}</>;
}

export function InvoiceData({ record, columns, combineVat = false, onOpen }: {
  record: Payable | Receivable;
  columns: (keyof typeof INVOICE_COLUMNS)[];
  combineVat?: boolean;
  onOpen?: () => void;
}) {
  const incoming = "amountDue" in record;
  const formatCurrency = (value: number) => amount(record.currency || "EUR", Math.round(value * 100));
  const values = {
    date: formatDate(record.issueDate ?? record.serviceDate ?? record.launchDate ?? record.dueDate),
    number: record.invoiceAttachment
      ? <InvoiceAttachment kind={incoming ? "pagar" : "receber"} id={record.id} attached label={record.invoiceNumber || "Anexo"} />
      : record.invoiceNumber && onOpen ? <Button variant="link" size="sm" onClick={onOpen}>{record.invoiceNumber}</Button> : record.invoiceNumber,
    value: formatCurrency(incoming ? record.amountDue : record.serviceAmount),
    vat: record.vat == null ? "—" : formatCurrency(record.vat),
    technician: record.technician || (incoming && record.supplier),
    company: record.workshop || (!incoming && record.client),
    country: record.country,
    accounting: record.accounting,
  };
  return <>{columns.map(id => <TableCell key={id}>{id === "value" && combineVat ? <>
    <span className="block tabular-nums">{values.value}</span>
    <span className="block text-xs text-muted-foreground tabular-nums">IVA: {values.vat}</span>
  </> : values[id] || "—"}</TableCell>)}</>;
}
