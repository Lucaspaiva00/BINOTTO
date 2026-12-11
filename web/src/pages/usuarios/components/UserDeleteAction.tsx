import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { userService } from "@/services/userService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";

type Props = { userId: number; technician?: boolean };

export default function UserDeleteAction({ userId, technician = false }: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [adminPassword, setAdminPassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!adminPassword.trim()) {
      toast.error("Informe a senha do administrador para excluir o cadastro.");
      return;
    }
    setDeleting(true);
    try {
      const { message } = await userService.delete(userId, adminPassword);
      toast.success(message);
      setOpen(false);
      navigate("/usuarios");
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setDeleting(false);
      setAdminPassword("");
    }
  }

  const accountLabel = technician ? "técnico" : "cliente";

  return <section className="space-y-3 rounded-xl border border-destructive/30 p-4">
    <div>
      <h3 className="font-semibold">Excluir cadastro</h3>
      <p className="text-sm text-muted-foreground mt-1">O cadastro será removido da lista. A confirmação exige a senha do administrador.</p>
    </div>
    <Button type="button" variant="destructive" onClick={() => setOpen(true)}>Deletar</Button>
    <AlertDialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setAdminPassword(""); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Deletar este {accountLabel}?</AlertDialogTitle>
          <AlertDialogDescription>O {accountLabel} será removido da lista de usuários. Essa ação exige a senha do administrador.</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2 py-2"><Label>Senha do administrador</Label><Input type="password" value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} autoComplete="current-password" /></div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deleting} onClick={(event) => { event.preventDefault(); void handleDelete(); }}>{deleting ? "Excluindo..." : `Deletar ${accountLabel}`}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}
