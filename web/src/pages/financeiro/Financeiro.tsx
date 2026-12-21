import { useListState } from "@/hooks/useListState";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { receivableService } from "@/services/receivableService";
import { payableService } from "@/services/payableService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import type { Receivable, Payable } from "@/types/finance";
import { Receivables } from "./tabs/Receivables";
import { Payables } from "./tabs/Payables";
import { CashFlow } from "./tabs/CashFlow";
import { Reports } from "./tabs/Reports";
import { FINANCE_TABS, getFinanceTabs } from "@/constants/financeTabPreferences";

export default function Financeiro() {
  const [tab, setTab] = useListState<string>("financeiro:tab", getFinanceTabs()[0] ?? "receber");
  const [tabOrder] = useState(getFinanceTabs);
  const [reportData, setReportData] = useState<{receivables: Receivable[]; payables: Payable[]; complete: boolean} | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  useEffect(() => {
    if (tab !== "relatorios") return;
    let cancelled = false;
    async function load() {
      setReportLoading(true);
      try {
        async function allPages<T>(fetchPage: (page: number) => Promise<{data: T[]; meta: {last_page: number}}>): Promise<{items: T[]; complete: boolean}> {
          const first = await fetchPage(1);
          const items = [...first.data];
          const limit = 100;
          for (let page = 2; page <= Math.min(first.meta.last_page, limit); page++) {
            const result = await fetchPage(page);
            items.push(...result.data);
          }
          return { items, complete: first.meta.last_page <= limit };
        }
        const [r, p] = await Promise.all([
          allPages(page => receivableService.list({page, per_page: 100})),
          allPages(page => payableService.list({page, per_page: 100})),
        ]);
        if (!cancelled) setReportData({
          receivables: r.items, payables: p.items,
          complete: r.complete && p.complete,
        });
      } catch (error) {
        if (!cancelled) { setReportData(null); toast.error(getApiErrorMessage(error)); }
      } finally { if (!cancelled) setReportLoading(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, [tab]);

  return (
    <AppLayout title="Financeiro" subtitle="Contas, fluxo de caixa e relatórios">
      <Tabs value={tab} onValueChange={setTab}>
        <div className="overflow-x-auto mb-4">
          <TabsList>
            {tabOrder.map(id => <TabsTrigger key={id} value={id}>{FINANCE_TABS.find(item => item.id === id)?.label}</TabsTrigger>)}
          </TabsList>
        </div>
        <TabsContent value="receber"><Receivables /></TabsContent>
        <TabsContent value="pagar"><Payables /></TabsContent>
        <TabsContent value="fluxo"><CashFlow /></TabsContent>
        <TabsContent value="relatorios">
          {reportLoading ? <p className="p-6 text-sm text-muted-foreground">Carregando lançamentos reais...</p> :
            reportData ? <Reports receivables={reportData.receivables} payables={reportData.payables} complete={reportData.complete} /> :
            <p className="p-6 text-sm text-destructive">Não foi possível carregar os dados reais. Nenhum relatório foi calculado.</p>}
        </TabsContent>
      </Tabs>
    </AppLayout>
  );
}
