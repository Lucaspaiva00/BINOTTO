import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { payableService } from "@/services/payableService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";

export function PayableDeleteAction({ id, linked, onRemoved }: { id: number; linked?: boolean; onRemoved: () => void }) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function remove(deleteService: boolean) {
    if (deleting) return;
    setDeleting(true);
    try {
      const { message } = await payableService.remove(id, deleteService);
      toast.success(message);
      setOpen(false);
      onRemoved();
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setDeleting(false);
    }
  }

  return <AlertDialog open={open} onOpenChange={(value) => { if (!deleting) setOpen(value); }}>
    <AlertDialogTrigger asChild><Button variant="destructive">Excluir lançamento</Button></AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
        <AlertDialogDescription>
          A exclusão é definitiva. {linked && "O serviço só pode ser excluído se não houver outras movimentações financeiras ou perícias vinculadas."}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
        <AlertDialogAction disabled={deleting} onClick={(event) => { event.preventDefault(); void remove(false); }}>Excluir lançamento</AlertDialogAction>
        {linked && <AlertDialogAction disabled={deleting} className="bg-destructive text-destructive-foreground"
          onClick={(event) => { event.preventDefault(); void remove(true); }}>Excluir lançamento e serviço</AlertDialogAction>}
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
