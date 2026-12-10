import { AppLayout } from "@/components/layout/AppLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Payables } from "./tabs/Payables";
import { Receivables } from "./tabs/Receivables";

export default function Faturas() {
  return <AppLayout title="Faturas">
    <Tabs defaultValue="entrada">
      <TabsList>
        <TabsTrigger value="entrada">Entrada</TabsTrigger>
        <TabsTrigger value="saida">Saída</TabsTrigger>
      </TabsList>
      <TabsContent value="entrada"><Payables invoicesOnly /></TabsContent>
      <TabsContent value="saida"><Receivables invoicesOnly /></TabsContent>
    </Tabs>
  </AppLayout>;
}
