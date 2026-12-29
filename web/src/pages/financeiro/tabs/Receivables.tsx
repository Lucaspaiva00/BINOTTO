import { FilterSearch, FilterSelect } from "@/components/ui/filter-search";
import { InvoiceFooter, useSelection, eligible } from "./InvoiceFooter";
import type { InvoiceTotals } from "@/types/finance";
import { useListFilters } from "@/hooks/useListState";
import { SelectPage, StatusHeaders, InvoiceData } from "./InvoiceColumns";
import { INVOICE_COLUMNS, INVOICE_STORAGE, groupValueVat } from "@/constants/tablePreferences";
import { DateFilter } from "@/components/ui/date-filter";
import { useNavigate } from "react-router-dom";
import { FINANCE_COLUMNS, getTableColumns } from "@/constants/tablePreferences";
import { ColumnFilter } from "@/components/ui/column-filter";
import type { ReactNode } from "react";
import { InvoiceAttachment } from "./InvoiceAttachment";
import { FinanceRecordDetails } from "./FinanceRecordDetails";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2, MessageCircle, Mail, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateInput } from "@/components/ui/date-input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { receivableService } from "@/services/receivableService";
import { userService } from "@/services/userService";
import type { Receivable, ReceivablePayload, FinanceOrigin, FinanceStatus, FinanceInstallment } from "@/types/finance";
import type { UserSelectionItem } from "@/types/user";
import { RECEIVABLE_CATEGORIES, PAYMENT_METHODS } from "@/constants/finance";
import { formatCurrency } from "@/utils/currency";
import { formatDate, todayISO } from "@/utils/date";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import { getApiValidationErrors } from "@/utils/getApiValidationErrors";
import { PAGE_SIZE, shopName } from "./shared";

const dash = <Minus aria-hidden className="mx-auto size-4 text-muted-foreground" />;

function dot(color: "green" | "yellow" | "red", title: string) {
  const backgrounds = { green: "bg-emerald-500", yellow: "bg-amber-400", red: "bg-red-500" };
  return <span title={title} role="img" aria-label={title} className={`mx-auto block size-3 rounded-full ${backgrounds[color]}`} />;
}

const frozenInvoiceColumn = "sticky z-10 border-l border-border bg-card";
const invoiceColumnWidth = "right-[150px] w-[100px] min-w-[100px] max-w-[100px] truncate";
const invoiceStatusColumnWidth = "w-[50px] min-w-[50px] max-w-[50px] truncate px-0!";

function invoiceCells(record: Receivable, onOpen: () => void, invoicesOnly: boolean) {
  const installments = record.installments ?? [];
  const receivedAmount = installments.reduce((sum, part) => sum + Number(part.valor_pago ?? 0), 0);
  const received = ["recebido", "pago"].includes(record.status) || record.invoiceStatus === "paga"
    || (record.serviceAmount > 0 && receivedAmount >= record.serviceAmount);
  const partial = !received && receivedAmount > 0;
  const channels = record.invoiceChannels ?? [];
  const payment = record.technicianPayment;
  return <>
    {!invoicesOnly && <TableCell className={`text-center ${frozenInvoiceColumn} ${invoiceColumnWidth}`}>
      {record.invoiceNumber ? record.invoiceAttachment
        ? <InvoiceAttachment kind="receber" id={record.id} attached label={record.invoiceNumber} />
        : <Button variant="link" size="sm" className="max-w-full px-0" title={record.invoiceNumber}
            onClick={onOpen}><span className="truncate">{record.invoiceNumber}</span></Button>
        : dash}
    </TableCell>}
    <TableCell className={`text-center right-[100px] ${frozenInvoiceColumn} ${invoiceStatusColumnWidth}`} title={channels.length ? "Canais de envio" : record.invoiceStatus === "enviada" ? "Enviada" : "Canal de envio não registrado"}>
      {channels.length ? <span className="inline-flex gap-1">
        {channels.includes("whatsapp") && <MessageCircle className="size-4 text-emerald-500" aria-label="WhatsApp" />}
        {channels.includes("email") && <Mail className="size-4 text-sky-500" aria-label="E-mail" />}
      </span> : record.invoiceStatus === "enviada" ? dot("green", "Enviada") : dash}
    </TableCell>
    <TableCell className={`text-center right-[50px] ${frozenInvoiceColumn} ${invoiceStatusColumnWidth}`}>{received ? dot("green", "Recebimento total") : partial ? dot("yellow", "Recebimento parcial") : dash}</TableCell>
    <TableCell className={`text-center right-[0px] ${frozenInvoiceColumn} ${invoiceStatusColumnWidth}`}>{!(received || partial) || !payment ? dash : payment === "total"
      ? dot("green", "Técnicos pagos integralmente") : payment === "parcial"
      ? dot("yellow", "Pagamento parcial aos técnicos") : dot("red", "Pagamento aos técnicos pendente")}</TableCell>
  </>;
}

