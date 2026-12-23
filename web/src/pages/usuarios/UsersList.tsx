import { FilterSearch, FilterSelect } from "@/components/ui/filter-search";
import { createPortal } from "react-dom";
import UserSuspendAction from "./components/UserSuspendAction";
import { InspectorProfileDialog, inspectorFields } from "./components/InspectorProfileDialog";
import { ColumnFilter } from "@/components/ui/column-filter";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Menu, Plus, Pencil, CirclePause, CirclePlay } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { userService, type Inspector, type InspectorProfile } from "@/services/userService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import { COMMON_COUNTRIES } from "@/constants/countries";
import type { AppUser, UserType, UserStatus } from "@/types/user";
import { getUserColumns, USER_COLUMNS, type UserColumn } from "@/constants/userColumnPreferences";

type TypeFilter = "all" | "PERITO" | UserType;
type StatusFilter = "all" | UserStatus;

const PER_PAGE = 20;
const userFilters = { id: "id", responsible: "responsavel", legalName: "razao_social", cnpj: "cnpj", company: "nome_empresa", nickname: "apelido", cpf: "cpf", completion: "cadastro", phone: "telefone", email: "email" } as const;
const stickyMenu = "sticky right-0 z-10 border-l bg-card text-right";

export default function UsersList() {
  const [suspending, setSuspending] = useState<AppUser | null>(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0, transform: "none" });
  const [menuId, setMenuId] = useState<AppUser["id"] | null>(null);
  const navigate = useNavigate();
  function showActions(id: AppUser["id"], element: HTMLElement) {
    const rect = element.getBoundingClientRect();
    setMenuPosition({ top: rect.bottom + 106 > window.innerHeight ? rect.top : rect.bottom, transform: rect.bottom + 106 > window.innerHeight ? "translateY(-100%)" : "none", left: Math.max(4, rect.right - 160) });
    setMenuId(id);
  }
  useEffect(() => {
    const close = () => setMenuId(null);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, []);
  const [params, setParams] = useSearchParams();
  const requestedType = params.get("tipo");
  const type: TypeFilter = requestedType === "OFICINA" || requestedType === "PERITO" || requestedType === "all" ? requestedType : "TECNICO";
  const [status, setStatus] = useState<StatusFilter>("all");
  const [country, setCountry] = useState<string>("all");
  const [city, setCity] = useState("");
  const [fields, setFields] = useState<Partial<Record<keyof typeof userFilters, string>>>({});
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [inspectors, setInspectors] = useState<Inspector[]>([]);
  const [editingInspector, setEditingInspector] = useState<Inspector | null>(null);
  const [inspectorReload, reloadInspectors] = useState(0);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const columnsProfile = type === "OFICINA" || type === "PERITO" ? type : "TECNICO";
  const columns = getUserColumns(columnsProfile);

  useEffect(() => {
    let cancelled = false;

    async function loadUsers() {
      setLoading(true);
      try {
        if (type === "PERITO") {
          const records = await userService.listInspectors(query.trim(), fields.id?.replace(/^#/, ""));
          const data = records.filter((record) =>
            (!city || matches(inspectorValue(record, "city"), city)) &&
            (!country || country === "all" || matches(inspectorValue(record, "country"), country)) &&
            (status === "all" || record.perfil?.status === status) &&
            Object.entries(fields).every(([key, value]) => !value || key === "id" ||
              (key === "completion" ? inspectorValue(record, "completion") === Number(value) : matches(inspectorValue(record, key as UserColumn), value))),
          );
          if (!cancelled) { setInspectors(data); setUsers([]); setTotal(data.length); setLastPage(1); }
          return;
        }
        const [response, matchingInspectors] = await Promise.all([userService.list({
          page,
          ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [userFilters[key as keyof typeof userFilters], value || undefined])),
          per_page: PER_PAGE,
          perfil: type === "all" ? undefined : type,
          status: status === "all" ? undefined : status,
          pais: country === "all" ? undefined : country,
          cidade: city.trim() || undefined,
          busca: query.trim() || undefined,
        }), type === "all" && status === "all" && country === "all" && !city.trim() && !Object.values(fields).some(Boolean)
          ? userService.listInspectors(query.trim()) : Promise.resolve([])]);
        if (cancelled) return;
        setUsers(response.data);
        setInspectors(matchingInspectors);
        setLastPage(response.meta.last_page);
        setTotal(response.meta.total + matchingInspectors.length);
      } catch (error) {
        if (!cancelled) toast.error(getApiErrorMessage(error));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadUsers();
    return () => {
      cancelled = true;
    };
  }, [page, type, status, country, city, query, fields, inspectorReload]);

  function filter(label: string, value: string, update: (value: string) => void, options?: [string, string][]) {
    return <ColumnFilter label={label} active={Boolean(value && value !== "all")} onApply={data => {
      update(String(data?.get("filter") ?? (options ? "all" : "")).trim());
      setPage(1);
    }}>{options ? <FilterSelect name="filter" label={label} initial={value} allValue="all" options={options.map(([id,title])=>({value:id,label:title}))} /> : label === USER_COLUMNS.completion ? <Input name="filter" aria-label={label} defaultValue={value} type="number" min={0} max={100} /> : <FilterSearch name="filter" label={label} initial={value === "all" ? "" : value} load={async term => {
      const col = Object.entries(USER_COLUMNS).find(([_,name]) => name === label)?.[0] as UserColumn | undefined;
      if (!col) return [];
      if (type === "PERITO") {
        const records = await userService.listInspectors(col === "name" ? term : "");
        return records.map(r=>inspectorValue(r,col));
      }
      const key = col === "city" ? "cidade" : col === "country" ? "pais" : col === "name" || col === "client" ? "busca" : userFilters[col as keyof typeof userFilters];
      const res = await userService.list({perfil:type === "all" ? undefined : type, page:1, per_page:50, ...(key ? {[key]:term || undefined} : {})});
      return res.data.map(u=>userColumnValue(u,col));
    }} />}</ColumnFilter>;
  }

  return (
    <AppLayout title="Usuários" subtitle={`${total} resultado(s)`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <Tabs
          value={type}
          onValueChange={(v) => {
            setParams({ tipo: v }, { replace: true });
            setFields({});
            setQuery("");
            setStatus("all");
            setCountry("all");
            setCity("");
            setPage(1);
          }}
        >
          <TabsList className="h-9 text-sm">
            <TabsTrigger value="TECNICO">Técnico</TabsTrigger>
            <TabsTrigger value="OFICINA">Cliente</TabsTrigger>
            <TabsTrigger value="PERITO">Perito</TabsTrigger>
            <TabsTrigger value="all">Todos</TabsTrigger>
          </TabsList>
        </Tabs>

        <Button onClick={() => navigate("/usuarios/novo")}><Plus className="w-4 h-4 mr-1" />Novo usuário</Button>
      </div>

      <div className="bg-card border border-border rounded-2xl mt-4 overflow-x-auto">
        <Table className="min-w-max">
          <TableHeader>
            <TableRow>
              {columns.map((column) => <TableHead key={column}>{column === "city" ? filter("Cidade", city, setCity) : column === "country" ? filter("País", country, setCountry, type === "PERITO" ? undefined : COMMON_COUNTRIES.map(c => [c, c])) : column === "status" ? filter("Status", status, value => setStatus(value as StatusFilter), [["ativo", "Ativos"], ["desativado", "Suspensos"]]) : column === "name" || column === "client" ? filter(USER_COLUMNS[column], query, setQuery) : column in userFilters ? filter(USER_COLUMNS[column], fields[column as keyof typeof userFilters] ?? "", value => setFields(current => ({ ...current, [column]: value }))) : USER_COLUMNS[column]}</TableHead>)}
              <TableHead className={stickyMenu}>Menu</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={columns.length + 1} className="text-center py-10"><Spinner className="w-6 h-6 mx-auto" /></TableCell></TableRow>
            ) : users.length === 0 && inspectors.length === 0 ? (
              <TableRow><TableCell colSpan={columns.length + 1} className="text-center py-10 text-muted-foreground">Nenhum usuário encontrado.</TableCell></TableRow>
            ) : (
              <>{users.map((u) => (
                <TableRow key={u.id} onClick={() => navigate(`/usuarios/${u.id}`, { state: { returnType: type } })} className="cursor-pointer hover:bg-accent/50">
                  {columns.map((column) => <TableCell key={column}>{renderUserColumn(u, column)}</TableCell>)}
                  <TableCell className={stickyMenu} onClick={event => event.stopPropagation()}>
                    {(u.profile === "TECNICO" || u.profile === "OFICINA") ? (
                      <div className="inline-block text-left" onMouseLeave={() => setMenuId(null)}
                        onKeyDown={e => { if (e.key === "Escape") setMenuId(null); }}
                        onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget) && !e.relatedTarget?.closest("[data-tech-actions]")) setMenuId(null); }}>
                        <Button size="icon" variant="ghost" aria-expanded={menuId === u.id} aria-label={`Menu de ${u.name}`}
                          onMouseEnter={e => showActions(u.id, e.currentTarget)}
                          onClick={e => showActions(u.id, e.currentTarget)}><Menu className="size-4" /></Button>
                        {menuId === u.id && createPortal(
                          <div data-tech-actions className="fixed z-50 w-40 py-1" style={menuPosition}>
                            <div className="rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
                              <Button className="w-full justify-start" size="sm" variant="ghost" onClick={() => navigate(`/usuarios/${u.id}`, { state: { editProfile: true, returnType: type } })}><Pencil className="size-4" />Editar</Button>
                              <Button className={u.status === "ativo" ? "w-full justify-start text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300" : "w-full justify-start"} variant="ghost" size="sm" onClick={() => { setMenuId(null); setSuspending(u); }}>
                                {u.status === "ativo" ? <><CirclePause className="size-4" />Suspender</> : <><CirclePlay className="size-4" />Reativar</>}
                              </Button>
                            </div>
                          </div>, document.body)}
                      </div>
                    ) : <Button size="icon" variant="ghost" aria-label={`Abrir usuário ${u.name}`} onClick={event => { event.stopPropagation(); navigate(`/usuarios/${u.id}`, { state: { returnType: type } }); }}><Menu className="size-4" /></Button>}</TableCell>
                </TableRow>
              ))}
                {(type === "PERITO" || page === 1) && inspectors.map(inspector => <TableRow key={`inspector-${inspector.id}`}>
                  {columns.map((column) => <TableCell key={column}>{column === "id" ? `#${inspector.id}` : column === "name" ? <>{inspector.nome} <Badge variant="outline">Perito</Badge></> : column === "completion" ? `${inspectorValue(inspector, column)}%` : inspectorValue(inspector, column) ?? "—"}</TableCell>)}
                  <TableCell className={stickyMenu}><Button size="icon" variant="ghost" aria-label={`Abrir cadastro de ${inspector.nome}`} onClick={() => setEditingInspector(inspector)}><Menu className="size-4" /></Button></TableCell>
                </TableRow>)}
              </>
            )}
          </TableBody>
        </Table>

        {!loading && users.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <p className="text-xs text-muted-foreground">Página {page} de {lastPage}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Anterior</Button>
              <Button size="sm" variant="outline" disabled={page >= lastPage} onClick={() => setPage((p) => Math.min(lastPage, p + 1))}>Próxima</Button>
            </div>
          </div>
        )}
      </div>
      {editingInspector && <InspectorProfileDialog key={editingInspector.id} inspector={editingInspector}
        onClose={() => setEditingInspector(null)} onSaved={() => { setEditingInspector(null); reloadInspectors((value) => value + 1); }} />}
    {suspending && <UserSuspendAction user={suspending} dialogOnly onClose={() => setSuspending(null)}
        onUserUpdated={() => { setSuspending(null); reloadInspectors(n => n + 1); }} />}
    </AppLayout>
  );
}

