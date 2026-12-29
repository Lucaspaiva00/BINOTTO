import { PdfPreview, type PdfDocument } from "@/components/ui/pdf-preview";
import { useState, type SetStateAction } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useListState } from "@/hooks/useListState";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/services/api/client";
import type { Payable, Receivable, InvoiceTotals } from "@/types/finance";

type Row = Payable | Receivable;
type Selection = Map<number, Row>;

export function eligible(row: Row) {
  return row.serviceId != null && row.status !== "cancelado" && !row.invoiceNumber && !row.invoiceAttachment && !row.invoice;
}

export function useSelection(items: Row[]) {
  const [selection, setSelection] = useState<Selection>(new Map());
  function setSelectedIds(action: SetStateAction<number[]>) {
    setSelection(old => {
      const ids = typeof action === "function" ? action([...old.keys()]) : action;
      const next: Selection = new Map();
      for (const id of ids) {
        const row = items.find(item => item.id === id) ?? old.get(id);
        if (row) next.set(id, row);
      }
      return next;
    });
  }
  return { selection, selectedIds: [...selection.keys()], setSelectedIds };
}

export function amount(code: string, cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: /^[A-Z]{3}$/.test(code) ? code : "EUR" }).format(cents / 100);
}

type InvoiceResponse = { numero_fatura: string; pdf: string; filename: string; token?: string };
function pdfDocument(data: InvoiceResponse): PdfDocument {
  const bytes = Uint8Array.from(atob(data.pdf), char => char.charCodeAt(0));
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") throw new Error("PDF inválido.");
  return { blob: new Blob([bytes], { type: "application/pdf" }), filename: data.filename };
}
export function InvoiceFooter({ invoicesOnly, selection, totals, kind, loading, clear, onConfirmed }: {
  invoicesOnly: boolean;
  selection: Selection;
  totals: InvoiceTotals;
  kind: "entrada" | "saida";
  loading: boolean;
  clear: () => void;
  onConfirmed: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PdfDocument>();
  const [draft, setDraft] = useState<{ token: string; number: string; ids: number[] }>();
  const [number, setNumber] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const [, setInvoiceTab] = useListState<string>("faturas:tab", "saida");
  const [, setInvoicePage] = useListState<number>(`faturas:${kind}:page`, 1);
  const [confirming, setConfirming] = useState(false);
  const selected: InvoiceTotals = {};
  for (const item of selection.values()) {
    const code = item.currency || "EUR";
    selected[code] ??= { value: 0, vat: 0 };
    selected[code].value += Math.round(("amountDue" in item ? item.amountDue : item.serviceAmount) * 100);
    selected[code].vat += Math.round((item.vat ?? 0) * 100);
  }
  async function prepare(ids: number[], invoiceNumber?: string) {
    setBusy(true);
    try {
      const { data } = await api.post<InvoiceResponse>("/faturas/consolidada/preparar", {
        tipo: kind, ids, numero_fatura: invoiceNumber || undefined,
      });
      if (!data.token) throw new Error("Prévia inválida.");
      setPreview(pdfDocument(data));
      setDraft({ token: data.token, number: data.numero_fatura, ids });
      setNumber(data.numero_fatura);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally { setBusy(false); }
  }
  function generate() {
    if (busy || !selection.size || loading) return;
    if ([...selection.values()].some(row => !eligible(row))) {
      toast.error("Atualize a lista e selecione apenas serviços sem fatura.");
      return;
    }
    void prepare([...selection.keys()]);
  }
  function closePreview() {
    if (busy || confirming) return;
    setPreview(undefined);
    setDraft(undefined);
    setNumber("");
  }
  async function confirm() {
    if (!draft || !number.trim() || number.trim() !== draft.number || busy || confirming) return;
    setConfirming(true);
    try {
      const { data } = await api.post<InvoiceResponse>("/faturas/consolidada/confirmar", { token: draft.token });
      setPreview(undefined);
      setDraft(undefined);
      setNumber("");
      setInvoiceTab(kind);
      setInvoicePage(1);
      clear();
      onConfirmed();
      if (location.pathname !== "/financeiro") navigate("/financeiro");
      toast.success(`Fatura ${data.numero_fatura} confirmada.`);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally { setConfirming(false); }
  }
  return <div className="flex flex-wrap items-center justify-between gap-4 border-t-2 bg-muted/40 p-4">
    {(invoicesOnly || selection.size > 0) && <div aria-live="polite">
      <strong>{selection.size ? `Total selecionado (${selection.size})` : "Total filtrado"}</strong>
      {Object.entries(selection.size ? selected : totals).map(([code, sum]) =>
        <div key={code} className="flex flex-wrap gap-4 tabular-nums">
          <span>Valor {amount(code, sum.value)}</span><span>IVA {amount(code, sum.vat)}</span>
          <strong>Total {amount(code, sum.value + sum.vat)}</strong>
        </div>)}
      {!selection.size && !Object.keys(totals).length && !loading && <div>—</div>}
    </div>}
    <div className="ml-auto flex items-center gap-2">
      {selection.size > 0 && <Button variant="ghost" onClick={clear}>Limpar seleção</Button>}
      {!invoicesOnly && <Button onClick={generate} disabled={loading || busy || selection.size === 0}>
        <FileText className="size-4" />{busy ? "Gerando PDF…" : "Gerar fatura"}
      </Button>}
      <PdfPreview document={preview} onClose={closePreview}
        title="Prévia da fatura"
        busy={busy || confirming}
        shareDisabled={!draft?.number || draft.number !== number.trim()}
        controls={draft && <>
          <label htmlFor="invoice-confirm-number" className="text-sm font-medium">Nº da fatura</label>
          <input id="invoice-confirm-number" type="text" value={number} maxLength={100}
            onChange={event => setNumber(event.target.value)} placeholder="Ex.: 73/2026"
            disabled={busy || confirming} className="h-9 w-36 rounded-md border bg-background px-3 text-sm" />
          {(!draft.number || number.trim() !== draft.number) && <Button variant="outline"
            disabled={!number.trim() || busy || confirming} onClick={() => void prepare(draft.ids, number.trim())}>Atualizar prévia</Button>}
        </>}
        confirmAction={<Button
          disabled={!draft || !draft.number || number.trim() !== draft.number || busy || confirming}
          onClick={() => void confirm()}>{confirming ? "Confirmando…" : "Confirmar"}</Button>}
      />
    </div>
  </div>;
}
