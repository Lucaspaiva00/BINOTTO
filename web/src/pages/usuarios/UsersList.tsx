import { ColumnFilter } from "@/components/ui/column-filter";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Menu, Plus } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { userService } from "@/services/userService";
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
  const navigate = useNavigate();
  const [type, setType] = useState<TypeFilter>("TECNICO");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [country, setCountry] = useState<string>("all");
  const [city, setCity] = useState("");
  const [fields, setFields] = useState<Partial<Record<keyof typeof userFilters, string>>>({});
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [inspectors, setInspectors] = useState<{ id: number; nome: string }[]>([]);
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
          const data = await userService.listInspectors(query.trim(), fields.id);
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
  }, [page, type, status, country, city, query, fields]);

  function filter(label: string, value: string, update: (value: string) => void, options?: [string, string][]) {
    return <ColumnFilter label={label} active={Boolean(value && value !== "all")} onApply={data => {
      update(String(data?.get("filter") ?? (options ? "all" : "")).trim());
      setPage(1);
    }}>{options ? <select name="filter" aria-label={label} defaultValue={value} className="w-full rounded border bg-background p-2">
      <option value="all">Todos</option>
      {options.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
    </select> : <Input name="filter" aria-label={label} defaultValue={value} type={label === USER_COLUMNS.completion ? "number" : "text"} min={0} max={100} />}</ColumnFilter>;
  }

  return (
    <AppLayout title="Usuários" subtitle={`${total} resultado(s)`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <Tabs
          value={type}
          onValueChange={(v) => {
            setType(v as TypeFilter);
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
              {columns.map((column) => <TableHead key={column}>{type === "PERITO" && column !== "id" && column !== "name" ? USER_COLUMNS[column] : column === "city" ? filter("Cidade", city, setCity) : column === "country" ? filter("País", country, setCountry, COMMON_COUNTRIES.map(c => [c, c])) : column === "status" ? filter("Status", status, value => setStatus(value as StatusFilter), [["ativo", "Ativos"], ["desativado", "Suspensos"]]) : column === "name" || column === "client" ? filter(USER_COLUMNS[column], query, setQuery) : column in userFilters ? filter(USER_COLUMNS[column], fields[column as keyof typeof userFilters] ?? "", value => setFields(current => ({ ...current, [column]: value }))) : USER_COLUMNS[column]}</TableHead>)}
              <TableHead className={stickyMenu}>Menu</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={columns.length + 1} className="text-center py-10"><Spinner className="w-6 h-6 mx-auto" /></TableCell></TableRow>
            ) : users.length === 0 && inspectors.length === 0 ? (
              <TableRow><TableCell colSpan={columns.length + 1} className="text-center py-10 text-muted-foreground">Nenhum usuário encontrado.</TableCell></TableRow>
            ) : (
              <> {users.map((u) => (
                <TableRow key={u.id} onClick={() => navigate(`/usuarios/${u.id}`)} className="cursor-pointer hover:bg-accent/50">
                  {columns.map((column) => <TableCell key={column}>{renderUserColumn(u, column)}</TableCell>)}
                  <TableCell className={stickyMenu}><Button size="icon" variant="ghost" aria-label={`Abrir usuário ${u.name}`} onClick={event => { event.stopPropagation(); navigate(`/usuarios/${u.id}`); }}><Menu className="size-4" /></Button></TableCell>
                </TableRow>
              ))}
                {(type === "PERITO" || page === 1) && inspectors.map(inspector => <TableRow key={`inspector-${inspector.id}`}>
                  {columns.map((column) => <TableCell key={column}>{column === "id" ? `#${inspector.id}` : column === "name" ? <>{inspector.nome} <Badge variant="outline">Perito</Badge></> : "—"}</TableCell>)}
                  <TableCell className={stickyMenu}>—</TableCell>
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
    </AppLayout>
  );
}

function renderUserColumn(user: AppUser, column: UserColumn) {
  const value: Partial<Record<UserColumn, string | number | null | undefined>> = {
    id: `#${user.id}`, name: user.name, nickname: user.nickname, client: user.tradeName ?? user.name,
    responsible: user.responsible, legalName: user.companyName, city: user.city, country: user.country,
    completion: user.profileCompletionPercent == null ? "—" : `${user.profileCompletionPercent}%`,
    cpf: user.profile === "TECNICO" ? user.document : null, phone: user.phoneNumber, email: user.email,
    cnpj: user.companyDocument ?? (user.profile === "OFICINA" ? user.document : null), company: user.tradeName,
  };
  if (column === "status") return user.status === "ativo" ? <Badge className="border-transparent bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/15">Ativo</Badge> : <Badge variant="secondary">Suspenso</Badge>;
  const display = value[column];
  return column === "id" || column === "name" || column === "client" ? <span className="font-medium">{display ?? "—"}</span> : display ?? "—";
}
