export const USER_COLUMNS = {
  id: "ID", name: "Nome", nickname: "Apelido", client: "Cliente", responsible: "Responsável",
  legalName: "Razão social", city: "Cidade", country: "País", status: "Status", completion: "% Cadastro",
  cpf: "CPF", phone: "Telefone", email: "Email", cnpj: "CNPJ", company: "Nome Empresa",
} as const;

export type UserColumn = keyof typeof USER_COLUMNS;
export type UserColumnProfile = "TECNICO" | "OFICINA" | "PERITO";
export const USER_COLUMN_SETS: Record<UserColumnProfile, Partial<Record<UserColumn, string>>> = {
  TECNICO: { id: USER_COLUMNS.id, name: USER_COLUMNS.name, nickname: USER_COLUMNS.nickname, city: USER_COLUMNS.city, country: USER_COLUMNS.country, status: USER_COLUMNS.status, completion: USER_COLUMNS.completion, cpf: USER_COLUMNS.cpf, phone: USER_COLUMNS.phone, email: USER_COLUMNS.email, cnpj: USER_COLUMNS.cnpj, company: USER_COLUMNS.company, legalName: USER_COLUMNS.legalName },
  OFICINA: { id: USER_COLUMNS.id, client: USER_COLUMNS.client, responsible: USER_COLUMNS.responsible, legalName: USER_COLUMNS.legalName, city: USER_COLUMNS.city, country: USER_COLUMNS.country, status: USER_COLUMNS.status, completion: USER_COLUMNS.completion, phone: USER_COLUMNS.phone, email: USER_COLUMNS.email, cnpj: USER_COLUMNS.cnpj },
  PERITO: { id: USER_COLUMNS.id, name: USER_COLUMNS.name, nickname: USER_COLUMNS.nickname, city: USER_COLUMNS.city, country: USER_COLUMNS.country, status: USER_COLUMNS.status, completion: USER_COLUMNS.completion, cpf: USER_COLUMNS.cpf, phone: USER_COLUMNS.phone, email: USER_COLUMNS.email, company: USER_COLUMNS.company, legalName: USER_COLUMNS.legalName, cnpj: USER_COLUMNS.cnpj },
};

export const USER_COLUMN_STORAGE: Record<UserColumnProfile, string> = {
  TECNICO: "binotto-user-columns-technician", OFICINA: "binotto-user-columns-client", PERITO: "binotto-user-columns-inspector",
};

export function getUserColumns(profile: UserColumnProfile): UserColumn[] {
  const allowed = Object.keys(USER_COLUMN_SETS[profile]) as UserColumn[];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(USER_COLUMN_STORAGE[profile]) ?? "null");
    if (!Array.isArray(saved)) return allowed;
    return [...new Set(saved.filter((item): item is UserColumn => allowed.includes(item)))];
  } catch { return allowed; }
}
