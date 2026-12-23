import { useLocation } from "react-router-dom";
import { createPortal } from "react-dom";
import ProfileSection from "./ProfileSection";
import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CityInput } from "@/components/ui/city-input";
import { Label } from "@/components/ui/label";
import { PhoneInput, type PhoneValue } from "@/components/ui/phone-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { userService } from "@/services/userService";
import { getApiErrorMessage } from "@/utils/getApiErrorMessage";
import { getApiValidationErrors } from "@/utils/getApiValidationErrors";
import { COUNTRIES } from "@/utils/countries";
import type { AppUser, PaymentTerms } from "@/types/user";
import UserSuspendAction from "./UserSuspendAction";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";

const PAYMENT_TERMS_OPTIONS: { value: PaymentTerms; label: string }[] = [
  { value: "semanal", label: "Semanal" },
  { value: "quinzenal", label: "Quinzenal" },
  { value: "mensal", label: "Mensal" },
  { value: "personalizado", label: "Personalizado" },
];
const KNOWN_PAYMENT_TERMS = new Set(["semanal", "quinzenal", "mensal"]);

const FIELD_MAP: Record<string, string> = {
  nome_responsavel: "responsible", email: "email", email_secundario: "secondaryEmail",
  codigo_pais_telefone: "phone", numero_telefone: "phone", iso_pais_telefone: "phone",
  telefone_secundario: "whatsapp", codigo_pais_telefone_secundario: "whatsapp",
  iso_pais_telefone_secundario: "whatsapp", rua: "street", numero: "number",
  complemento: "complement", cidade: "city", estado: "state", cep: "zip", pais: "country",
  prazo_pagamento: "paymentTerm", telefone_titular: "phoneOwner",
  telefone_secundario_titular: "whatsappOwner", nome_fantasia: "tradeName",
  razao_social: "companyName", documento: "companyDocument",
};

type Props = { user: AppUser; onUserUpdated: (user: AppUser) => void; topActionsTarget: HTMLDivElement | null };
type FormValues = {
  tradeName: string; companyName: string; companyDocument: string; responsible: string;
  email: string; secondaryEmail: string; phone: PhoneValue; phoneOwner: string;
  whatsapp: PhoneValue; whatsappOwner: string; street: string; number: string;
  complement: string; city: string; state: string; zip: string; countryIso: string;
  paymentTerm: PaymentTerms; customPaymentTerm: string;
};

function getInitialValues(user: AppUser): FormValues {
  const loadedPaymentTerm = user.paymentTerm ?? "mensal";
  const knownTerm = KNOWN_PAYMENT_TERMS.has(loadedPaymentTerm);
  return {
    tradeName: user.tradeName ?? user.name ?? "", companyName: user.companyName ?? "",
    companyDocument: user.companyDocument ?? user.document ?? "", responsible: user.responsible ?? "",
    email: user.email, secondaryEmail: user.secondaryEmail ?? "",
    phone: { codigo_pais_telefone: user.phoneCountryCode ?? "+39", numero_telefone: user.phoneNumber ?? "", iso_pais_telefone: user.phoneCountryIso ?? "IT" },
    phoneOwner: user.phoneOwner ?? "",
    whatsapp: { codigo_pais_telefone: user.secondaryPhoneCountryCode ?? "+39", numero_telefone: user.secondaryPhoneNumber ?? "", iso_pais_telefone: user.secondaryPhoneCountryIso ?? "IT" },
    whatsappOwner: user.secondaryPhoneOwner ?? "", street: user.street ?? "", number: user.number ?? "",
    complement: user.complement ?? "", city: user.city ?? "", state: user.state ?? "", zip: user.zip ?? "",
    countryIso: user.country ?? "", paymentTerm: knownTerm ? loadedPaymentTerm as PaymentTerms : "personalizado",
    customPaymentTerm: knownTerm ? "" : loadedPaymentTerm,
  };
}