function matches(value: string | number | null | undefined, search: string) {
  return String(value ?? "").toLocaleLowerCase().includes(search.toLocaleLowerCase());
}

function inspectorValue(inspector: Inspector, column: UserColumn) {
  const profile = inspector.perfil ?? {};
  if (column === "status") return profile.status === "ativo" ? "Ativo" : profile.status === "desativado" ? "Suspenso" : null;
  if (column === "completion") {
    const fields = [...Object.keys(inspectorFields), "status"] as (keyof InspectorProfile)[];
    return Math.round(100 * (1 + fields.filter((field) => profile[field]?.trim()).length) / (1 + fields.length));
  }
  const key = column === "city" ? "cidade" : column === "country" ? "pais" : userFilters[column as keyof typeof userFilters];
  return profile[key as keyof InspectorProfile];
}

function userColumnValue(user: AppUser, column: UserColumn) {
  const value: Partial<Record<UserColumn, string | number | null | undefined>> = {
    id: `#${user.id}`, name: user.name, nickname: user.nickname, client: user.tradeName ?? user.name,
    responsible: user.responsible, legalName: user.companyName, city: user.city, country: user.country,
    completion: user.profileCompletionPercent == null ? "—" : `${user.profileCompletionPercent}%`,
    cpf: user.profile === "TECNICO" ? user.document : null, phone: user.phoneNumber, email: user.email,
    cnpj: user.companyDocument ?? (user.profile === "OFICINA" ? user.document : null), company: user.tradeName,
  };
  return value[column];
}

function renderUserColumn(user: AppUser, column: UserColumn) {
  if (column === "status") return user.status === "ativo" ? <Badge className="border-transparent bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/15">Ativo</Badge> : <Badge variant="secondary">Suspenso</Badge>;
  const display = userColumnValue(user,column);
  return column === "id" || column === "name" || column === "client" ? <span className="font-medium">{display ?? "—"}</span> : display ?? "—";
}
