import { FilterSearch, FilterSelect } from "@/components/ui/filter-search";
import { InvoiceFooter, useSelection, eligible } from "./InvoiceFooter";
import type { InvoiceTotals } from "@/types/finance";
import { useListFilters } from "@/hooks/useListState";
import { SelectPage, StatusHeaders, InvoiceData, IncomingStatus } from "./InvoiceColumns";
import { INVOICE_COLUMNS, INVOICE_STORAGE, groupValueVat } from "@/constants/tablePreferences";
import { DateFilter } from "@/components/ui/date-filter";
import { PayableDeleteAction } from "./PayableDeleteAction";
import { useNavigate } from "react-router-dom";
import { PAYABLE_COLUMNS, getTableColumns } from "@/constants/tablePreferences";
import { ColumnFilter } from "@/components/ui/column-filter";
import type { ReactNode } from "react";
import { InvoiceAttachment } from "./InvoiceAttachment";
import { FinanceRecordDetails } from "./FinanceRecordDetails";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Users } from "lucide-react";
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
import { payableService } from "@/services/payableService";
import { userService } from "@/services/userService";
import type { Payable, FinanceOrigin, FinanceStatus } from "@/types/finance";
import type { UserSelectionItem } from "@/types/user";
import { PAYABLE_CATEGORIES, PAYMENT_METHODS } from "@/constants/finance";
import { formatCurrency } from "@/utils/currency";
import { formatDate } from "@/utils/date";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import { getApiValidationErrors } from "@/utils/getApiValidationErrors";
import { emptyForm, toForm, toPayload, type PayableForm } from "./payableForm";
import { PAGE_SIZE, StatusBadge, techName } from "./shared";

const FIELD_MAP: Record<string, string> = {
  origem: "origin",
  servico_id: "serviceId",
  referencia_veiculo_tipo: "vehicleReferenceType",
  tecnico_id: "technicianId",
  oficina_id: "workshopId",
  descricao: "description",
  valor_a_pagar: "amountDue",
  valor_pago: "amountPaid",
  comissao: "commission",
  fornecedor: "supplier",
  categoria: "category",
  forma_pagamento: "paymentMethod",
  fatura: "invoice",
  numero_fatura: "invoiceNumber",
  data_emissao: "emissionDate",
  data_pagamento: "settleDate",
  observacoes: "notes",
  data_lancamento: "entryDate",
  data_vencimento: "dueDate",
  status: "status",
};

