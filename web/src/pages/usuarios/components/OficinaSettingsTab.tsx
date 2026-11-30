import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { userService } from "@/services/userService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import OficinaSupportTab from "./OficinaSupportTab";
import UserDeleteAction from "./UserDeleteAction";

type Props = { userId: number };

export default function OficinaSettingsTab({ userId }: Props) {
  const [pricing, setPricing] = useState({ repairPrice: "", repairAw: "", repairTechnicianPrice: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    userService.show(userId).then((user) => setPricing({
      repairPrice: user.repairPrice == null ? "" : String(user.repairPrice),
      repairAw: user.repairAw == null ? "" : String(user.repairAw),
      repairTechnicianPrice: user.repairTechnicianPrice == null ? "" : String(user.repairTechnicianPrice),
    })).catch((error) => toast.error(getApiErrorMessage(error))).finally(() => setLoading(false));
  }, [userId]);
  async function savePricing(event: React.FormEvent) {
    event.preventDefault(); setSaving(true);
    try {
      await userService.update(userId, {
        preco_reparacao: pricing.repairPrice === "" ? null : Number(pricing.repairPrice),
        aw_reparacao: pricing.repairAw === "" ? null : Number(pricing.repairAw),
        preco_tecnico_reparacao: pricing.repairTechnicianPrice === "" ? null : Number(pricing.repairTechnicianPrice),
      });
      toast.success("Precificação salva.");
    } catch (error) { toast.error(getApiErrorMessage(error)); }
    finally { setSaving(false); }
  }
  return <div className="space-y-8">
    <section className="space-y-4">
      <h2 className="font-semibold text-lg">Precificação</h2>
      {loading ? <Spinner className="size-5" /> : <form onSubmit={savePricing} className="max-w-3xl space-y-5 rounded-xl border p-4">
        <h3 className="font-medium">Reparação</h3>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2"><Label htmlFor="repair-price">Valor</Label><Input id="repair-price" type="number" min="0" step="0.01" value={pricing.repairPrice} onChange={(e) => setPricing((p) => ({ ...p, repairPrice: e.target.value }))} /></div>
          <div className="space-y-2"><Label htmlFor="repair-aw">AW / x 0.0</Label><Input id="repair-aw" type="number" min="0" step="0.1" value={pricing.repairAw} onChange={(e) => setPricing((p) => ({ ...p, repairAw: e.target.value }))} /></div>
          <div className="space-y-2"><Label htmlFor="repair-tech-price">Técnico</Label><Input id="repair-tech-price" type="number" min="0" step="0.01" value={pricing.repairTechnicianPrice} onChange={(e) => setPricing((p) => ({ ...p, repairTechnicianPrice: e.target.value }))} /></div>
        </div>
        <Button type="submit" disabled={saving}>{saving ? "Salvando..." : "Salvar precificação"}</Button>
      </form>}
    </section>
    <UserDeleteAction userId={userId} />
    <section className="border-t border-border pt-6">
      <h2 className="font-semibold text-lg mb-4">Suporte</h2>
      <OficinaSupportTab userId={userId} />
    </section>
  </div>;
}
