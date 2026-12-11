import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { userService, type Inspector, type InspectorProfile } from "@/services/userService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";

export const inspectorFields = {
  apelido: "Apelido", cidade: "Cidade", pais: "País", cpf: "CPF", telefone: "Telefone",
  email: "E-mail", nome_empresa: "Nome da empresa", razao_social: "Razão social", cnpj: "CNPJ",
} as const;

export function InspectorProfileDialog({ inspector, onClose, onSaved }: {
  inspector: Inspector;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [profile, setProfile] = useState<InspectorProfile>(inspector.perfil ?? {});
  const [saving, setSaving] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await userService.updateInspector(inspector.id, profile);
      toast.success("Cadastro do perito atualizado.");
      onSaved();
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
    <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{inspector.nome}</DialogTitle></DialogHeader>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {(Object.keys(inspectorFields) as (keyof typeof inspectorFields)[]).map((key) =>
            <div key={key} className="space-y-2">
              <Label htmlFor={key}>{inspectorFields[key]}</Label>
              <Input id={key} type={key === "email" ? "email" : "text"} value={profile[key] ?? ""}
                onChange={(event) => setProfile({ ...profile, [key]: event.target.value })} />
            </div>,
          )}
          <div className="space-y-2">
            <Label htmlFor="inspector-status">Status</Label>
            <select id="inspector-status" className="h-9 w-full rounded-md border bg-background px-2"
              value={profile.status ?? ""} onChange={(event) => setProfile({ ...profile, status: event.target.value || null })}>
              <option value="">Não informado</option><option value="ativo">Ativo</option><option value="desativado">Suspenso</option>
            </select>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" disabled={saving}>Salvar</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
