import { useListState } from "@/hooks/useListState";
import { AppLayout } from "@/components/layout/AppLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Payables } from "./tabs/Payables";
import { Receivables } from "./tabs/Receivables";

export default function Faturas() {
  const [tab, setTab] = useListState<string>("faturas:tab", "entrada");
  return <AppLayout title="Faturas">
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="entrada">Entrada</TabsTrigger>
        <TabsTrigger value="saida">Saída</TabsTrigger>
      </TabsList>
      <TabsContent value="entrada"><Payables invoicesOnly /></TabsContent>
      <TabsContent value="saida"><Receivables invoicesOnly /></TabsContent>
    </Tabs>
  </AppLayout>;
}