export function Payables({ invoicesOnly = false }: { invoicesOnly?: boolean } = {}) {
  const [invoiceVisibleColumns] = useState(() => getTableColumns(INVOICE_STORAGE, INVOICE_COLUMNS));
  const { columns: invoiceColumns, combineVat: invoiceShowVat } = groupValueVat(invoiceVisibleColumns);
  const [totals, setTotals] = useState<InvoiceTotals>({});
  const navigate = useNavigate();
  const [visibleColumns] = useState(() => getTableColumns("binotto-payable-columns", PAYABLE_COLUMNS));
  const { columns, combineVat: showVat } = groupValueVat(visibleColumns);
  const { filters, setFilters, page, setPage } = useListFilters<Record<string, string>>(invoicesOnly ? "faturas:entrada" : "financeiro:pagar");

  const [items, setItems] = useState<Payable[]>([]);
  const { selection, selectedIds, setSelectedIds } = useSelection(items);
  const [summary, setSummary] = useState({ overdue: 0, next_month: 0, total_to_pay: 0 });
  const [loading, setLoading] = useState(true);
  const [lastPage, setLastPage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);

  const [technicians, setTechnicians] = useState<UserSelectionItem[]>([]);
  const [workshops, setWorkshops] = useState<UserSelectionItem[]>([]);

  const [viewing, setViewing] = useState<Payable | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PayableForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadOptions() {
      try {
        const [techs, shops] = await Promise.all([
          userService.listForSelection("TECNICO"),
          userService.listForSelection("OFICINA"),
        ]);
        if (cancelled) return;

        setTechnicians(techs);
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
        const response = await payableService.list({
          page,
          somente_faturas: invoicesOnly || undefined,
          painel_faturas: invoicesOnly || undefined,
          per_page: PAGE_SIZE,
          ...filters,
          status: filters.status as FinanceStatus | undefined,
          origem: filters.origem as FinanceOrigin | undefined,
          tecnico_id: filters.tecnico_id ? Number(filters.tecnico_id) : undefined,
          oficina_id: filters.oficina_id ? Number(filters.oficina_id) : undefined,
          valor_de: filters.valor_de !== undefined && filters.valor_de !== "" ? Number(filters.valor_de) : undefined,
          valor_ate: filters.valor_ate !== undefined && filters.valor_ate !== "" ? Number(filters.valor_ate) : undefined,
          iva: filters.iva !== undefined && filters.iva !== "" ? Number(filters.iva) : undefined,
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

  function openNew() {
    setErrors({});
    setEditing(emptyForm());
    setDialogOpen(true);
  }

  function openEdit(item: Payable) {
    setErrors({});
    setEditing(toForm(item));
    setDialogOpen(true);
  }

  async function save() {
    if (!editing) return;

    setSaving(true);
    setErrors({});

    try {
      const payload = toPayload(editing);

      if (editing.id) {
        await payableService.update(editing.id, payload);
        toast.success("Lançamento atualizado.");
      } else {
        await payableService.create(payload);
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

  function filterColumn(label: string, keys: string[], children: ReactNode, triggerContent?: ReactNode) {
    return <ColumnFilter label={label} triggerContent={triggerContent} active={keys.some(key => Boolean(filters[key]))} onApply={data => {
      const next = { ...filters };
      for (const key of keys) {
        const value = String(data?.get(key) ?? "").trim();
        if (value) next[key] = value;
        else delete next[key];
      }
      if (next.data_de && next.data_ate && next.data_de > next.data_ate) return "A data final não pode ser anterior à inicial.";
      if (next.valor_de && next.valor_ate && Number(next.valor_de) > Number(next.valor_ate)) return "O valor máximo deve ser maior ou igual ao mínimo.";
      setPage(1);
      setSelectedIds([]);
      setFilters(next);
    }}>{children}</ColumnFilter>;
  }

  function textFilter(label: string, key: string) {
    return filterColumn(label, [key], <FilterSearch label={label} name={key} initial={filters[key]} load={async query => {
      const res = await payableService.list({ ...filters, [key]:query || undefined, page:1, per_page:50, somente_faturas:invoicesOnly || undefined, painel_faturas:invoicesOnly || undefined, oficina_id:filters.oficina_id ? Number(filters.oficina_id) : undefined, tecnico_id:filters.tecnico_id ? Number(filters.tecnico_id) : undefined });
      return res.data.map(r => ({numero_fatura:r.invoiceNumber, fatura:r.invoiceNumber||r.invoice, cidade:r.city, pais:r.country, contabilidade:r.accounting, empresa:r.workshop, tecnico:r.technician} as Record<string,string|null|undefined>)[key]);
    }} />);
  }

  const headers: Record<keyof typeof PAYABLE_COLUMNS, ReactNode> = {
    date: filterColumn("Data", ["data_de", "data_ate", "ordem_data"], <DateFilter filters={filters} start="data_de" end="data_ate" />),
    number: textFilter("Número", "numero_fatura"),
    workshop: filterColumn("Técnico", ["tecnico_id"], <FilterSelect name="tecnico_id" label="Técnico" initial={filters.tecnico_id} options={technicians.map(t=>({value:String(t.id),label:t.name}))} />),
    city: textFilter("Cidade", "cidade"),
    country: textFilter("País", "pais"),
    value: filterColumn(showVat ? "Valor a pagar / IVA" : "Valor a pagar", showVat ? ["valor_de", "valor_ate", "iva"] : ["valor_de", "valor_ate"], <div className="space-y-2">
      <Input name="valor_de" aria-label="Valor mínimo" type="number" min="0" step="0.01" defaultValue={filters.valor_de} />
      <Input name="valor_ate" aria-label="Valor máximo" type="number" min="0" step="0.01" defaultValue={filters.valor_ate} />
      {showVat && <Input name="iva" aria-label="IVA" placeholder="IVA" type="number" min="0" step="0.01" defaultValue={filters.iva} />}
    </div>),
    vat: filterColumn("IVA", ["iva"], <Input name="iva" aria-label="IVA" type="number" min="0" step="0.01" defaultValue={filters.iva} />),
    accounting: textFilter("Contabilidade", "contabilidade"),
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Indicadores calculados sobre todos os lançamentos que correspondem aos filtros ativos.</p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-2xl p-5">
          <p className="text-xs text-muted-foreground">Atrasados a pagar</p>
          <p className="text-2xl font-semibold mt-1 text-red-600">{formatCurrency(summary.overdue)}</p>
        </div>
        <div className="bg-card border border-border rounded-2xl p-5">
          <p className="text-xs text-muted-foreground">A pagar no próximo mês</p>
          <p className="text-2xl font-semibold mt-1 text-amber-600">{formatCurrency(summary.next_month)}</p>
        </div>
        <div className="bg-card border border-border rounded-2xl p-5">
          <p className="text-xs text-muted-foreground">Total a pagar</p>
          <p className="text-2xl font-semibold mt-1 text-amber-600">{formatCurrency(summary.total_to_pay)}</p>
        </div>
      </div>
      {!invoicesOnly && <div className="flex justify-end">
        <Button onClick={openNew}><Plus className="w-4 h-4 mr-1" /> Novo lançamento</Button>
      </div>}

      <div className="bg-card border border-border rounded-2xl overflow-x-auto">
        <Table className="min-w-max">
          <TableHeader>
            <TableRow>
              <SelectPage items={loading ? [] : invoicesOnly ? items : items.filter(eligible)} selected={selectedIds} setSelected={setSelectedIds} />
              {invoicesOnly ? <>
                {invoiceColumns.map(id => <TableHead key={id}>
                  {id === "date" ? headers.date :
                    id === "number" ? textFilter(INVOICE_COLUMNS.number, "numero_fatura") :
                    id === "country" ? textFilter(INVOICE_COLUMNS.country, "pais") :
                    id === "accounting" ? textFilter(INVOICE_COLUMNS.accounting, "contabilidade") :
                    id === "technician" ? headers.workshop :
                    id === "company" ? textFilter(INVOICE_COLUMNS.company, "empresa") :
                    id === "vat" ? filterColumn(INVOICE_COLUMNS.vat, ["iva"], <Input name="iva" aria-label="IVA" placeholder="IVA" type="number" min="0" step="0.01" defaultValue={filters.iva} />) :
                    filterColumn(invoiceShowVat ? "Valor / IVA" : INVOICE_COLUMNS.value, invoiceShowVat ? ["valor_de", "valor_ate", "iva"] : ["valor_de", "valor_ate"], <>
                      <Input name="valor_de" aria-label="Valor mínimo" placeholder="Valor mínimo" type="number" min="0" step="0.01" defaultValue={filters.valor_de} />
                      <Input name="valor_ate" aria-label="Valor máximo" placeholder="Valor máximo" type="number" min="0" step="0.01" defaultValue={filters.valor_ate} />
                      {invoiceShowVat && <Input name="iva" aria-label="IVA" placeholder="IVA" type="number" min="0" step="0.01" defaultValue={filters.iva} />}
                    </>)}
                </TableHead>)}
              </> : <>
                {columns.map(id => <TableHead key={id}>{headers[id]}</TableHead>)}
              <TableHead className="sticky right-26 min-w-24 border-l bg-card px-2">{textFilter("Fatura", "fatura")}</TableHead>
              <TableHead className="sticky right-0 min-w-26 border-l bg-card px-2">{filterColumn("Pagar", ["status"], <FilterSelect name="status" label="Status" initial={filters.status} options={[{value:"pendente",label:"Pendente"},{value:"confirmado",label:"Confirmado"},{value:"em_aberto",label:"Em aberto"},{value:"pago",label:"Pago"},{value:"vencido",label:"Vencido"},{value:"cancelado",label:"Cancelado"}]} />, <span title="Pagar" role="img" aria-label="Pagar"><Users className="mx-auto size-5" /></span>)}</TableHead>
              </>}
              {invoicesOnly && <StatusHeaders />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={invoicesOnly ? invoiceColumns.length + 4 : columns.length + 3} className="text-center py-10">
                  <Spinner className="w-6 h-6 mx-auto" />
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={invoicesOnly ? invoiceColumns.length + 4 : columns.length + 3} className="text-center py-10 text-muted-foreground">
                  Nenhum lançamento.
                </TableCell>
              </TableRow>
            ) : (
              items.map((p) => (
                <TableRow key={p.id} onClick={(e) => { if (!(e.target as HTMLElement).closest("button, a")) { if (p.serviceId) navigate(`/financeiro/servicos/${p.serviceId}`, { state: { fromInvoices: invoicesOnly, payableId: p.id } }); else setViewing(p); } }} className="cursor-pointer hover:bg-accent/50">
                  <TableCell onClick={(event) => event.stopPropagation()}>
                    <input type="checkbox" aria-label={`Selecionar lançamento ${p.id}`}
                      disabled={!invoicesOnly && !eligible(p)} checked={selectedIds.includes(p.id)} onChange={(event) => {
                        const checked = event.target.checked;
                        setSelectedIds((ids) => checked ? [...ids, p.id] : ids.filter((id) => id !== p.id));
                      }} />
                  </TableCell>
                  {invoicesOnly ? <>
                  <InvoiceData record={p} columns={invoiceColumns} combineVat={invoiceShowVat} onOpen={() => setViewing(p)} />
                  <IncomingStatus record={p} />
                </> : <>
                  {columns.map(id => {
                    const value = {
                      date: formatDate(p.serviceDate ?? p.issueDate ?? p.launchDate ?? p.dueDate),
                      number: p.invoiceNumber,
                      workshop: p.technician || p.supplier || techName(technicians, p.technicianId),
                      city: p.city,
                      country: p.country,
                      value: formatCurrency(p.amountDue),
                      vat: p.vat == null ? null : formatCurrency(p.vat),
                      accounting: p.accounting,
                    }[id] || "—";
                    if (id === "value" && showVat) return <TableCell key={id}>
                      <span className="block tabular-nums">{value}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">IVA: {p.vat == null ? "—" : formatCurrency(p.vat)}</span>
                    </TableCell>;
                    return <TableCell key={id} className={id === "value" || id === "vat" ? "text-right tabular-nums" : ""}><span className="block max-w-40 truncate" title={value}>{value}</span></TableCell>;
                  })}
                  <TableCell className="sticky right-26 min-w-24 border-l bg-card px-2">
                    {p.invoiceAttachment ? <InvoiceAttachment kind="pagar" id={p.id} attached label={p.invoiceNumber || "Anexo"} /> : p.invoiceNumber ? <Button variant="link" size="sm" onClick={() => setViewing(p)}>{p.invoiceNumber}</Button> : <span>{p.invoice ? "Cadastrada" : "—"}</span>}
                  </TableCell>
                  <TableCell className="sticky right-0 min-w-26 border-l bg-card px-2"><StatusBadge status={p.status} /></TableCell>
                </>}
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
        <InvoiceFooter invoicesOnly={invoicesOnly} kind="entrada" totals={totals} selection={selection} loading={loading}
          clear={() => setSelectedIds([])} onConfirmed={() => setReloadToken(value => value + 1)} />
      </div>

      <FinanceRecordDetails kind="pagar" record={viewing} workshops={workshops} technicians={technicians}
        actions={viewing && <PayableDeleteAction id={viewing.id} onRemoved={() => { setViewing(null); setReloadToken((value) => value + 1); }} />}
        onClose={() => setViewing(null)} onEdit={() => { if (viewing) { openEdit(viewing); setViewing(null); } }} />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Conta a Pagar</DialogTitle>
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
                    <Label>Fornecedor</Label>
                    <Input
                      value={editing.supplier}
                      onChange={(e) => setEditing({ ...editing, supplier: e.target.value })}
                    />
                    {errors.supplier && <p className="text-xs text-destructive">{errors.supplier}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Categoria</Label>
                    <Select value={editing.category} onValueChange={(v) => setEditing({ ...editing, category: v })}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecionar" />
                      </SelectTrigger>
                      <SelectContent>
                        {PAYABLE_CATEGORIES.map((c) => (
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
                      value={editing.amountDue}
                      onChange={(value) => setEditing({ ...editing, amountDue: value })}
                    />
                    {errors.amountDue && <p className="text-xs text-destructive">{errors.amountDue}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Forma de pagamento</Label>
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
                    <Label>Data de pagamento</Label>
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
                        <SelectItem value="pago">Pago</SelectItem>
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
                      <div><span className="text-muted-foreground">Comissão</span><p>{editing.commission || "—"}</p></div>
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
                  <label className="space-y-2"><span>IVA</span><Input type="number" min="0" step="0.01" value={editing.vat} onChange={event => setEditing({ ...editing, vat: event.target.value })} /></label>
                  <label className="space-y-2"><span>Contabilidade</span><Input maxLength={255} value={editing.accounting} onChange={event => setEditing({ ...editing, accounting: event.target.value })} /></label>
                  <div className="space-y-2"><Label>Fatura do técnico</Label><Input value={editing.invoice} onChange={(e) => setEditing({ ...editing, invoice: e.target.value })} /></div>
                  <div className="space-y-2"><Label>Nº da fatura do técnico</Label><Input value={editing.invoiceNumber} onChange={(e) => setEditing({ ...editing, invoiceNumber: e.target.value })} /></div>
                  <div className="col-span-2 space-y-2">
                    <Label>Descrição do serviço</Label>
                    <Input
                      value={editing.description}
                      onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    />
                    {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Técnico (quem recebeu)</Label>
                    <Select
                      value={editing.technicianId}
                      onValueChange={(v) => setEditing({ ...editing, technicianId: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecionar" />
                      </SelectTrigger>
                      <SelectContent>
                        {technicians.map((t) => (
                          <SelectItem key={t.id} value={String(t.id)}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.technicianId && <p className="text-xs text-destructive">{errors.technicianId}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Oficina (quem pagou)</Label>
                    <Select
                      value={editing.workshopId}
                      onValueChange={(v) => setEditing({ ...editing, workshopId: v })}
                    >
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
                    <Label>Valor a pagar</Label>
                    <CurrencyInput
                      value={editing.amountDue}
                      onChange={(value) => setEditing({ ...editing, amountDue: value })}
                    />
                    {errors.amountDue && <p className="text-xs text-destructive">{errors.amountDue}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Valor pago pela plataforma</Label>
                    <CurrencyInput
                      value={editing.amountPaid}
                      onChange={(value) => setEditing({ ...editing, amountPaid: value })}
                    />
                    {errors.amountPaid && <p className="text-xs text-destructive">{errors.amountPaid}</p>}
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
                    <Label>Data do pagamento</Label>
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
                        <SelectItem value="confirmado">Confirmado / Pago</SelectItem>
                      </SelectContent>
                    </Select>
                    {errors.status && <p className="text-xs text-destructive">{errors.status}</p>}
                  </div>
                </>
              )}
            </div>
          )}
          {editing?.id && <InvoiceAttachment kind="pagar" id={editing.id} attached={items.find(item => item.id === editing.id)?.invoiceAttachment} onUploaded={() => { setReloadToken(n => n + 1); } } />}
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
