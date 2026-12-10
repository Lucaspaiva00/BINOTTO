import { useEffect, useMemo, useState } from "react";
import { CalendarDays, CalendarRange, Wallet } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { api } from "@/services/api/client";
import { receivableService } from "@/services/receivableService";
import { formatCurrency } from "@/utils/currency";
import type { Receivable } from "@/types/finance";

const MAX_PAGES = 100;
const PAGE_SIZE = 100;
type Billing = { year: number; billedAmount: number };

export default function Dashboard() {
  const year = new Date().getFullYear();
  const [billing, setBilling] = useState<Billing | null>(null);
  const [entries, setEntries] = useState<Receivable[]>([]);
  const [loading, setLoading] = useState(true);
  const [incomplete, setIncomplete] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [annual, first] = await Promise.all([
          api.get<Billing>("/dashboard/faturamento"),
          receivableService.list({ page: 1, per_page: PAGE_SIZE }),
        ]);
        const all = [...first.data];
        const pages = first.meta.last_page;
        for (let page = 2; page <= Math.min(pages, MAX_PAGES); page++) {
          const result = await receivableService.list({ page, per_page: PAGE_SIZE });
          all.push(...result.data);
        }
        if (!cancelled) {
          setBilling(annual.data);
          setEntries(all);
          setIncomplete(pages > MAX_PAGES);
        }
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  const stats = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const monthlyTotals = Array<number>(12).fill(0);
    let month = 0;
    let week = 0;
    for (const item of entries) {
      if (!["emitida", "enviada", "paga"].includes(item.invoiceStatus ?? "") || item.status === "cancelado") continue;
      const raw = item.issueDate;
      if (!raw) continue;
      const issued = new Date(raw.slice(0, 10) + "T00:00:00");
      if (Number.isNaN(issued.getTime()) || issued > today) continue;
      const amount = Number(item.serviceAmount) || 0;
      const y = issued.getFullYear();
      if (y === now.getFullYear()) {
        monthlyTotals[issued.getMonth()] += amount;
        if (issued.getMonth() === now.getMonth()) month += amount;
      }
      if (issued >= weekStart) week += amount;
    }
    return { month, week, monthlyTotals };
  }, [entries]);

  return (
    <AppLayout title="Dashboard" subtitle="Faturamento real da plataforma">
      {error && <p role="alert" className="mb-4 text-sm text-destructive">Não foi possível consultar o faturamento. Nenhum valor estimado foi exibido.</p>}
      {incomplete && <p role="alert" className="mb-4 text-sm text-amber-600">Existem lançamentos adicionais. Os valores semanal e mensal podem estar incompletos.</p>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <div className="w-full space-y-4 rounded-2xl border border-border bg-card p-5">
        {[
          { label: `Faturamento ${year}`, value: billing?.billedAmount, icon: Wallet },
          { label: `Faturamento ${new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(new Date())}`, value: stats.month, icon: CalendarRange },
          { label: "Faturamento semanal", value: stats.week, icon: CalendarDays },
        ].map(({ label, value, icon: Icon }, index) => (
          <div key={label}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">{label}</p><Icon className="w-5 h-5 text-muted-foreground" />
            </div>
            <p className={`mt-3 font-semibold tracking-tight tabular-nums ${index === 0 ? "text-4xl md:text-5xl" : index === 1 ? "text-3xl md:text-4xl" : "text-xl md:text-2xl"}`}>{loading || error ? "—" : formatCurrency(value ?? 0)}</p>
          </div>
        ))}
      </div>
      <section className="min-w-0 rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">Faturamento mensal de {year}</h2>
        <div className="mt-4 overflow-x-auto">
          <div className="grid min-w-[30rem] grid-cols-12 gap-2">
            {stats.monthlyTotals.map((amount, index) => {
              const month = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(new Date(year, index, 1));
              const value = loading || error ? "—" : formatCurrency(amount);
              const height = loading || error ? 0 : Math.max(0, amount / Math.max(1, ...stats.monthlyTotals) * 100);
              return <div key={index} title={`${month} ${value}`} aria-label={`${month} ${value}`} className="text-center text-xs">
                <div className="flex h-32 items-end overflow-hidden rounded bg-muted/40">
                  <div className="w-full rounded-t bg-[hsl(var(--app-accent))]" style={{ height: `${height}%` }} />
                </div>
                <span className="mt-1 block">{month}</span>
              </div>;
            })}
          </div>
        </div>
      </section>
      </div>
    </AppLayout>
  );
}
