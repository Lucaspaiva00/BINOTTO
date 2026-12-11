import ProfileSection from "./components/ProfileSection";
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
  const [sameCompanyAddress, setSameCompanyAddress] = useState(false);
  const [sameBankAddress, setSameBankAddress] = useState(false);
  const [additionalPhone, setAdditionalPhone] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const { markDirty, markSaved } = useUnsavedChanges();
  const isTech = profile === "TECNICO";
  const update = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const profileFields = isTech ? {
    left: [field("nome_completo", "Nome"), field("apelido", "Apelido"), field("email", "Email", "email"), field("documento", "CPF"), field("rua", "Rua"), field("numero", "Número"), field("cidade", "Cidade"), field("estado", "Estado"), field("cep", "CEP"), field("pais", "País")],
    right: [field("nome_fantasia_empresa", "Nome da empresa"), field("razao_social_empresa", "Razão social"), field("cnpj_empresa", "CNPJ"), field("endereco_empresa", "Endereço da empresa"), field("banco_nome", "Titular da conta"), field("banco_iban", "IBAN"), field("banco_swift", "SWIFT/BIC"), field("banco_endereco", "Endereço cadastrado no banco")],
  } : {
    left: [field("nome_fantasia", "Nome da oficina"), field("razao_social", "Razão social"), field("email", "Email", "email"), field("documento", "CNPJ"), field("rua", "Rua"), field("numero", "Número"), field("cidade", "Cidade"), field("estado", "Estado"), field("cep", "CEP"), field("pais", "País")],
    right: [field("nome_responsavel", "Nome do responsável"), field("prazo_pagamento", "Prazo de pagamento")],
  };

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    const address = ["rua", "numero", "cidade", "estado", "cep", "pais"].map((key) => values[key]?.trim()).filter(Boolean).join(", ");
    const companyAddress = sameCompanyAddress ? address : values.endereco_empresa;
    const bankAddress = sameBankAddress ? companyAddress : values.banco_endereco;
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
        ...Object.fromEntries(Object.entries(values).filter(([key]) =>
          !["email", "senha", "confirmar_senha", "nome_completo", "apelido", "nome_fantasia", "nome_responsavel", "telefone_titular", "telefone_secundario"].includes(key))),
        ...(isTech ? { endereco_empresa: companyAddress, banco_endereco: bankAddress } : {}),
      } as Parameters<typeof userService.create>[0]);
      toast.success(isTech ? "Técnico criado" : "Cliente criado"); markSaved(); navigate(`/usuarios/${user.id}`);
    } catch (error) {
      const validationErrors = getApiValidationErrors(error);
      if (validationErrors) { const mapped: Record<string, string> = {}; for (const [key, message] of Object.entries(validationErrors)) mapped[FIELD_MAP[key] ?? key] = message; setErrors(mapped); }
      else toast.error(getApiErrorMessage(error));
    } finally { setSubmitting(false); }
  }

  const renderFields = (items: typeof profileFields.left) => items.map(({ key, label, type }) => <div className="space-y-2" key={key}><Label htmlFor={key}>{label}</Label>{key === "pais" ? <Select value={values[key] ?? ""} onValueChange={(value) => { update(key, value); markDirty(); }}><SelectTrigger id={key}><SelectValue placeholder="Selecionar país" /></SelectTrigger><SelectContent className="max-h-72">{COUNTRIES.map((country) => <SelectItem key={country.code} value={country.code}>{country.code}</SelectItem>)}</SelectContent></Select> : <Input id={key} type={type} value={values[key] ?? ""} onChange={(e) => { update(key, e.target.value); markDirty(); }} />}{errors[FIELD_MAP[key] ?? key] && <p className="text-xs text-destructive">{errors[FIELD_MAP[key] ?? key]}</p>}</div>);

  return <AppLayout title="Novo usuário" subtitle={isTech ? "Cadastro de técnico" : "Cadastro de cliente"}>
    <form onSubmit={handleSubmit} onChange={markDirty} className="space-y-6 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div className="max-w-sm space-y-2"><Label>Tipo de usuário</Label><Select value={profile} onValueChange={(v) => { setProfile(v as UserType); markDirty(); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="TECNICO">Técnico</SelectItem><SelectItem value="OFICINA">Cliente</SelectItem></SelectContent></Select></div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ProfileSection title={isTech ? "Dados do técnico" : "Dados da oficina"}>
          {renderFields(profileFields.left.slice(0, 2))}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label>Celular</Label><PhoneInput label="" value={phone} onChange={(value) => { setPhone(value); markDirty(); }} error={errors.phone} /></div>
            {renderFields([field("telefone_titular", "Responsável")])}
          </div>
          {additionalPhone ? renderFields([field("telefone_secundario", "Celular adicional", "tel")]) :
            <Button type="button" variant="outline" size="sm" onClick={() => setAdditionalPhone(true)}>+ Adicionar número</Button>}
          {renderFields(profileFields.left.slice(2, 4))}
          <div className="grid grid-cols-2 gap-3">{renderFields(profileFields.left.slice(4, 6))}</div>
          <div className="grid grid-cols-2 gap-3">{renderFields(profileFields.left.slice(6, 8))}</div>
          <div className="grid grid-cols-2 gap-3">{renderFields(profileFields.left.slice(8))}</div>
        </ProfileSection>
        <div className="grid min-w-0 gap-8">
          {isTech ? <>
            <ProfileSection title="Dados da empresa">
              {renderFields(profileFields.right.slice(0, sameCompanyAddress ? 3 : 4))}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sameCompanyAddress}
                onChange={(event) => setSameCompanyAddress(event.target.checked)} />Usar o mesmo do cadastro</label>
            </ProfileSection>
            <ProfileSection title="Dados bancários">
              {renderFields(profileFields.right.slice(4, sameBankAddress ? 7 : 8))}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sameBankAddress}
                onChange={(event) => setSameBankAddress(event.target.checked)} />Usar o mesmo do cadastro empresarial</label>
            </ProfileSection>
          </> : <ProfileSection title="Informações">{renderFields(profileFields.right)}</ProfileSection>}
        </div>
      </div>
      <ProfileSection title="Acesso">
        <div className="grid gap-4 md:grid-cols-2">{renderFields([field("senha", "Senha", "password"), field("confirmar_senha", "Confirmar senha", "password")])}</div>
      </ProfileSection>
      <div className="flex justify-end gap-2 border-t pt-4"><Button type="button" variant="outline" onClick={() => navigate("/usuarios")}>Cancelar</Button><Button type="submit" disabled={submitting}>{submitting ? "Salvando..." : "Salvar usuário"}</Button></div>
    </form>
  </AppLayout>;
}