export default function OficinaProfileTab({ user, onUserUpdated, topActionsTarget }: Props) {
  const [values, setValues] = useState(() => getInitialValues(user));
  const [editing, setEditing] = useState(Boolean(useLocation().state?.editProfile));
  const previousUser = useRef(user);
  const [showSecondPhone, setShowSecondPhone] = useState(Boolean(user.secondaryPhoneNumber));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const { markDirty, markSaved, confirmDiscard } = useUnsavedChanges();

  useEffect(() => {
    setValues(getInitialValues(user));
    setShowSecondPhone(Boolean(user.secondaryPhoneNumber));
    if (previousUser.current !== user) setEditing(false);
    previousUser.current = user;
    setErrors({});
    markSaved();
  }, [user, markSaved]);

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function cancelEditing() {
    if (!confirmDiscard()) return;
    setValues(getInitialValues(user));
    setShowSecondPhone(Boolean(user.secondaryPhoneNumber));
    setErrors({});
    setEditing(false);
    markSaved();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSubmitting(true);
    setErrors({});
    const prazoPagamento = values.paymentTerm === "personalizado"
      ? values.customPaymentTerm.trim()
      : values.paymentTerm;
    try {
      const data = await userService.update(user.id, {
        nome_fantasia: values.tradeName.trim() || null,
        razao_social: values.companyName.trim() || null,
        documento: values.companyDocument.trim() || null,
        nome_responsavel: values.responsible.trim() || null,
        email: values.email.trim().toLowerCase(),
        email_secundario: values.secondaryEmail.trim().toLowerCase() || null,
        codigo_pais_telefone: values.phone.codigo_pais_telefone,
        numero_telefone: values.phone.numero_telefone,
        telefone_titular: values.phoneOwner.trim() || null,
        iso_pais_telefone: values.phone.iso_pais_telefone,
        telefone_secundario: showSecondPhone ? values.whatsapp.numero_telefone || null : null,
        telefone_secundario_titular: showSecondPhone && values.whatsapp.numero_telefone ? values.whatsappOwner.trim() || null : null,
        codigo_pais_telefone_secundario: showSecondPhone && values.whatsapp.numero_telefone ? values.whatsapp.codigo_pais_telefone : null,
        iso_pais_telefone_secundario: showSecondPhone && values.whatsapp.numero_telefone ? values.whatsapp.iso_pais_telefone : null,
        rua: values.street.trim() || null, numero: values.number.trim() || null,
        complemento: values.complement.trim() || null, cidade: values.city.trim() || null,
        estado: values.state.trim() || null, cep: values.zip.trim() || null,
        pais: values.countryIso || null, prazo_pagamento: prazoPagamento || null,
      });
      onUserUpdated(data);
      markSaved();
      setEditing(false);
      toast.success("Alterações salvas.");
    } catch (error) {
      const validationErrors = getApiValidationErrors(error);
      if (validationErrors) {
        const mapped: Record<string, string> = {};
        for (const [field, message] of Object.entries(validationErrors)) mapped[FIELD_MAP[field] ?? field] = message;
        setErrors(mapped);
      } else toast.error(getApiErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePasswordChange() {
    if (!newPassword || newPassword !== confirmPassword) {
      toast.error("Confirme a nova senha corretamente.");
      return;
    }
    setPasswordSaving(true);
    try {
      const { message } = await userService.updatePassword(user.id, { senha: newPassword, confirmar_senha: confirmPassword });
      toast.success(message);
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setPasswordSaving(false);
    }
  }

  function actions(position: "top" | "bottom") {
    return <div key={`${position}-${editing ? "editing" : "readonly"}`} className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-2">
        {editing ? <>
          <Button key={`save-${position}`} type="submit" form="user-profile-form" disabled={submitting}>{submitting ? "Salvando..." : "Salvar"}</Button>
          <Button key={`cancel-${position}`} type="button" variant="outline" onClick={cancelEditing} disabled={submitting}>Cancelar</Button>
        </> : <Button key={`edit-${position}`} type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setEditing(true); markSaved(); }}>Editar</Button>}
      </div>
      <UserSuspendAction user={user} onUserUpdated={onUserUpdated} compact />
    </div>;
  }

  const disabled = !editing;
  const fieldClass = "space-y-2";
  const selectPaymentTerm = values.paymentTerm;

  return <div className="space-y-6">
    {topActionsTarget && createPortal(actions("top"), topActionsTarget)}
    <form id="user-profile-form" onSubmit={handleSubmit} onChange={markDirty} className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ProfileSection title="Dados do cliente">
          <div className={fieldClass}><Label>Nome da oficina</Label><Input disabled={disabled} value={values.tradeName} onChange={(e) => update("tradeName", e.target.value)} />{errors.tradeName && <p className="text-xs text-destructive">{errors.tradeName}</p>}</div>
          <div className={fieldClass}><Label>Razão social</Label><Input disabled={disabled} value={values.companyName} onChange={(e) => update("companyName", e.target.value)} />{errors.companyName && <p className="text-xs text-destructive">{errors.companyName}</p>}</div>
          <div className={fieldClass}><Label>Celular da oficina</Label><PhoneInput disabled={disabled} label="" value={values.phone} onChange={(value) => update("phone", value)} error={errors.phone} /><Label>De quem é este telefone?</Label><Input disabled={disabled} value={values.phoneOwner} onChange={(e) => update("phoneOwner", e.target.value)} placeholder="Ex.: Recepção" />{errors.phoneOwner && <p className="text-xs text-destructive">{errors.phoneOwner}</p>}</div>
          <div className={fieldClass}><Label>E-mail</Label><Input disabled={disabled} type="email" value={values.email} onChange={(e) => update("email", e.target.value)} />{errors.email && <p className="text-xs text-destructive">{errors.email}</p>}</div>
          <div className={fieldClass}><Label>E-mail secundário</Label><Input disabled={disabled} type="email" value={values.secondaryEmail} onChange={(e) => update("secondaryEmail", e.target.value)} />{errors.secondaryEmail && <p className="text-xs text-destructive">{errors.secondaryEmail}</p>}</div>
          <div className={fieldClass}><Label>CNPJ</Label><Input disabled={disabled} value={values.companyDocument} onChange={(e) => update("companyDocument", e.target.value)} />{errors.companyDocument && <p className="text-xs text-destructive">{errors.companyDocument}</p>}</div>
          <div className={fieldClass}><Label>Rua</Label><Input disabled={disabled} value={values.street} onChange={(e) => update("street", e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3"><div className={fieldClass}><Label>Número</Label><Input disabled={disabled} value={values.number} onChange={(e) => update("number", e.target.value)} /></div><div className={fieldClass}><Label>Complemento</Label><Input disabled={disabled} value={values.complement} onChange={(e) => update("complement", e.target.value)} /></div></div>
          <div className="grid grid-cols-2 gap-3"><div className={fieldClass}><Label>Cidade</Label><CityInput disabled={disabled} listId={`oficina-city-${user.id}`} value={values.city} onChange={(e) => update("city", e.target.value)} placeholder="Cidade" /></div><div className={fieldClass}><Label>Estado</Label><Input disabled={disabled} value={values.state} onChange={(e) => update("state", e.target.value)} /></div></div>
          <div className="grid grid-cols-2 gap-3"><div className={fieldClass}><Label>CEP</Label><Input disabled={disabled} value={values.zip} onChange={(e) => update("zip", e.target.value)} /></div><div className={fieldClass}><Label>País</Label><Select disabled={disabled} value={values.countryIso} onValueChange={(value) => { update("countryIso", value); markDirty(); }}><SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger><SelectContent className="max-h-72">{COUNTRIES.map((country) => <SelectItem key={country.code} value={country.code}>{country.code}</SelectItem>)}</SelectContent></Select></div></div>
          {editing && !showSecondPhone && <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => { setShowSecondPhone(true); markDirty(); }}><Plus className="w-4 h-4 mr-1" />Adicionar número</Button>}
        </ProfileSection>

        <ProfileSection title="Responsável e prazo de pagamento">
          <div className={fieldClass}><Label>Nome do responsável</Label><Input disabled={disabled} value={values.responsible} onChange={(e) => update("responsible", e.target.value)} />{errors.responsible && <p className="text-xs text-destructive">{errors.responsible}</p>}</div>
          {showSecondPhone ? <div className={fieldClass}><Label>Celular do responsável</Label><PhoneInput disabled={disabled} label="" value={values.whatsapp} onChange={(value) => update("whatsapp", value)} error={errors.whatsapp} /><Label>De quem é este telefone?</Label><Input disabled={disabled} value={values.whatsappOwner} onChange={(e) => update("whatsappOwner", e.target.value)} placeholder="Ex.: Responsável" />{errors.whatsappOwner && <p className="text-xs text-destructive">{errors.whatsappOwner}</p>}{editing && <Button type="button" variant="ghost" size="sm" className="w-fit px-0" onClick={() => { setShowSecondPhone(false); update("whatsapp", { ...values.whatsapp, numero_telefone: "" }); markDirty(); }}>Remover celular adicional</Button>}</div> : <div className={fieldClass}><Label>Celular do responsável</Label><p className="text-sm text-muted-foreground py-2">Nenhum celular adicional informado.</p></div>}
          <div className={fieldClass}><Label>Prazo de pagamento</Label><Select disabled={disabled} value={selectPaymentTerm} onValueChange={(value) => { update("paymentTerm", value as PaymentTerms); markDirty(); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{PAYMENT_TERMS_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select>{selectPaymentTerm === "personalizado" && <Input disabled={disabled} className="mt-2" placeholder="Descreva o prazo de pagamento" value={values.customPaymentTerm} onChange={(e) => update("customPaymentTerm", e.target.value)} />}{errors.paymentTerm && <p className="text-xs text-destructive">{errors.paymentTerm}</p>}</div>
        </ProfileSection>
      </div>
      {actions("bottom")}
    </form>

    <ProfileSection title="Alterar senha">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div className={fieldClass}><Label>Nova senha</Label><Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" /></div><div className={fieldClass}><Label>Confirmar nova senha</Label><Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" /></div></div>
      <Button type="button" variant="outline" disabled={passwordSaving} onClick={handlePasswordChange}>{passwordSaving ? "Salvando..." : "Atualizar senha"}</Button>
    </ProfileSection>
  </div>;
}
