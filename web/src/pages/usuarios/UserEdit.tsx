import AppSettings from "./components/AppSettings";
import { InspectionSettings } from "../pericias/InspectionSettings";
import { useEffect, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { userService } from "@/services/userService";
import type { AppUser } from "@/types/user";
import OficinaProfileTab from "./components/OficinaProfileTab";
import OficinaDocumentsTab from "./components/OficinaDocumentsTab";
import OficinaSettingsTab from "./components/OficinaSettingsTab";
import TecnicoProfileTab from "./components/TecnicoProfileTab";
import TecnicoDocumentsTab from "./components/TecnicoDocumentsTab";

export default function UserEdit() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { id = "" } = useParams();
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState("perfil");
  const [profileActions, setProfileActions] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setNotFound(false);
    userService.show(id).then((data) => { if (!cancelled) setUser(data); }).catch(() => { if (!cancelled) setNotFound(true); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id]);

  const returnType = state?.returnType ?? user?.profile ?? "TECNICO";
  const backToUsers = () => navigate(`/usuarios?tipo=${encodeURIComponent(returnType)}`);

  if (loading) return <AppLayout title="Usuário"><div className="flex justify-center py-16"><Spinner className="w-8 h-8" /></div></AppLayout>;
  if (notFound || !user) return <AppLayout title="Usuário não encontrado"><Button variant="outline" onClick={backToUsers}><ArrowLeft className="w-4 h-4 mr-2" />Voltar</Button></AppLayout>;

  const isTech = user.profile === "TECNICO";
  const displayName = user.name || user.tradeName || user.nickname || user.email;
  const isActive = user.status === "ativo";

  return <AppLayout title="Usuário" subtitle={displayName}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <Button variant="ghost" size="sm" onClick={backToUsers} ><ArrowLeft className="w-4 h-4 mr-2" />Voltar para usuários</Button>
    {isTech && tab === "perfil" && <div ref={setProfileActions} className="ml-auto" />}
    </div>
    <div className={`bg-card border border-border rounded-2xl p-4 sm:p-6 ${!isTech && tab === "documentos" ? "lg:w-1/2" : ""}`}>
      {!isTech && tab === "perfil" && <div ref={setProfileActions} className="mb-4" />}
      <Tabs value={tab} onValueChange={setTab}>
        <div className="space-y-4 rounded-md border border-border p-3 sm:p-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--app-accent))] text-lg font-bold text-black">
              {displayName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="break-words text-lg font-semibold">{displayName}</h2>
              <div className="mt-1 flex flex-wrap gap-2">
                <Badge variant={isTech ? "secondary" : "outline"}>{isTech ? "Técnico" : "Oficina"}</Badge>
                {isActive
                  ? <Badge className="border-transparent bg-emerald-500/15 text-emerald-500">Ativo</Badge>
                  : <Badge variant="secondary">Suspenso</Badge>}
              </div>
            </div>
          </div>
          <TabsList className="flex flex-wrap h-auto">
            <TabsTrigger value="perfil">Perfil</TabsTrigger>
            <TabsTrigger value="documentos">Documentos</TabsTrigger>
            <TabsTrigger value="configuracoes">Configurações</TabsTrigger>
          </TabsList>
          {tab === "perfil" && (
            <p className="text-xs text-muted-foreground">Preenchimento do perfil: {user.profileCompletionPercent ?? 0}%</p>
          )}
        </div>
        <TabsContent value="perfil" className="mt-6">{isTech ? <TecnicoProfileTab user={user} onUserUpdated={setUser} topActionsTarget={profileActions} /> : <OficinaProfileTab user={user} onUserUpdated={setUser} topActionsTarget={profileActions} />}</TabsContent>
        <TabsContent value="documentos" className="mt-6">{isTech ? <TecnicoDocumentsTab userId={user.id} /> : <OficinaDocumentsTab userId={user.id} />}</TabsContent>
        <TabsContent value="configuracoes" className="mt-6 space-y-4"><AppSettings key={"app-" + user.id} userId={user.id} technician={isTech} /><InspectionSettings key={user.id} userId={user.id} />{!isTech && <OficinaSettingsTab userId={user.id} />}</TabsContent>
      </Tabs>
    </div>
  </AppLayout>;
}
