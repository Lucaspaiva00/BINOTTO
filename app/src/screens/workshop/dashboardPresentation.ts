// Presentation rules for the CLIENT dashboard only. No changes to technician views.
export type WorkshopDashboardTab = "confirm" | "pending" | "history";
export type WorkshopCardKind = "request" | "completed" | "execution";

export function workshopCardKind(status: string): WorkshopCardKind {
  if (status === "concluido") return "completed";
  if (["em_execucao", "finalizado", "retrabalho", "aguardando_aprovacao"].includes(status)) return "execution";
  return "request";
}

export function workshopPendingGroup(tab: WorkshopDashboardTab) {
  return tab === "confirm" ? "confirmar" : "solicitado";
}

export function workshopQuantityLabel(service: any, cars: string, days: string) {
  const quantity = service.quantidade;
  if (quantity === null || quantity === undefined || String(quantity).trim() === "" || Number(quantity) <= 0) return "—";
  return `${quantity} ${service.quantidade_tipo === "dias" ? days : cars}`;
}

export function workshopServiceInfo(service: any) {
  const vehicle = service.primeiro_veiculo;
  const inspection = service.ultima_pericia;
  const model = [vehicle, inspection, service].map(record =>
    record && ([record.marca, record.modelo].map(v => String(v ?? "").trim()).filter(Boolean).join(" ") ||
      String(record.marca_modelo ?? "").trim())
  ).find(Boolean) || "—";
  return {
    model,
    plate: vehicle?.placa || inspection?.placa || service.placa || "—",
    technician: service.tecnico?.nome_completo || service.tecnico_nome_manual || "—",
    date: service.data_inicio || service.created_at || null,
    price: service.valor_total,
    currency: service.moeda || "EUR",
  };
}

export function workshopRepairRows(service: any) {
  const actual = service?.primeiro_veiculo?.reparos_execucao;
  const requested = service?.reparos_necessarios ?? service?.ultima_pericia?.reparos_necessarios;
  const repairs = Array.isArray(actual) && actual.length ? actual : requested;
  // One row per actual part; no inferred damage, no truncated repair list.
  const rows = new Map<string, { part: string; type: string; dents: number | null }>();
  for (const item of Array.isArray(repairs) ? repairs : []) {
    const part = String(item?.peca || "");
    const type = String(item?.tipoReparo || item?.tipo_reparo || "").toUpperCase();
    if (!part || !type) continue;
    const count = item.quantidadeAmassados;
    const specs = item.especificacoes;
    const specCounts = [specs?.amassadosMenor25, specs?.amassados25a50, specs?.amassadosMaior50];
    const dents = specCounts.some(v => v != null)
      ? specCounts.reduce((sum: number, v) => sum + (Number(v) || 0), 0)
      : count == null ? null : Number(count);
    rows.set(part, { part, type, dents });
  }
  return [...rows.values()];
}
