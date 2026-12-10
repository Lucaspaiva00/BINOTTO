import { toast } from "sonner";
import { serviceService } from "@/services/serviceService";

export async function downloadServicePdf(id: number) {
  const notification = toast.loading("Gerando PDF do serviço…");
  try {
    const pdf = await serviceService.downloadPdf(id);
    if (!pdf.size || await pdf.slice(0, 5).text() !== "%PDF-") {
      throw new Error("Resposta inválida ao gerar PDF.");
    }
    const url = URL.createObjectURL(pdf);
    const link = document.createElement("a");
    link.href = url;
    link.download = `servico-${id}.pdf`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("PDF do serviço gerado.", { id: notification });
  } catch {
    toast.error("Não foi possível gerar o PDF do serviço.", { id: notification });
  }
}