interface ReceivableForm {
  id?: number;
  origin: FinanceOrigin;
  workshopId: string;
  serviceId: number | null;
  serviceDate: string;
  brand: string;
  vehicleModel: string;
  plate: string;
  chassis: string;
  vehicleReferenceType: "placa" | "chassi";
  technician: string;
  description: string;
  serviceValue: number;
  platformValue: number;
  paidBy: string;
  client: string;
  category: string;
  paymentMethod: string;
  vat: string;
  accounting: string;
  invoice: string;
  invoiceNumber: string;
  invoiceStatus: string;
  installments: FinanceInstallment[];
  settleDate: string;
  notes: string;
  entryDate: string;
  emissionDate: string;
  dueDate: string;
  status: FinanceStatus;
}

function toForm(r: Receivable): ReceivableForm {
  return {
    id: r.id,
    origin: r.origin,
    workshopId: r.workshopId != null ? String(r.workshopId) : "",
    serviceId: r.serviceId,
    serviceDate: r.serviceDate ?? "",
    brand: r.brand ?? "",
    vehicleModel: r.vehicleModel ?? "",
    plate: r.plate ?? "",
    chassis: r.chassis ?? "",
    vehicleReferenceType: r.vehicleReferenceType ?? (r.plate ? "placa" : "chassi"),
    technician: r.technician ?? "",
    description: r.description,
    serviceValue: r.serviceAmount,
    platformValue: r.platformAmount,
    paidBy: r.paidBy ?? "",
    client: r.client ?? "",
    category: r.category ?? "",
    paymentMethod: r.paymentMethod ?? "",
    vat: r.vat == null ? "" : String(r.vat),
    accounting: r.accounting ?? "",
    invoice: r.invoice ?? "",
    invoiceNumber: r.invoiceNumber ?? "",
    invoiceStatus: r.invoiceStatus ?? "",
    installments: r.installments ?? [],
    settleDate: r.receivedDate ?? "",
    notes: r.notes ?? "",
    entryDate: r.launchDate ?? todayISO(),
    emissionDate: r.issueDate ?? "",
    dueDate: r.dueDate,
    status: r.status,
  };
}

export function toPayload(form: ReceivableForm): ReceivablePayload {
  const base = {
    origem: form.origin,
    servico_id: form.serviceId,
    referencia_veiculo_tipo: form.vehicleReferenceType,
    descricao: form.description,
    data_vencimento: form.dueDate,
    iva: !form.vat ? null : Number(form.vat),
    contabilidade: form.accounting?.trim() || null,
    fatura: form.invoice || null,
    numero_fatura: form.invoiceNumber || null,
    status_fatura: form.invoiceStatus || null,
    parcelas: form.installments,
    data_emissao: form.emissionDate || null,
    data_recebimento: form.settleDate || null,
    status: form.status,
  };

  if (form.origin === "avulsa") {
    return {
      ...base,
      valor_servico: form.serviceValue,
      valor_plataforma: form.serviceValue,
      cliente: form.client || null,
      categoria: form.category || null,
      forma_pagamento: form.paymentMethod || null,
      data_emissao: form.emissionDate || null,
      data_recebimento: form.settleDate || null,
      observacoes: form.notes || null,
    };
  }

  return {
    ...base,
    oficina_id: form.workshopId ? Number(form.workshopId) : null,
    valor_servico: form.serviceValue,
    valor_plataforma: form.platformValue,
    quem_pagou: form.paidBy || null,
    data_lancamento: form.entryDate,
  };
}

const FIELD_MAP: Record<string, string> = {
  origem: "origin",
  oficina_id: "workshopId",
  servico_id: "serviceId",
  referencia_veiculo_tipo: "vehicleReferenceType",
  descricao: "description",
  valor_servico: "serviceValue",
  valor_plataforma: "platformValue",
  quem_pagou: "paidBy",
  cliente: "client",
  categoria: "category",
  forma_pagamento: "paymentMethod",
  fatura: "invoice",
  numero_fatura: "invoiceNumber",
  status_fatura: "invoiceStatus",
  parcelas: "installments",
  data_emissao: "emissionDate",
  data_recebimento: "settleDate",
  observacoes: "notes",
  data_lancamento: "entryDate",
  data_vencimento: "dueDate",
  status: "status",
};

