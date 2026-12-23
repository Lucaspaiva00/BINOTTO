import { FilterSearch } from "@/components/ui/filter-search";
import { createPortal } from "react-dom";
import { PdfPreview, type PdfDocument } from "@/components/ui/pdf-preview";
import { useListFilters } from "@/hooks/useListState";
import { DateFilter } from "@/components/ui/date-filter";
import { ColumnFilter } from "@/components/ui/column-filter";
import { PERICIA_COLUMNS, getTableColumns } from "@/constants/tablePreferences";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Plus, ScanSearch, Pencil, Download, MoreHorizontal, Trash2 } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { periciaService } from "@/services/periciaService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import { formatCurrency } from "@/utils/currency";
import { formatDateTime } from "@/utils/date";
import type { Pericia } from "@/types/pericia";

const PER_PAGE = 20;


function displayValue(pericia: Pericia): number | null {
  return pericia.inspectionValue ?? pericia.suggestedPrice ?? null;
}

export default function PericiasList() {
  const navigate = useNavigate();
  const [columns] = useState(() => getTableColumns("binotto-pericia-columns", PERICIA_COLUMNS));
  const { filters, setFilters, page, setPage } = useListFilters<Record<string, string>>("pericias");
  const [pericias, setPericias] = useState<Pericia[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [deleting, setDeleting] = useState<Pericia | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [preview, setPreview] = useState<PdfDocument>();
  const [menuPosition, setMenuPosition] = useState({top:0,left:0,transform:"none"});
  const [openActionsId, setOpenActionsId] = useState<number | null>(null);

  function openMenu(id: number, element: HTMLElement) {
    const rect = element.getBoundingClientRect();
    const up = rect.bottom + 140 > window.innerHeight;
    setMenuPosition({top: up ? rect.top : rect.bottom, left: Math.max(4, rect.right - 160), transform: up ? "translateY(-100%)" : "none"});
    setOpenActionsId(id);
  }
  useEffect(() => {
    const close = () => setOpenActionsId(null);
    window.addEventListener("scroll", close, true); window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, []);
  useEffect(() => {
    let cancelled = false;
    async function loadPericias() {
      setLoading(true);
      try {
        const response = await periciaService.list({
          page,
          per_page: PER_PAGE,
          ...filters,
        });
        if (cancelled) return;
        setPericias(response.data);
        setLastPage(response.meta.last_page);
        setTotal(response.meta.total);
      } catch (error) {
        if (!cancelled) toast.error(getApiErrorMessage(error));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadPericias();
    return () => { cancelled = true; };
  }, [page, filters]);

  async function deleteInspection() {
    if (!deleting || deletingBusy) return;
    setDeletingBusy(true);
    try {
      await periciaService.remove(deleting.id);
      toast.success("Perícia excluída.");
      setPericias((current) => current.filter((p) => p.id !== deleting.id));
      setTotal((count) => Math.max(0, count - 1));
      setDeleting(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setDeletingBusy(false);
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
      if (next.data_inicial && next.data_final && next.data_inicial > next.data_final) return "Intervalo inválido.";
      if (next.valor_min && next.valor_max && Number(next.valor_min) > Number(next.valor_max)) return "Preço máximo deve ser maior ou igual ao mínimo.";
      if (next.desmontagem_min && next.desmontagem_max && Number(next.desmontagem_min) > Number(next.desmontagem_max)) return "Desmontagem máxima deve ser maior ou igual ao mínimo.";
      setFilters(next);
      setPage(1);
    }}>{fields}</ColumnFilter>;
  }

  const textFilter = (label: string, key: string) => filter(label, [key], <FilterSearch label={label} name={key} initial={filters[key]} load={async query => {
    const res = await periciaService.list({ ...filters, [key]: query || undefined, page: 1, per_page: 50 });
    return res.data.map(p => ({ oficina: p.workshop, perito: p.inspectorName || p.technician, cidade: p.city, pais: p.country, placa: p.licensePlate, marca: p.brand, chassi: p.chassis, observacao: p.notes, modelo: p.model } as Record<string,string|null|undefined>)[key]);
  }} />);
  const headers: Record<keyof typeof PERICIA_COLUMNS, ReactNode> = {
    date: filter("Data", ["data_inicial", "data_final", "ordem_data"], <DateFilter filters={filters} start="data_inicial" end="data_final" />),
    workshop: textFilter("Oficina", "oficina"),
    inspector: textFilter("Perito", "perito"),
    city: textFilter("Cidade", "cidade"),
    country: textFilter("País", "pais"),
    plate: textFilter("Placa", "placa"),
    brand: textFilter("Marca", "marca"),
    chassis: textFilter("Chassi", "chassi"),
    disassembly: filter("Desmontagem", ["desmontagem_min", "desmontagem_max"], <>
      <Input type="number" min="0" step="0.01" name="desmontagem_min" aria-label="Desmontagem mínima" defaultValue={filters.desmontagem_min} />
      <Input type="number" min="0" step="0.01" name="desmontagem_max" aria-label="Desmontagem máxima" defaultValue={filters.desmontagem_max} />
    </>),
    notes: textFilter("Observação", "observacao"),
    model: textFilter("Modelo", "modelo"),
    value: filter(PERICIA_COLUMNS.value, ["valor_min", "valor_max"], <>
      <Input type="number" min="0" step="0.01" name="valor_min" aria-label="Preço mínimo" defaultValue={filters.valor_min} />
      <Input type="number" min="0" step="0.01" name="valor_max" aria-label="Preço máximo" defaultValue={filters.valor_max} />
    </>),
  };

  return (
    <AppLayout title="Perícias" subtitle={`${total} perícia(s) encontrada(s)`}>
      <div className="flex justify-end mb-4">
        <Button onClick={() => navigate("/pericias/novo")}><Plus className="w-4 h-4 mr-2" />Nova perícia</Button>
      </div>

      <div className="bg-card border border-border rounded-2xl overflow-x-auto">
        <Table className="min-w-[1000px]">
          <TableHeader>
            <TableRow>
              {columns.map(id => <TableHead key={id} className={id === "value" || id === "disassembly" ? "min-w-24 text-right" : "min-w-24"}>{headers[id]}</TableHead>)}
              <TableHead className="sticky right-0 z-20 w-16 min-w-16 max-w-16 border-l bg-card text-center">Menu</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={columns.length + 1} className="text-center py-10"><Spinner className="w-6 h-6 mx-auto" /></TableCell></TableRow>
            ) : pericias.length === 0 ? (
              <TableRow><TableCell colSpan={columns.length + 1} className="text-center py-10 text-muted-foreground"><ScanSearch className="w-8 h-8 mx-auto mb-2 opacity-60" />Nenhuma perícia encontrada.</TableCell></TableRow>
            ) : pericias.map((p) => (
              <TableRow key={p.id} onClick={() => navigate(`/pericias/${p.id}`)} className="cursor-pointer hover:bg-accent/50">
                {columns.map(id => <TableCell key={id} className={`min-w-24 ${id === "value" || id === "disassembly" ? "text-right tabular-nums" : ""}`}><span className={id === "value" || id === "disassembly" ? "ml-auto block whitespace-nowrap" : "block max-w-48 truncate"}>{{
                  date: formatDateTime(p.createdAt),
                  workshop: p.workshop || "—",
                  inspector: p.inspectorName || p.technician || "—",
                  city: p.city || "—",
                  country: p.country || "—",
                  brand: p.brand || "—",
                  chassis: p.chassis || "—",
                  disassembly: p.disassemblyValue == null ? "—" : formatCurrency(p.disassemblyValue),
                  notes: p.notes || "—",
                  plate: p.licensePlate || "—",
                  model: p.model || "—",
                  value: formatCurrency(displayValue(p)),
                }[id]}</span></TableCell>)}
                <TableCell className="sticky right-0 z-20 w-16 min-w-16 max-w-16 border-l bg-card text-center" onClick={(event) => event.stopPropagation()}>
                  <div className="relative inline-block text-left" onMouseEnter={(e) => openMenu(p.id, e.currentTarget)} onMouseLeave={() => setOpenActionsId(null)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpenActionsId(null); }}>
                    <Button size="icon" variant="ghost" aria-label="Menu da perícia" aria-expanded={openActionsId === p.id} onClick={(e) => openMenu(p.id, e.currentTarget)}>
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                    {openActionsId === p.id && createPortal(
                      <div style={menuPosition} className="fixed z-[80] w-40 rounded-md border border-border bg-popover p-1 shadow-lg">
                        <button type="button" className="flex w-full items-center rounded-sm px-2 py-2 text-sm text-popover-foreground hover:bg-accent" onClick={() => { setOpenActionsId(null); navigate(`/pericias/${p.id}/editar`); }}>
                          <Pencil className="mr-2 h-4 w-4" />Editar
                        </button>
                        <button type="button" className="flex w-full items-center rounded-sm px-2 py-2 text-sm hover:bg-accent" onClick={async () => {
                          setOpenActionsId(null);
                          try {
                            setPreview(await periciaService.downloadPdf(p.id));
                          } catch (error) {
                            toast.error(getApiErrorMessage(error));
                          }
                        }}><Download className="mr-2 h-4 w-4" />Gerar PDF</button>
                        <button type="button" className="flex w-full items-center rounded-sm px-2 py-2 text-sm text-destructive hover:bg-accent" onClick={() => { setOpenActionsId(null); setDeleting(p); }}>
                          <Trash2 className="mr-2 h-4 w-4" />Deletar
                        </button>
                      </div>, document.body
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {!loading && pericias.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <p className="text-xs text-muted-foreground">Página {page} de {lastPage}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Anterior</Button>
              <Button size="sm" variant="outline" disabled={page >= lastPage} onClick={() => setPage((p) => Math.min(lastPage, p + 1))}>Próxima</Button>
            </div>
          </div>
        )}
      </div>
      <PdfPreview document={preview} onClose={() => setPreview(undefined)} title="Prévia da perícia" />
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => { if (!open && !deletingBusy) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Excluir perícia?</AlertDialogTitle><AlertDialogDescription>Esta ação é permanente. Perícias vinculadas a serviços ou em execução não podem ser excluídas.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={deletingBusy}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={deletingBusy} onClick={(event) => { event.preventDefault(); void deleteInspection(); }}> {deletingBusy ? "Excluindo..." : "Excluir perícia"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
