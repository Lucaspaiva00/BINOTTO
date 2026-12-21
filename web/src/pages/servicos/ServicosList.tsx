import { useListFilters } from "@/hooks/useListState";
import { DateFilter } from "@/components/ui/date-filter";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ColumnFilter } from "@/components/ui/column-filter";
import { getServiceColumns, getWorkshopReference, SERVICE_COLUMNS, type ServiceColumn } from "@/constants/servicePreferences";
import { downloadServicePdf } from "./servicePdf";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CircleDollarSign, Users, Plus, FileText, ClipboardList, Menu, Pencil, Trash2 } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { serviceService } from "@/services/serviceService";
import { userService } from "@/services/userService";
import { formatDate } from "@/utils/date";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import { SERVICE_STATUS_CLASS, SERVICE_STATUS_LABEL } from "@/utils/serviceStatus";
import { COMMON_COUNTRIES } from "@/constants/countries";
import type { Service, ServiceStatus } from "@/types/service";
import type { UserSelectionItem } from "@/types/user";

const PER_PAGE = 20;
const DELETABLE_STATUSES: ServiceStatus[] = ["aguardando", "aceito", "cancelado"];
const LIST_STATUSES = Object.keys(SERVICE_STATUS_LABEL) as ServiceStatus[];

function ServiceActions({ service, open, deleting, onOpenChange, onEdit, onDelete }: {
  service: Service;
  open: boolean;
  deleting: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const canDelete = service.status != null && DELETABLE_STATUSES.includes(service.status);
  const menuId = `service-actions-${service.id}`;

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !triggerRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) onOpenChange(false);
    }
    function close() { onOpenChange(false); }
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open, onOpenChange]);

  function openMenu() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) setPosition({
      top: rect.bottom + 132 > window.innerHeight ? rect.top - 128 : rect.bottom,
      left: Math.max(8, Math.min(rect.right - 160, window.innerWidth - 168)),
    });
    onOpenChange(true);
  }

  return (
    <div className="inline-block text-left" onMouseLeave={() => onOpenChange(false)} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget) && !menuRef.current?.contains(event.relatedTarget)) onOpenChange(false);
    }} onKeyDown={(event) => {
      if (event.key === "Escape") { event.preventDefault(); onOpenChange(false); triggerRef.current?.focus(); }
    }}>
      <button ref={triggerRef} type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-accent" aria-label={`Ações do serviço ${service.id}`} aria-expanded={open} aria-controls={open ? menuId : undefined} onMouseEnter={openMenu} onClick={openMenu}>
        <Menu className="h-4 w-4" />
      </button>
      {open && createPortal(
        <div ref={menuRef} id={menuId} role="group" aria-label={`Ações do serviço ${service.id}`} className="fixed z-50 w-40 py-1" style={position}>
          <div className="rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
            <button type="button" className="flex w-full items-center rounded px-3 py-2 text-sm hover:bg-accent" onClick={() => { onOpenChange(false); onEdit(); }}>
              <Pencil className="mr-2 h-4 w-4" />Editar
            </button>
            <button type="button" className="flex w-full items-center rounded px-3 py-2 text-sm hover:bg-accent" onClick={() => { onOpenChange(false); void downloadServicePdf(service.id); }}>
              <FileText className="mr-2 h-4 w-4" />Gerar PDF
            </button>
            <button type="button" disabled={deleting || !canDelete} title={canDelete ? "Excluir serviço" : "Exclusão disponível apenas para serviços abertos, aceitos ou cancelados"} className="flex w-full items-center rounded px-3 py-2 text-sm text-destructive hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40" onClick={() => { onOpenChange(false); onDelete(); }}>
              <Trash2 className="mr-2 h-4 w-4" />Deletar
            </button>
          </div>
        </div>, document.body,
      )}
    </div>
  );
}

type FilterKey = "data_inicial" | "data_final" | "oficina_id" | "cidade" | "pais" | "preco_minimo" | "preco_maximo" | "status" | "tecnico" | "placa" | "chassi" | "ordem_data" | "marca" | "modelo" | "observacoes" | "preco_tecnico" | "desmontagem" | "percentual_tecnico" | "comissao";