export function Receivables({ invoicesOnly = false }: { invoicesOnly?: boolean } = {}) {
  const [invoiceVisibleColumns] = useState(() => getTableColumns(INVOICE_STORAGE, INVOICE_COLUMNS));
  const { columns: invoiceColumns, combineVat: invoiceShowVat } = groupValueVat(invoiceVisibleColumns);
  const [totals, setTotals] = useState<InvoiceTotals>({});
  const navigate = useNavigate();
  const [visibleColumns] = useState(() => getTableColumns("binotto-finance-columns", FINANCE_COLUMNS));
  const showValue = visibleColumns.includes("value");
  const showVat = visibleColumns.includes("vat");
  const columns = visibleColumns.filter(id => id !== "vat" || !showValue);
  const { filters, setFilters, page, setPage } = useListFilters<Record<string, string>>(invoicesOnly ? "faturas:saida" : "financeiro:receber");

  const [items, setItems] = useState<Receivable[]>([]);
  const { selection, selectedIds, setSelectedIds } = useSelection(items);
  const [summary, setSummary] = useState({ balance: 0, overdue: 0, open_invoices: 0 });
  const [loading, setLoading] = useState(true);
  const [lastPage, setLastPage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);

  const [workshops, setWorkshops] = useState<UserSelectionItem[]>([]);

  const [viewing, setViewing] = useState<Receivable | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ReceivableForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadOptions() {
      try {
        const shops = await userService.listForSelection("OFICINA");
        if (cancelled) return;

        setWorkshops(shops);
      } catch (error) {
        if (!cancelled) toast.error(getApiErrorMessage(error));
      }
    }

    loadOptions();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadItems() {
      setLoading(true);

      try {
        const response = await receivableService.list({
          page,
          somente_faturas: invoicesOnly || undefined,
          painel_faturas: invoicesOnly || undefined,
          per_page: PAGE_SIZE,
          ...filters,
          oficina_id: filters.oficina_id ? Number(filters.oficina_id) : undefined,
        });
        if (cancelled) return;

        setItems(response.data);
        setTotals(response.invoiceTotals ?? {});
        setLastPage(response.meta.last_page);
        setSummary(response.summary);
      } catch (error) {
        if (!cancelled) toast.error(getApiErrorMessage(error));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadItems();

    return () => {
      cancelled = true;
    };
  }, [page, filters, reloadToken, invoicesOnly]);

  function openEdit(item: Receivable) {
    setErrors({});
    setEditing(toForm(item));
    setDialogOpen(true);
  }

  async function save() {
    if (!editing) return;

    setSaving(true);
    setErrors({});

    try {
      if (editing.installments.length) {
        const total = editing.installments.reduce((sum, p) => sum + Number(p.valor), 0);
        if (Math.abs(total - editing.serviceValue) > 0.01 || editing.installments.some(p => !p.vencimento || p.valor <= 0 || (p.valor_pago ?? 0) > p.valor || ((p.valor_pago ?? 0) > 0 && !p.data_pagamento))) {
          setErrors({ installments: "Confira valores, vencimentos e datas de pagamento. A soma deve corresponder ao valor a receber." });
          setSaving(false);
          return;
        }
      }
      const payload = toPayload(editing);

      if (editing.id) {
        await receivableService.update(editing.id, payload);
        toast.success("Lançamento atualizado.");
      } else {
        await receivableService.create(payload);
        toast.success("Lançamento criado.");
      }

      setDialogOpen(false);
      setReloadToken((n) => n + 1);
    } catch (error) {
      const validationErrors = getApiValidationErrors(error);

      if (validationErrors) {
        const mapped: Record<string, string> = {};
        for (const [field, message] of Object.entries(validationErrors)) {
          mapped[FIELD_MAP[field] ?? field] = message;
        }
        setErrors(mapped);
      } else {
        toast.error(getApiErrorMessage(error));
      }
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: number, deleteService = false) {
    try {
      const { message } = await receivableService.remove(id, deleteService);
      toast.success(message);
      setViewing(null);
      setReloadToken((n) => n + 1);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  function filter(label: string, keys: string[], fields: ReactNode) {
    return <ColumnFilter label={label} active={keys.some(key => Boolean(filters[key]))} onApply={data => {
      const next = { ...filters };
      for (const key of keys) {
        const value = String(data?.get(key) ?? "").trim();
        if (value) next[key] = value;
        else delete next[key];
      }
      if (next.servico_de && next.servico_ate && next.servico_de > next.servico_ate) return "Confira o intervalo de datas.";
      if (next.valor_de && next.valor_ate && Number(next.valor_de) > Number(next.valor_ate)) return "Confira o intervalo de valores.";
      if (next.total_de && next.total_ate && Number(next.total_de) > Number(next.total_ate)) return "Confira o intervalo do valor total.";
      setPage(1);
      setSelectedIds([]);
      setFilters(next);
    }}>{fields}</ColumnFilter>;
  }

  function textFilter(label: string, key: string) {
    return filter(label, [key], <FilterSearch label={label} name={key} initial={filters[key]} load={async query => {
      const res = await receivableService.list({ ...filters, [key]:query || undefined, page:1, per_page:50, somente_faturas:invoicesOnly || undefined, painel_faturas:invoicesOnly || undefined, oficina_id:filters.oficina_id ? Number(filters.oficina_id) : undefined });
      return res.data.map(r => ({numero_fatura:r.invoiceNumber, fatura:r.invoiceNumber||r.invoice, cidade:r.city, pais:r.country, contabilidade:r.accounting, empresa:r.workshop, tecnico:r.technician,veiculo:r.vehicleModel, placa:r.plate, chassi:r.chassis} as Record<string,string|null|undefined>)[key]);
    }} />);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Indicadores calculados sobre todos os lançamentos que correspondem aos filtros ativos.</p></div>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          { label: "Saldo a receber", value: formatCurrency(summary.balance), tone: "text-amber-500" },
          { label: "Vencido", value: formatCurrency(summary.overdue), tone: "text-red-500" },
          { label: "Faturas em aberto", value: String(summary.open_invoices), tone: "text-foreground" },
        ].map(card => <div key={card.label} className="bg-card border border-border rounded-2xl p-4">
          <p className="text-xs text-muted-foreground">{card.label}</p>
          <p className={`text-xl md:text-2xl font-semibold mt-1 ${card.tone}`}>{card.value}</p>
        </div>)}
      </div>

      <div className="bg-card border border-border rounded-2xl overflow-x-auto">
        <Table className="min-w-max [&_td]:px-2 [&_th]:px-2">
          <TableHeader>
            <TableRow>
              <SelectPage items={loading ? [] : invoicesOnly ? items : items.filter(eligible)} selected={selectedIds} setSelected={setSelectedIds} />
                {invoicesOnly ? <>
                {invoiceColumns.map(id => <TableHead key={id}>
                  {id === "date" ? filter("Data", ["servico_de", "servico_ate", "ordem_data"], <DateFilter filters={filters} start="servico_de" end="servico_ate" />) :
                    id === "number" ? textFilter(INVOICE_COLUMNS.number, "numero_fatura") :
                    id === "country" ? textFilter(INVOICE_COLUMNS.country, "pais") :
                    id === "accounting" ? textFilter(INVOICE_COLUMNS.accounting, "contabilidade") :
                    id === "technician" ? textFilter(INVOICE_COLUMNS.technician, "tecnico") :
                    id === "company" ? textFilter(INVOICE_COLUMNS.company, "empresa") :
                    id === "vat" ? filter(INVOICE_COLUMNS.vat, ["iva"], <Input name="iva" aria-label="IVA" placeholder="IVA" type="number" min="0" step="0.01" defaultValue={filters.iva} />) :
                    filter(invoiceShowVat ? "Valor / IVA" : INVOICE_COLUMNS.value, invoiceShowVat ? ["valor_de", "valor_ate", "iva"] : ["valor_de", "valor_ate"], <>
                      <Input name="valor_de" aria-label="Valor mínimo" placeholder="Valor mínimo" type="number" min="0" step="0.01" defaultValue={filters.valor_de} />
                      <Input name="valor_ate" aria-label="Valor máximo" placeholder="Valor máximo" type="number" min="0" step="0.01" defaultValue={filters.valor_ate} />
                      {invoiceShowVat && <Input name="iva" aria-label="IVA" placeholder="IVA" type="number" min="0" step="0.01" defaultValue={filters.iva} />}
                    </>)}
                </TableHead>)}
              </> : <>
                {columns.map(id => <TableHead key={id} className={id === "value" && showVat ? undefined : "max-w-40 truncate"}>{ {
                  date: filter("Data", ["servico_de", "servico_ate", "ordem_data"], <DateFilter filters={filters} start="servico_de" end="servico_ate" />),
                  city: textFilter("Cidade", "cidade"),
                  country: textFilter("País", "pais"),
                  vat: filter("IVA", ["iva"], <Input type="number" min="0" step="0.01" name="iva" aria-label="IVA" defaultValue={filters.iva} />),
                  accounting: textFilter("Contabilidade", "contabilidade"),
                  total: filter("Valor total", ["total_de", "total_ate"], <>
                    <Input name="total_de" aria-label="Valor total mínimo" type="number" min="0" step="0.01" defaultValue={filters.total_de} />
                    <Input name="total_ate" aria-label="Valor total máximo" type="number" min="0" step="0.01" defaultValue={filters.total_ate} />
                  </>),
                  model: textFilter("Modelo", "veiculo"),
                  plate: textFilter("Placa", "placa"),
                  chassis: textFilter("Chassi", "chassi"),
                  workshop: filter("Cliente", ["oficina_id", "origem"], <>
                <FilterSelect name="oficina_id" label="Oficina" initial={filters.oficina_id} allLabel="Todas as oficinas" options={workshops.map(w=>({value:String(w.id),label:w.name}))} />
                <FilterSelect name="origem" label="Origem" initial={filters.origem} allLabel="Todas as origens" options={[{value:"aplicativo",label:"Aplicativo"},{value:"avulsa",label:"Avulsa"}]} />
              </>),
                  value: filter(showVat ? "Valor a receber / IVA" : "Valor a receber",
                    showVat ? ["valor_de", "valor_ate", "iva"] : ["valor_de", "valor_ate"], <>
                <Input name="valor_de" aria-label="Valor mínimo" type="number" min="0" step="0.01" defaultValue={filters.valor_de} />
                <Input name="valor_ate" aria-label="Valor máximo" type="number" min="0" step="0.01" defaultValue={filters.valor_ate} />
                {showVat && <Input name="iva" aria-label="IVA" placeholder="IVA" type="number" min="0" step="0.01" defaultValue={filters.iva} />}
              </>),
                }[id]}</TableHead>)}
              <TableHead className={`text-center ${frozenInvoiceColumn} ${invoiceColumnWidth}`}>{textFilter("Fatura", "numero_fatura")}</TableHead>
              </>}
              <StatusHeaders />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={invoicesOnly ? invoiceColumns.length + 4 : columns.length + 5} className="text-center py-10">
                  <Spinner className="w-6 h-6 mx-auto" />
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={invoicesOnly ? invoiceColumns.length + 4 : columns.length + 5} className="text-center py-10 text-muted-foreground">
                  Nenhum lançamento.
                </TableCell>
              </TableRow>
            ) : (
              items.map((r) => (
                <TableRow key={r.id} onClick={(e) => { if (!(e.target as HTMLElement).closest("button, a")) { if (r.serviceId) navigate(`/financeiro/servicos/${r.serviceId}`, { state: { fromInvoices: invoicesOnly } }); else setViewing(r); } }} className="cursor-pointer whitespace-nowrap hover:bg-accent/50">
                  <TableCell onClick={(event) => event.stopPropagation()}>
                    <input type="checkbox" aria-label={`Selecionar lançamento ${r.id}`}
                      disabled={!invoicesOnly && !eligible(r)} checked={selectedIds.includes(r.id)} onChange={(event) => {
                        const checked = event.target.checked;
                        setSelectedIds((ids) => checked ? [...ids, r.id] : ids.filter((id) => id !== r.id));
                      }} />
                  </TableCell>
                {invoicesOnly ? <>
                  <InvoiceData record={r} columns={invoiceColumns} combineVat={invoiceShowVat} onOpen={() => setViewing(r)} />

                </> : <>
                  {columns.map(id => {
                  const value = {
                  date: formatDate(r.serviceDate ?? r.issueDate ?? r.launchDate ?? r.dueDate),
                  city: r.city || "—",
                  country: r.country || "—",
                  vat: r.vat == null ? "—" : formatCurrency(r.vat),
                  accounting: r.accounting || "—",
                  workshop: r.origin === "avulsa" ? (r.client ?? "—") : ((r.workshop || shopName(workshops, r.workshopId)).replace(/\s+carro[cç]eria\b/gi, "")),
                  value: formatCurrency(r.serviceAmount),
                  total: formatCurrency(Number(r.serviceAmount) + Number(r.vat ?? 0)),
                  model: r.vehicleModel || "—",
                  plate: r.plate || "—",
                  chassis: r.chassis || "—",
                }[id];
                  if (id === "value" && showVat) {
                    const vat = r.vat == null ? "—" : formatCurrency(r.vat);
                    return <TableCell key={id}>
                      <span className="block tabular-nums">{value}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">IVA: {vat}</span>
                    </TableCell>;
                  }
                  return <TableCell key={id}><span className="block max-w-40 truncate" title={value}>{value}</span></TableCell>;
                })}
                </>}
                {invoiceCells(r, () => setViewing(r), invoicesOnly)}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        {!loading && items.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <p className="text-xs text-muted-foreground">
              Página {page} de {lastPage}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Anterior
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= lastPage}
                onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
              >
                Próxima
              </Button>
            </div>
          </div>
        )}
        <InvoiceFooter invoicesOnly={invoicesOnly} kind="saida" totals={totals} selection={selection} loading={loading}
          clear={() => setSelectedIds([])} onConfirmed={() => setReloadToken(value => value + 1)} />
      </div>

      <FinanceRecordDetails kind="receber" record={viewing} workshops={workshops}
        actions={viewing && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline" aria-label="Excluir lançamento">
                <Trash2 className="mr-2 w-4 h-4 text-destructive" />Excluir
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
                <AlertDialogDescription>
                  Escolha o que deseja excluir. A exclusão é definitiva. O serviço só pode ser excluído se não houver outras movimentações financeiras ou perícias vinculadas.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={() => void remove(viewing.id)}>Excluir lançamento</AlertDialogAction>
                {viewing.serviceId && <AlertDialogAction className="bg-destructive text-destructive-foreground"
                  onClick={() => void remove(viewing.id, true)}>Excluir lançamento e serviço</AlertDialogAction>}
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )} onClose={() => setViewing(null)} onEdit={() => { if (viewing) { openEdit(viewing); setViewing(null); } }} />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Conta a Receber</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 space-y-2">
                <Label>Tipo de lançamento</Label>
                <Select
                  value={editing.origin}
                  onValueChange={(v) =>
                    setEditing({
                      ...editing,
                      origin: v as FinanceOrigin,
                      status: v === "avulsa" ? "em_aberto" : "pendente",
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="aplicativo">Aplicativo</SelectItem>
                    <SelectItem value="avulsa">Avulsa</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {editing.origin === "avulsa" ? (
                <>
                  <div className="space-y-2">
                    <Label>Cliente</Label>
                    <Input value={editing.client} onChange={(e) => setEditing({ ...editing, client: e.target.value })} />
                    {errors.client && <p className="text-xs text-destructive">{errors.client}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Categoria</Label>
                    <Select value={editing.category} onValueChange={(v) => setEditing({ ...editing, category: v })}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecionar" />
                      </SelectTrigger>
                      <SelectContent>
                        {RECEIVABLE_CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.category && <p className="text-xs text-destructive">{errors.category}</p>}
                  </div>
                  <div className="col-span-2 space-y-2">
                    <Label>Descrição</Label>
                    <Input
                      value={editing.description}
                      onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    />
                    {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Valor</Label>
                    <CurrencyInput
                      value={editing.serviceValue}
                      onChange={(value) => setEditing({ ...editing, serviceValue: value })}
                    />
                    {errors.serviceValue && <p className="text-xs text-destructive">{errors.serviceValue}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Forma de recebimento</Label>
                    <Select
                      value={editing.paymentMethod}
                      onValueChange={(v) => setEditing({ ...editing, paymentMethod: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecionar" />
                      </SelectTrigger>
                      <SelectContent>
                        {PAYMENT_METHODS.map((m) => (
                          <SelectItem key={m} value={m}>
                            {m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.paymentMethod && <p className="text-xs text-destructive">{errors.paymentMethod}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Data de emissão</Label>
                    <DateInput
                      value={editing.emissionDate}
                      onChange={(e) => setEditing({ ...editing, emissionDate: e.target.value })}
                    />
                    {errors.emissionDate && <p className="text-xs text-destructive">{errors.emissionDate}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Data de vencimento</Label>
                    <DateInput
                      value={editing.dueDate}
                      onChange={(e) => setEditing({ ...editing, dueDate: e.target.value })}
                    />
                    {errors.dueDate && <p className="text-xs text-destructive">{errors.dueDate}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Data de recebimento</Label>
                    <DateInput
                      value={editing.settleDate}
                      onChange={(e) => setEditing({ ...editing, settleDate: e.target.value })}
                    />
                    {errors.settleDate && <p className="text-xs text-destructive">{errors.settleDate}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Status</Label>
                    <Select
                      value={editing.status}
                      onValueChange={(v) => setEditing({ ...editing, status: v as FinanceStatus })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="em_aberto">Em aberto</SelectItem>
                        <SelectItem value="recebido">Recebido</SelectItem>
                        <SelectItem value="vencido">Vencido</SelectItem>
                        <SelectItem value="cancelado">Cancelado</SelectItem>
                      </SelectContent>
                    </Select>
                    {errors.status && <p className="text-xs text-destructive">{errors.status}</p>}
                  </div>
                  <div className="col-span-2 space-y-2">
                    <Label>Observações</Label>
                    <Textarea
                      value={editing.notes}
                      onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                      rows={3}
                    />
                    {errors.notes && <p className="text-xs text-destructive">{errors.notes}</p>}
                  </div>
                </>
              ) : (
                <>
                  <div className="col-span-2 rounded-xl border bg-muted/30 p-4">
                    <p className="mb-3 text-sm font-semibold">Dados do serviço</p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                      <div><span className="text-muted-foreground">Data</span><p>{editing.serviceDate ? formatDate(editing.serviceDate) : "—"}</p></div>
                      <div><span className="text-muted-foreground">Marca / Modelo</span><p>{[editing.brand, editing.vehicleModel].filter(Boolean).join(" ") || "—"}</p></div>
                      <div><span className="text-muted-foreground">Técnico</span><p>{editing.technician || "—"}</p></div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Referência do veículo</Label>
                    <Select value={editing.vehicleReferenceType} onValueChange={(v) => setEditing({ ...editing, vehicleReferenceType: v as "placa" | "chassi" })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="placa">Placa</SelectItem><SelectItem value="chassi">Chassi</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2"><Label>Referência</Label><Input readOnly value={editing.vehicleReferenceType === "chassi" ? editing.chassis : editing.plate} /></div>
                  <div className="col-span-2 grid gap-3 md:grid-cols-3">
                    <label className="space-y-2"><span>IVA</span><Input type="number" min="0" step="0.01" value={editing.vat} onChange={event => setEditing({ ...editing, vat: event.target.value })} /></label>
                    <label className="space-y-2"><span>Contabilidade</span><Input maxLength={255} value={editing.accounting} onChange={event => setEditing({ ...editing, accounting: event.target.value })} /></label>
                    <div className="space-y-2"><Label>Fatura da oficina</Label><Input value={editing.invoice} onChange={(e) => setEditing({ ...editing, invoice: e.target.value })} /></div>
                    <div className="space-y-2"><Label>Nº da fatura</Label><Input value={editing.invoiceNumber} onChange={(e) => setEditing({ ...editing, invoiceNumber: e.target.value })} /></div>
                    <div className="space-y-2"><Label>Status da fatura</Label><Select value={editing.invoiceStatus || "pendente"} onValueChange={v => setEditing({...editing, invoiceStatus:v})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="pendente">Pendente</SelectItem><SelectItem value="emitida">Emitida</SelectItem><SelectItem value="enviada">Enviada ao cliente</SelectItem><SelectItem value="paga">Paga pelo cliente</SelectItem></SelectContent></Select></div>
                  </div>
                  <div className="space-y-2"><Label>Data de emissão da fatura</Label><DateInput value={editing.emissionDate} onChange={e => setEditing({...editing, emissionDate:e.target.value})}/></div>
                  <div className="col-span-2 space-y-2">
                    <Label>Descrição do serviço</Label>
                    <Input
                      value={editing.description}
                      onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    />
                    {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
                  </div>
                  <div className="col-span-2 space-y-2">
                    <Label>Oficina (quem pagou)</Label>
                    <Select value={editing.workshopId} onValueChange={(v) => setEditing({ ...editing, workshopId: v })}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecionar" />
                      </SelectTrigger>
                      <SelectContent>
                        {workshops.map((w) => (
                          <SelectItem key={w.id} value={String(w.id)}>
                            {w.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.workshopId && <p className="text-xs text-destructive">{errors.workshopId}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Valor do serviço</Label>
                    <CurrencyInput
                      value={editing.serviceValue}
                      onChange={(value) => setEditing({ ...editing, serviceValue: value })}
                    />
                    {errors.serviceValue && <p className="text-xs text-destructive">{errors.serviceValue}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Valor recebido pela plataforma</Label>
                    <CurrencyInput
                      value={editing.platformValue}
                      onChange={(value) => setEditing({ ...editing, platformValue: value })}
                    />
                    {errors.platformValue && <p className="text-xs text-destructive">{errors.platformValue}</p>}
                  </div>
                  <div className="col-span-2 space-y-2">
                    <Label>Quem pagou</Label>
                    <Input
                      value={editing.paidBy}
                      onChange={(e) => setEditing({ ...editing, paidBy: e.target.value })}
                      placeholder="Plataforma ou nome da oficina"
                    />
                    {errors.paidBy && <p className="text-xs text-destructive">{errors.paidBy}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Data do lançamento</Label>
                    <DateInput
                      value={editing.entryDate}
                      onChange={(e) => setEditing({ ...editing, entryDate: e.target.value })}
                    />
                    {errors.entryDate && <p className="text-xs text-destructive">{errors.entryDate}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Data de vencimento</Label>
                    <DateInput
                      value={editing.dueDate}
                      onChange={(e) => setEditing({ ...editing, dueDate: e.target.value })}
                    />
                    {errors.dueDate && <p className="text-xs text-destructive">{errors.dueDate}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Data de recebimento</Label>
                    <DateInput value={editing.settleDate} onChange={(e) => setEditing({ ...editing, settleDate: e.target.value })} />
                  </div>
                  <div className="col-span-2 space-y-2">
                    <Label>Status</Label>
                    <Select
                      value={editing.status}
                      onValueChange={(v) => setEditing({ ...editing, status: v as FinanceStatus })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pendente">Pendente</SelectItem>
                        <SelectItem value="confirmado">Confirmado / Recebido</SelectItem>
                      </SelectContent>
                    </Select>
                    {errors.status && <p className="text-xs text-destructive">{errors.status}</p>}
                  </div>
                </>
              )}
            </div>
          )}
          {editing && <div className="rounded-xl border border-border p-4 space-y-3">
            <div className="flex justify-between items-center gap-2"><div><Label>Parcelas da fatura</Label><p className="text-xs text-muted-foreground">Vencimentos e pagamentos individuais</p></div><Button size="sm" variant="outline" onClick={() => setEditing({...editing,installments:[...editing.installments,{numero:editing.installments.length+1,valor:Math.max(0,Math.round((editing.serviceValue-editing.installments.reduce((a,p)=>a+Number(p.valor),0))*100)/100),vencimento:editing.dueDate||todayISO(),valor_pago:0,data_pagamento:null}]})}>Adicionar parcela</Button></div>
            {editing.installments.map((inst,index)=><div key={index} className="grid grid-cols-2 md:grid-cols-5 gap-2 border border-border rounded-lg p-2">
              <div><Label className="text-xs">Parcela</Label><Input readOnly value={index+1}/></div>
              <div><Label className="text-xs">Valor (€)</Label><Input type="number" step="0.01" min="0" value={inst.valor} onChange={e=>setEditing({...editing,installments:editing.installments.map((p,i)=>i===index?{...p,valor:Number(e.target.value)}:p)})}/></div>
              <div><Label className="text-xs">Vencimento</Label><DateInput value={inst.vencimento} onChange={e=>setEditing({...editing,installments:editing.installments.map((p,i)=>i===index?{...p,vencimento:e.target.value}:p)})}/></div>
              <div><Label className="text-xs">Recebido (€)</Label><Input type="number" step="0.01" min="0" value={inst.valor_pago??0} onChange={e=>setEditing({...editing,installments:editing.installments.map((p,i)=>i===index?{...p,valor_pago:Number(e.target.value)}:p)})}/></div>
              <div><Label className="text-xs">Data pagamento</Label><DateInput value={inst.data_pagamento??""} onChange={e=>setEditing({...editing,installments:editing.installments.map((p,i)=>i===index?{...p,data_pagamento:e.target.value||null}:p)})}/></div>
              <Button className="col-span-2 md:col-span-5 justify-self-end" size="sm" variant="ghost" onClick={()=>setEditing({...editing,installments:editing.installments.filter((_,i)=>i!==index).map((p,i)=>({...p,numero:i+1}))})}>Remover parcela</Button>
            </div>)}
            {editing.installments.length>0&&<p className="text-xs">Total parcelado: {formatCurrency(editing.installments.reduce((a,p)=>a+Number(p.valor),0))} / {formatCurrency(editing.serviceValue)}</p>}
            {errors.installments&&<p className="text-sm text-destructive">{errors.installments}</p>}
          </div>}
          {editing?.id && <InvoiceAttachment kind="receber" id={editing.id} attached={items.find(item => item.id === editing.id)?.invoiceAttachment} onUploaded={() => { setReloadToken(n => n + 1); } } />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
