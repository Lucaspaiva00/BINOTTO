import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { PhoneInput, type PhoneValue } from "@/components/ui/phone-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { userService } from "@/services/userService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import { getApiValidationErrors } from "@/utils/getApiValidationErrors";
import { COUNTRIES } from "@/utils/countries";
import type { UserType } from "@/types/user";

const FIELD_MAP: Record<string, string> = { perfil: "profile", nome_completo: "name", nome_fantasia: "tradeName", nome_responsavel: "responsible", email: "email", numero_telefone: "phone", senha: "password", confirmar_senha: "confirm" };
type Values = Record<string, string>;
const field = (key: string, label: string, type = "text") => ({ key, label, type });

export default function UserNew() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserType>("TECNICO");
  const [values, setValues] = useState<Values>({});
  const [phone, setPhone] = useState<PhoneValue>({ codigo_pais_telefone: "+39", numero_telefone: "", iso_pais_telefone: "IT" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const { markDirty, markSaved } = useUnsavedChanges();
  const isTech = profile === "TECNICO";
  const update = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const profileFields = isTech ? {
    left: [field("nome_completo", "Nome"), field("apelido", "Apelido"), field("email", "Email", "email"), field("documento", "CPF"), field("rua", "Rua"), field("cidade", "Cidade"), field("estado", "Estado"), field("cep", "CEP"), field("pais", "País")],
    right: [field("nome_fantasia_empresa", "Nome da empresa"), field("razao_social_empresa", "Razão social"), field("cnpj_empresa", "CNPJ"), field("endereco_empresa", "Endereço da empresa"), field("banco_nome", "Titular da conta"), field("banco_iban", "IBAN"), field("banco_swift", "SWIFT/BIC"), field("banco_endereco", "Endereço cadastrado no banco")],
  } : {
    left: [field("nome_fantasia", "Nome da oficina"), field("razao_social", "Razão social"), field("email", "Email", "email"), field("documento", "CNPJ"), field("rua", "Rua"), field("cidade", "Cidade"), field("estado", "Estado"), field("cep", "CEP"), field("pais", "País")],
    right: [field("nome_responsavel", "Nome do responsável"), field("prazo_pagamento", "Prazo de pagamento")],
  };

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (isTech && !values.nome_completo?.trim()) nextErrors.name = "Informe o nome.";
    if (!isTech && !values.nome_fantasia?.trim()) nextErrors.tradeName = "Informe o nome da oficina.";
    if (!isTech && !values.nome_responsavel?.trim()) nextErrors.responsible = "Informe o responsável.";
    if (!values.email?.trim()) nextErrors.email = "Informe o e-mail.";
    if (!phone.numero_telefone.trim()) nextErrors.phone = "Informe o telefone.";
    if (!values.senha) nextErrors.password = "Informe a senha.";
    if ((values.confirmar_senha ?? "") !== (values.senha ?? "")) nextErrors.confirm = "As senhas não conferem.";
    setErrors(nextErrors); if (Object.keys(nextErrors).length) return;
    setSubmitting(true);
    try {
      const user = await userService.create({
        perfil: profile, email: values.email.trim().toLowerCase(), codigo_pais_telefone: phone.codigo_pais_telefone,
        numero_telefone: phone.numero_telefone, telefone_titular: values.telefone_titular?.trim() || "Principal",
        iso_pais_telefone: phone.iso_pais_telefone, senha: values.senha, confirmar_senha: values.confirmar_senha,
        telefone_secundario: values.telefone_secundario?.trim() || null,
        codigo_pais_telefone_secundario: values.telefone_secundario?.trim() ? "+55" : null,
        iso_pais_telefone_secundario: values.telefone_secundario?.trim() ? "BR" : null,
        telefone_secundario_titular: values.telefone_secundario?.trim() ? "Responsável" : null,
        nome_completo: values.nome_completo?.trim(), apelido: values.apelido?.trim() || null,
        nome_fantasia: values.nome_fantasia?.trim(), nome_responsavel: values.nome_responsavel?.trim(),
        ...Object.fromEntries(Object.entries(values).filter(([key]) => !["email", "senha", "confirmar_senha", "nome_completo", "apelido", "nome_fantasia", "nome_responsavel"].includes(key))),
      } as Parameters<typeof userService.create>[0]);
      toast.success(isTech ? "Técnico criado" : "Cliente criado"); markSaved(); navigate(`/usuarios/${user.id}`);
    } catch (error) {
      const validationErrors = getApiValidationErrors(error);
      if (validationErrors) { const mapped: Record<string, string> = {}; for (const [key, message] of Object.entries(validationErrors)) mapped[FIELD_MAP[key] ?? key] = message; setErrors(mapped); }
      else toast.error(getApiErrorMessage(error));
    } finally { setSubmitting(false); }
  }

  const renderFields = (items: typeof profileFields.left) => items.map(({ key, label, type }) => <div className="space-y-2" key={key}><Label htmlFor={key}>{label}</Label>{key === "pais" ? <Select value={values[key] ?? ""} onValueChange={(value) => { update(key, value); markDirty(); }}><SelectTrigger id={key}><SelectValue placeholder="Selecionar país" /></SelectTrigger><SelectContent className="max-h-72">{COUNTRIES.map((country) => <SelectItem key={country.code} value={country.code}>{country.code}</SelectItem>)}</SelectContent></Select> : <Input id={key} type={type} value={values[key] ?? ""} onChange={(e) => { update(key, e.target.value); markDirty(); }} />}{errors[key] && <p className="text-xs text-destructive">{errors[key]}</p>}</div>);

  return <AppLayout title="Novo usuário" subtitle={isTech ? "Cadastro de técnico" : "Cadastro de cliente"}>
    <form onSubmit={handleSubmit} onChange={markDirty} className="space-y-6 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div className="max-w-sm space-y-2"><Label>Tipo de usuário</Label><Select value={profile} onValueChange={(v) => { setProfile(v as UserType); markDirty(); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="TECNICO">Técnico</SelectItem><SelectItem value="OFICINA">Cliente</SelectItem></SelectContent></Select></div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2"><section className="space-y-4"><h2 className="border-b pb-2 font-semibold">{isTech ? "Dados do técnico" : "Dados da oficina"}</h2>{renderFields(profileFields.left)}<div className="space-y-2"><Label>Celular</Label><PhoneInput label="" value={phone} onChange={(value) => { setPhone(value); markDirty(); }} error={errors.phone} /></div><div className="space-y-2"><Label>Celular adicional</Label><Input value={values.telefone_secundario ?? ""} onChange={(e) => update("telefone_secundario", e.target.value)} placeholder="Opcional" /></div></section>
        <section className="space-y-4"><h2 className="border-b pb-2 font-semibold">{isTech ? "Dados da empresa e bancários" : "Informações"}</h2>{renderFields(profileFields.right)}{isTech && <div className="space-y-2"><Label>Endereço</Label><Input value={values.endereco_empresa ?? ""} onChange={(e) => update("endereco_empresa", e.target.value)} /></div>}</section>
      </div>
      <section className="space-y-4 border-t pt-5"><h2 className="font-semibold">Acesso</h2><div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label>Senha</Label><Input type="password" value={values.senha ?? ""} onChange={(e) => update("senha", e.target.value)} />{errors.password && <p className="text-xs text-destructive">{errors.password}</p>}</div><div className="space-y-2"><Label>Confirmar senha</Label><Input type="password" value={values.confirmar_senha ?? ""} onChange={(e) => update("confirmar_senha", e.target.value)} />{errors.confirm && <p className="text-xs text-destructive">{errors.confirm}</p>}</div></div></section>
      <div className="flex justify-end gap-2 border-t pt-4"><Button type="button" variant="outline" onClick={() => navigate("/usuarios")}>Cancelar</Button><Button type="submit" disabled={submitting}>{submitting ? "Salvando..." : "Salvar usuário"}</Button></div>
    </form>
  </AppLayout>;
}