function WorkshopFilterOptions({ workshops, selected }: { workshops: UserSelectionItem[]; selected: string }) {
  const [search, setSearch] = useState("");
  const [value, setValue] = useState(selected);
  const matching = workshops.filter(workshop => workshop.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));

  return <>
    <Input aria-label="Buscar oficina" placeholder="Digite o nome da oficina" value={search} onChange={event => setSearch(event.target.value)} />
    <input type="hidden" name="oficina_id" value={value} />
    <div role="group" aria-label="Oficinas cadastradas" className="max-h-36 overflow-y-auto rounded-md border p-1">
      <button type="button" aria-pressed={!value} onClick={() => setValue("")} className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent aria-pressed:bg-accent">Todas as oficinas</button>
      {matching.map(workshop => (
        <button key={workshop.id} type="button" aria-pressed={value === String(workshop.id)} onClick={() => setValue(String(workshop.id))}
          className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent aria-pressed:bg-accent">{workshop.name}</button>
      ))}
      {matching.length === 0 && <p className="px-2 py-1.5 text-sm text-muted-foreground">Nenhuma oficina encontrada.</p>}
    </div>
  </>;
}

function billedValue(service: Service) {
  return (service.calculatedPrices?.carro?.oficina ?? service.totalAmount) + (service.calculatedPrices?.desmontagem?.oficina ?? 0);
}

const fixedServiceCells = {
  Recebida: "sticky right-28 z-10 w-14 min-w-14 max-w-14 border-l bg-card px-1 text-center",
  Paga: "sticky right-14 z-10 w-14 min-w-14 max-w-14 border-l bg-card px-1 text-center",
  Menu: "sticky right-0 z-10 w-14 min-w-14 max-w-14 border-l bg-card px-1 text-center",
};

function paymentMark(value: boolean | null | undefined, label: "Recebida" | "Paga") {
  const description = label + (value == null ? " sem registro" : value ? " integralmente" : " pendente");
  return <TableCell className={fixedServiceCells[label]}><span title={description} aria-label={description} role="img"
    className={value ? "text-emerald-500" : "text-muted-foreground"}>{value == null ? "—" : value ? "●" : "○"}</span></TableCell>;
}

