import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useEffect, useState, type SetStateAction } from "react";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/services/api/client";
import type { Payable, Receivable, InvoiceTotals } from "@/types/finance";

type Row = Payable | Receivable;
type Selection = Map<number, Row>;

export function eligible(row: Row) {
  return row.serviceId != null && row.status !== "cancelado";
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

export function InvoiceFooter({ invoicesOnly, selection, totals, kind, loading, clear }: {
  invoicesOnly: boolean;
  selection: Selection;
  totals: InvoiceTotals;
  kind: "entrada" | "saida";
  loading: boolean;
  clear: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string>();
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const selected: InvoiceTotals = {};
  for (const item of selection.values()) {
    const code = item.currency || "EUR";
    selected[code] ??= { value: 0, vat: 0 };
    selected[code].value += Math.round(("amountDue" in item ? item.amountDue : item.serviceAmount) * 100);
    selected[code].vat += Math.round((item.vat ?? 0) * 100);
  }
  async function generate() {
    if (busy || !selection.size || loading) return;
    setBusy(true);
    try {
      const { data } = await api.post<Blob>("/faturas/consolidada", {
        tipo: kind, ids: [...selection.keys()],
      }, { responseType: "blob" });
      if ((await data.slice(0, 5).text()) !== "%PDF-") throw new Error();
      setPreview(URL.createObjectURL(new Blob([data], { type: "application/pdf" })));
    } catch {
      toast.error("Não foi possível gerar o PDF. Atualize a lista e confira a seleção.");
    } finally { setBusy(false); }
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
      <Dialog open={!!preview} onOpenChange={open => { if (!open) setPreview(undefined); }}>
        <DialogContent className="flex h-[90dvh] w-[95vw] max-w-5xl flex-col sm:max-w-5xl">
          <DialogTitle>Prévia da fatura</DialogTitle>
          <DialogDescription>Confira os serviços e valores. Esta prévia não registra emissão nem baixa.</DialogDescription>
          {preview && <>
            <iframe title="Prévia da fatura" className="min-h-0 w-full flex-1 rounded border" src={preview} />
            <Button asChild className="self-end">
              <a href={preview} download={`fatura-${kind}-${new Date().toISOString().slice(0, 10)}.pdf`}>Baixar PDF</a>
            </Button>
          </>}
        </DialogContent>
      </Dialog>
    </div>
  </div>;
}