export default function ServicosList() {
  const navigate = useNavigate();
  const [columns] = useState(() => getServiceColumns().filter(column => column.visible));
  const [workshopReference] = useState(getWorkshopReference);
  const { filters, setFilters, page, setPage } = useListFilters<Partial<Record<FilterKey, string>>>("servicos");
  const [workshops, setWorkshops] = useState<UserSelectionItem[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [selected, setSelected] = useState<Map<number, Service>>(new Map());
  const checkedCount = services.filter(service => selected.has(service.id)).length;
  function toggle(rows: Service[], checked: boolean) {
    setSelected(current => {
      const next = new Map(current);
      for (const row of rows) {
        if (checked) next.set(row.id, row);
        else next.delete(row.id);
      }
      return next;
    });
  }
  const selectedTotals: Record<string, number> = {};
  for (const row of selected.values()) {
    const currency = row.currency || "EUR";
    selectedTotals[currency] = (selectedTotals[currency] ?? 0) + Math.round(billedValue(row) * 100);
  }
  const [loading, setLoading] = useState(true);
  const [lastPage, setLastPage] = useState(1);
  const [billedTotals, setBilledTotals] = useState<Record<string, number> | null>(null);
  const [total, setTotal] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [openActionsId, setOpenActionsId] = useState<number | null>(null);

  useEffect(() => {
    userService.listForSelection("OFICINA")
      .then(setWorkshops)
      .catch(() => { /* Filtro opcional: a listagem continua disponível. */ });
  }, []);

  useEffect(() => {
    let cancelled = false;

    let inFlight = false;
    async function loadServices(background = false) {
      if (inFlight || (background && document.hidden)) return;
      inFlight = true;
      if (!background) setLoading(true);

      try {
        const response = await serviceService.list({
          page,
          per_page: PER_PAGE,
          ...filters,
          status: filters.status as ServiceStatus | undefined,
          oficina_id: filters.oficina_id ? Number(filters.oficina_id) : undefined,
          preco_minimo: filters.preco_minimo ? Number(filters.preco_minimo) : undefined,
          preco_maximo: filters.preco_maximo ? Number(filters.preco_maximo) : undefined,
        });
        if (cancelled) return;

        setServices(response.data);
        setLastPage(response.meta.last_page);
        setTotal(response.meta.total);
        setBilledTotals(response.billedTotals ?? null);
      } catch (error) {
        if (!cancelled && !background) {
          setBilledTotals(null);
          toast.error(getApiErrorMessage(error));
        }
      } finally {
        inFlight = false;
        if (!cancelled && !background) setLoading(false);
      }
    }

    void loadServices();
    const refresh = () => void loadServices(true);
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [page, filters, reloadToken]);

  async function deleteService(id: number, deleteFinance: boolean) {
    setDeletingId(id);
    try {
      const message = await serviceService.remove(id, deleteFinance);
      toast.success(message);
      if (services.length === 1 && page > 1) setPage((current) => current - 1);
      else setReloadToken((current) => current + 1);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setDeletingId(null);
      setPendingDeleteId(null);
    }
  }

  function filterColumn(label: string, keys: FilterKey[], children: ReactNode) {
    return <ColumnFilter label={label} active={keys.some(key => Boolean(filters[key]))} onApply={data => {
      const next = { ...filters };
      for (const key of keys) {
        const value = String(data?.get(key) ?? "").trim();
        if (value) next[key] = value;
        else delete next[key];
      }
      if (next.data_inicial && next.data_final && next.data_final < next.data_inicial) {
        return "A data final não pode ser anterior à inicial.";
      }
      if (next.preco_minimo && next.preco_maximo && Number(next.preco_minimo) > Number(next.preco_maximo)) {
        return "O preço máximo deve ser maior ou igual ao mínimo.";
      }
      setPage(1);
      setSelected(new Map());
      setFilters(next);
    }}>{children}</ColumnFilter>;
  }

  function money(value: number, currency: string | null): string {
    const code = currency && /^[A-Z]{3}$/.test(currency) ? currency : "EUR";
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: code }).format(value);
  }

  function numericFilter(label: string, key: FilterKey) {
    return filterColumn(label, [key], <Input type="number" step="0.01" name={key} aria-label={label} defaultValue={filters[key]} />);
  }

  const headers: Partial<Record<ServiceColumn, ReactNode>> = {
    date: filterColumn("Data", ["data_inicial", "data_final", "ordem_data"], <DateFilter filters={filters} start="data_inicial" end="data_final" />),
    brand: filterColumn("Marca", ["marca"], <Input name="marca" aria-label="Marca" defaultValue={filters.marca} />),
    model: filterColumn("Modelo", ["modelo"], <Input name="modelo" aria-label="Modelo" defaultValue={filters.modelo} />),
    notes: filterColumn("Observação", ["observacoes"], <Input name="observacoes" aria-label="Observação" defaultValue={filters.observacoes} />),
    workshop: filterColumn("Oficina", ["oficina_id"], <WorkshopFilterOptions workshops={workshops} selected={filters.oficina_id ?? ""} />),
    technician: filterColumn("Técnico", ["tecnico"], <Input name="tecnico" aria-label="Técnico" defaultValue={filters.tecnico} />),
    plate: filterColumn("Placa", ["placa"], <Input name="placa" aria-label="Placa" defaultValue={filters.placa} />),
    chassis: filterColumn("Chassi", ["chassi"], <Input name="chassi" aria-label="Chassi" defaultValue={filters.chassi} />),
    city: filterColumn("Cidade", ["cidade"], <Input name="cidade" aria-label="Cidade" placeholder="Digite a cidade" defaultValue={filters.cidade} />),
    country: filterColumn("País", ["pais"], <>
                <Input name="pais" aria-label="País" list="filter-countries" placeholder="Selecione ou digite o país" defaultValue={filters.pais} />
                <datalist id="filter-countries">{COMMON_COUNTRIES.map(code => <option key={code} value={code} />)}</datalist>
              </>),
    technicianPrice: numericFilter("Preço técnico", "preco_tecnico"),
    disassembly: numericFilter("Desmontagem", "desmontagem"),
    technicianPercentage: numericFilter("% técnico", "percentual_tecnico"),
    commission: numericFilter("Comissão empresa", "comissao"),
    billed: filterColumn("Preço", ["preco_minimo", "preco_maximo"], <>
                <div className="space-y-1"><Label htmlFor="filter-min">Preço mínimo</Label><Input id="filter-min" type="number" min="0" step="0.01" name="preco_minimo" defaultValue={filters.preco_minimo} /></div>
                <div className="space-y-1"><Label htmlFor="filter-max">Preço máximo</Label><Input id="filter-max" type="number" min="0" step="0.01" name="preco_maximo" defaultValue={filters.preco_maximo} /></div>
              </>),
    status: filterColumn("Status", ["status"], <select aria-label="Status" name="status" defaultValue={filters.status ?? ""} className="h-10 w-full rounded-md border bg-background px-2 text-sm">
                <option value="">Todos os status</option>
                {LIST_STATUSES.map(status => <option key={status} value={status}>{SERVICE_STATUS_LABEL[status]}</option>)}
              </select>),
  };

  function columnValue(service: Service, id: ServiceColumn): ReactNode {
    const car = service.calculatedPrices?.carro;
    const disassembly = service.calculatedPrices?.desmontagem;
    const billed = billedValue(service);
    const technician = car?.tecnico ?? service.technicianAmount;
    const amount = (value: number | null | undefined) => value == null ? "—" : money(value, service.currency);
    const values: Record<ServiceColumn, ReactNode> = {
      date: formatDate(service.serviceDate ?? service.startDate ?? service.createdAt?.slice(0, 10)),
      workshop: workshopReference === "razao_social" ? service.workshopLegalName || service.workshop : workshopReference === "responsavel" ? service.workshopResponsible || service.workshop : service.workshopTradeName || service.workshop,
      technician: service.technician, city: service.workshopCity, country: service.workshopCountry,
      billed: amount(billed), brand: service.brand, model: service.vehicleModel ?? service.model, plate: service.licensePlate,
      chassis: service.chassis, technicianPrice: amount(technician), disassembly: amount(disassembly?.oficina),
      technicianPercentage: service.technicianPercentage == null ? null : `${service.technicianPercentage}%`,
      commission: amount(billed - (technician ?? 0) - (disassembly?.tecnico ?? 0)), notes: service.notes,
      status: service.status && <Badge variant="outline" className={SERVICE_STATUS_CLASS[service.status]}>{SERVICE_STATUS_LABEL[service.status]}</Badge>,
    };
    return values[id] || "—";
  }

  return (
    <AppLayout title="Serviços" subtitle={`${total} solicitação(ões) encontrada(s)`}>
      <AlertDialog open={pendingDeleteId !== null} onOpenChange={(open) => { if (!open && deletingId === null) setPendingDeleteId(null); }}>
        <AlertDialogContent aria-describedby={undefined} className="w-[calc(100%-2rem)] max-w-sm">
          <AlertDialogHeader><AlertDialogTitle>Excluir serviço</AlertDialogTitle></AlertDialogHeader>
          <div className="grid min-w-0 gap-2 [&>button]:h-auto [&>button]:min-h-10 [&>button]:w-full [&>button]:whitespace-normal">
            <AlertDialogAction disabled={deletingId !== null} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={(event) => {
              event.preventDefault();
              if (pendingDeleteId !== null) void deleteService(pendingDeleteId, true);
            }}>Excluir também o financeiro</AlertDialogAction>
            <AlertDialogAction disabled={deletingId !== null} onClick={(event) => {
              event.preventDefault();
              if (pendingDeleteId !== null) void deleteService(pendingDeleteId, false);
            }}>Manter o financeiro</AlertDialogAction>
            <AlertDialogCancel disabled={deletingId !== null}>Cancelar</AlertDialogCancel>
          </div>
        </AlertDialogContent>
      </AlertDialog>
      <div className="flex flex-wrap justify-end gap-2 mb-4">
        <Button variant="outline" onClick={() => navigate("/servicos/novo")}>
          <ClipboardList className="w-4 h-4 mr-2" />
          Criar solicitação
        </Button>
        <Button onClick={() => navigate("/servicos/criar")}>
          <Plus className="w-4 h-4 mr-2" />
          Criar serviço
        </Button>
      </div>
      <div className="bg-card border border-border rounded-2xl overflow-x-auto">
        <Table className="min-w-245">
          <TableHeader>
            <TableRow>
              <TableHead><label className="flex items-center gap-2">
                <input type="checkbox" aria-label="Selecionar todos os serviços visíveis"
                  ref={el => { if (el) el.indeterminate = checkedCount > 0 && checkedCount < services.length; }}
                  checked={services.length > 0 && checkedCount === services.length} disabled={loading || !services.length}
                  onChange={e => toggle(services, e.target.checked)} />Selecionar
              </label></TableHead>
              {columns.map(({ id }) => <TableHead key={id}>{headers[id] ?? SERVICE_COLUMNS[id]}</TableHead>)}
              <TableHead className={fixedServiceCells.Recebida}><span role="img" title="Recebida" aria-label="Recebida"><CircleDollarSign className="mx-auto size-5" /></span></TableHead>
              <TableHead className={fixedServiceCells.Paga}><span role="img" title="Paga" aria-label="Paga"><Users className="mx-auto size-5" /></span></TableHead>
              <TableHead className={fixedServiceCells.Menu}>Menu</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={columns.length + 4} className="text-center py-10">
                  <Spinner className="w-6 h-6 mx-auto" />
                </TableCell>
              </TableRow>
            ) : services.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length + 4} className="text-center py-10 text-muted-foreground">
                  <ClipboardList className="w-8 h-8 mx-auto mb-2 opacity-60" />
                  Nenhum serviço encontrado.
                </TableCell>
              </TableRow>
            ) : (
              services.map((s) => (
                <TableRow key={s.id} onClick={() => navigate(`/servicos/${s.id}`)} className="cursor-pointer hover:bg-accent/50">
                  <TableCell onClick={e => e.stopPropagation()}>
                    <input type="checkbox" aria-label={`Selecionar serviço ${s.id}`} checked={selected.has(s.id)}
                      onChange={e => toggle([s], e.target.checked)} />
                  </TableCell>
                  {columns.map(({ id }) => <TableCell key={id} className={`whitespace-nowrap ${["billed", "technicianPrice", "disassembly", "commission"].includes(id) ? "text-right tabular-nums" : ""}`}>{columnValue(s, id)}</TableCell>)}
                  {paymentMark(s.received, "Recebida")}
                  {paymentMark(s.paid, "Paga")}
                  <TableCell className={fixedServiceCells.Menu} onClick={(event) => event.stopPropagation()}>
                    <ServiceActions
                      service={s}
                      open={openActionsId === s.id}
                      deleting={deletingId === s.id}
                      onOpenChange={(open) => setOpenActionsId((current) => open ? s.id : current === s.id ? null : current)}
                      onEdit={() => navigate(`/servicos/${s.id}`, { state: { edit: true } })}
                      onDelete={() => setPendingDeleteId(s.id)}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
            {!loading && services.length > 0 && billedTotals && <TableRow aria-label="Total selecionado" className="border-t-2 bg-muted/40 font-semibold">
              <TableCell>{selected.size > 0 && <Button size="sm" variant="ghost" onClick={() => setSelected(new Map())}>Limpar ({selected.size})</Button>}</TableCell>
              {columns.map(({ id }) => id === "billed"
                ? <TableCell key={id} className="whitespace-nowrap text-right tabular-nums">
                    <div>{selected.size ? "Total selecionado" : "Total filtrado"}</div>
                    <div>{selected.size ? Object.entries(selectedTotals).map(([code, cents]) => money(cents / 100, code)).join(" · ") : Object.entries(billedTotals).map(([currency, amount]) => money(amount, currency)).join(" · ") || money(0, null)}</div>
                  </TableCell>
                : <TableCell key={id} />)}
              <TableCell colSpan={3} />
            </TableRow>}
          </TableBody>
        </Table>

        {!loading && services.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <p className="text-xs text-muted-foreground">
              Página {page} de {lastPage}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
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
      </div>
    </AppLayout>
  );
}
