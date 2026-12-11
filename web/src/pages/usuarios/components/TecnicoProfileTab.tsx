import { createPortal } from "react-dom";
import ProfileSection from "./ProfileSection";
import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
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
import type { AppUser } from "@/types/user";
import UserDeleteAction from "./UserDeleteAction";
import UserSuspendAction from "./UserSuspendAction";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";

const FIELD_MAP: Record<string, string> = {
  nome_completo: "name", apelido: "nickname", documento: "document", email: "email",
  codigo_pais_telefone: "phone", numero_telefone: "phone", iso_pais_telefone: "phone",
  telefone_titular: "phoneOwner", telefone_secundario: "whatsapp",
  codigo_pais_telefone_secundario: "whatsapp", iso_pais_telefone_secundario: "whatsapp",
  telefone_secundario_titular: "whatsappOwner", rua: "street", numero: "number",
  complemento: "complement", cidade: "city", estado: "state", cep: "zip", pais: "country",
  nome_fantasia_empresa: "tradeName", razao_social_empresa: "companyName",
  cnpj_empresa: "companyDocument", endereco_empresa: "companyAddress",
  banco_nome: "bankName", banco_iban: "bankIban", banco_swift: "bankSwift", banco_endereco: "bankAddress",
};

type Props = { user: AppUser; onUserUpdated: (user: AppUser) => void; topActionsTarget: HTMLDivElement | null };

export default function TecnicoProfileTab({ user, onUserUpdated, topActionsTarget }: Props) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name ?? "");
  const [nickname, setNickname] = useState(user.nickname ?? "");
  const [documentValue, setDocumentValue] = useState(user.document ?? "");
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState<PhoneValue>({ codigo_pais_telefone: user.phoneCountryCode ?? "+55", numero_telefone: user.phoneNumber ?? "", iso_pais_telefone: user.phoneCountryIso ?? "BR" });
  const [phoneOwner, setPhoneOwner] = useState(user.phoneOwner ?? "");
  const [showSecondPhone, setShowSecondPhone] = useState(Boolean(user.secondaryPhoneNumber));
  const [whatsapp, setWhatsapp] = useState<PhoneValue>({ codigo_pais_telefone: user.secondaryPhoneCountryCode ?? "+55", numero_telefone: user.secondaryPhoneNumber ?? "", iso_pais_telefone: user.secondaryPhoneCountryIso ?? "BR" });
  const [whatsappOwner, setWhatsappOwner] = useState(user.secondaryPhoneOwner ?? "");
  const [languages, setLanguages] = useState(user.languages ?? []);
  const [street, setStreet] = useState(user.street ?? "");
  const [number, setNumber] = useState(user.number ?? "");
  const [complement, setComplement] = useState(user.complement ?? "");
  const [city, setCity] = useState(user.city ?? "");
  const [state, setState] = useState(user.state ?? "");
  const [zip, setZip] = useState(user.zip ?? "");
  const [countryIso, setCountryIso] = useState(user.country ?? "");
  const [tradeName, setTradeName] = useState(user.tradeName ?? "");
  const [companyName, setCompanyName] = useState(user.companyName ?? "");
  const [companyDocument, setCompanyDocument] = useState(user.companyDocument ?? "");
  const [companyAddress, setCompanyAddress] = useState(user.companyAddress ?? "");
  const [sameCompanyAddress, setSameCompanyAddress] = useState(false);
  const [bankName, setBankName] = useState(user.bankName ?? "");
  const [bankIban, setBankIban] = useState(user.bankIban ?? "");
  const [bankSwift, setBankSwift] = useState(user.bankSwift ?? "");
  const [bankAddress, setBankAddress] = useState(user.bankAddress ?? "");
  const [sameBankAddress, setSameBankAddress] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const { markDirty, markSaved, confirmDiscard } = useUnsavedChanges();

  const personalAddress = [street, number, complement, city, state, zip, countryIso].filter(Boolean).join(", ");
  const displayedCompanyAddress = sameCompanyAddress ? personalAddress : companyAddress;
  const displayedBankAddress = sameBankAddress ? displayedCompanyAddress : bankAddress;

  useEffect(() => {
    setName(user.name ?? ""); setNickname(user.nickname ?? ""); setDocumentValue(user.document ?? ""); setEmail(user.email);
    setPhone({ codigo_pais_telefone: user.phoneCountryCode ?? "+55", numero_telefone: user.phoneNumber ?? "", iso_pais_telefone: user.phoneCountryIso ?? "BR" });
    setPhoneOwner(user.phoneOwner ?? ""); setShowSecondPhone(Boolean(user.secondaryPhoneNumber));
    setWhatsapp({ codigo_pais_telefone: user.secondaryPhoneCountryCode ?? "+55", numero_telefone: user.secondaryPhoneNumber ?? "", iso_pais_telefone: user.secondaryPhoneCountryIso ?? "BR" });
    setWhatsappOwner(user.secondaryPhoneOwner ?? ""); setLanguages(user.languages ?? []);
    setStreet(user.street ?? ""); setNumber(user.number ?? ""); setComplement(user.complement ?? ""); setCity(user.city ?? "");
    setState(user.state ?? ""); setZip(user.zip ?? ""); setCountryIso(user.country ?? "");
    setTradeName(user.tradeName ?? ""); setCompanyName(user.companyName ?? ""); setCompanyDocument(user.companyDocument ?? "");
    setCompanyAddress(user.companyAddress ?? ""); setSameCompanyAddress(false); setSameBankAddress(false);
    setBankName(user.bankName ?? ""); setBankIban(user.bankIban ?? "");
    setBankSwift(user.bankSwift ?? ""); setBankAddress(user.bankAddress ?? ""); setEditing(false); markSaved();
  }, [user, markSaved]);

  function cancelEditing() {
    if (!confirmDiscard()) return;
    setName(user.name ?? ""); setNickname(user.nickname ?? ""); setDocumentValue(user.document ?? ""); setEmail(user.email);
    setPhone({ codigo_pais_telefone: user.phoneCountryCode ?? "+55", numero_telefone: user.phoneNumber ?? "", iso_pais_telefone: user.phoneCountryIso ?? "BR" });
    setPhoneOwner(user.phoneOwner ?? ""); setShowSecondPhone(Boolean(user.secondaryPhoneNumber));
    setWhatsapp({ codigo_pais_telefone: user.secondaryPhoneCountryCode ?? "+55", numero_telefone: user.secondaryPhoneNumber ?? "", iso_pais_telefone: user.secondaryPhoneCountryIso ?? "BR" });
    setWhatsappOwner(user.secondaryPhoneOwner ?? ""); setLanguages(user.languages ?? []);
    setStreet(user.street ?? ""); setNumber(user.number ?? ""); setComplement(user.complement ?? ""); setCity(user.city ?? ""); setState(user.state ?? ""); setZip(user.zip ?? ""); setCountryIso(user.country ?? "");
    setTradeName(user.tradeName ?? ""); setCompanyName(user.companyName ?? ""); setCompanyDocument(user.companyDocument ?? ""); setCompanyAddress(user.companyAddress ?? "");
    setBankName(user.bankName ?? ""); setBankIban(user.bankIban ?? ""); setBankSwift(user.bankSwift ?? ""); setBankAddress(user.bankAddress ?? "");
    setSameCompanyAddress(false); setSameBankAddress(false); setErrors({}); setEditing(false); markSaved();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); if (!editing) return;
    setSubmitting(true); setErrors({});
    try {
      const data = await userService.update(user.id, {
        nome_completo: name.trim(), apelido: nickname.trim() || null, documento: documentValue.trim() || null,
        email: email.trim().toLowerCase(), codigo_pais_telefone: phone.codigo_pais_telefone, numero_telefone: phone.numero_telefone,
        telefone_titular: phoneOwner.trim() || null, iso_pais_telefone: phone.iso_pais_telefone,
        telefone_secundario: showSecondPhone ? (whatsapp.numero_telefone || null) : null,
        telefone_secundario_titular: showSecondPhone && whatsapp.numero_telefone ? (whatsappOwner.trim() || null) : null,
        codigo_pais_telefone_secundario: showSecondPhone && whatsapp.numero_telefone ? whatsapp.codigo_pais_telefone : null,
        iso_pais_telefone_secundario: showSecondPhone && whatsapp.numero_telefone ? whatsapp.iso_pais_telefone : null,
        rua: street.trim() || null, numero: number.trim() || null, complemento: complement.trim() || null,
        cidade: city.trim() || null, estado: state.trim() || null, cep: zip.trim() || null, pais: countryIso || null,
        nome_fantasia_empresa: tradeName.trim() || null, razao_social_empresa: companyName.trim() || null,
        cnpj_empresa: companyDocument.trim() || null, endereco_empresa: displayedCompanyAddress.trim() || null,
        banco_nome: bankName.trim() || null, banco_iban: bankIban.trim().toUpperCase() || null, banco_swift: bankSwift.trim().toUpperCase() || null,
        banco_endereco: displayedBankAddress.trim() || null, idiomas: languages,
      });
      onUserUpdated(data); markSaved(); setEditing(false); toast.success("Alterações salvas.");
    } catch (error) {
      const validationErrors = getApiValidationErrors(error);
      if (validationErrors) {
        const mapped: Record<string, string> = {};
        for (const [field, message] of Object.entries(validationErrors)) mapped[FIELD_MAP[field] ?? field] = message;
        setErrors(mapped);
      } else toast.error(getApiErrorMessage(error));
    } finally { setSubmitting(false); }
  }

  async function handlePasswordChange() {
    if (!newPassword || newPassword !== confirmPassword) { toast.error("Confirme a nova senha corretamente."); return; }
    setPasswordSaving(true);
    try { const { message } = await userService.updatePassword(user.id, { senha: newPassword, confirmar_senha: confirmPassword }); toast.success(message); setNewPassword(""); setConfirmPassword(""); }
    catch (error) { toast.error(getApiErrorMessage(error)); }
    finally { setPasswordSaving(false); }
  }

  function actions() {
    return <div className="flex flex-wrap items-center justify-end gap-3">
      <div className="flex gap-2">{editing ? <><Button key="save" type="submit" form="user-profile-form" disabled={submitting}>{submitting ? "Salvando..." : "Salvar"}</Button><Button key="cancel" type="button" variant="outline" onClick={cancelEditing} disabled={submitting}>Cancelar</Button></> : <Button key="edit" type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setEditing(true); markSaved(); }}>Editar</Button>}</div>
      <UserSuspendAction user={user} onUserUpdated={onUserUpdated} compact />
    </div>;
  }

  const fieldClass = "space-y-2";
  return <div className="space-y-6">
    {topActionsTarget && createPortal(actions(), topActionsTarget)}
    <form id="user-profile-form" onSubmit={handleSubmit} onChange={markDirty} className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          <ProfileSection title="Dados do técnico">
            <div className={fieldClass}><Label>Nome</Label><Input disabled={!editing} value={name} onChange={(e) => setName(e.target.value)} />{errors.name && <p className="text-xs text-destructive">{errors.name}</p>}</div>
            <div className={fieldClass}><Label>Apelido</Label><Input disabled={!editing} value={nickname} onChange={(e) => setNickname(e.target.value)} />{errors.nickname && <p className="text-xs text-destructive">{errors.nickname}</p>}</div>
            <div className="grid gap-3 sm:grid-cols-2"><div className={fieldClass}><Label>Celular</Label><PhoneInput disabled={!editing} label="" value={phone} onChange={setPhone} error={errors.phone} /></div><div className={fieldClass}><Label>Responsável</Label><Input disabled={!editing} aria-label="Responsável pelo celular" value={phoneOwner} onChange={(e) => setPhoneOwner(e.target.value)} placeholder="Titular do número" /></div></div>
            {showSecondPhone ? <div className={fieldClass}><div className="flex justify-between items-center"><Label>Celular adicional</Label>{editing && <Button type="button" size="sm" variant="ghost" onClick={() => { setShowSecondPhone(false); setWhatsapp({ ...whatsapp, numero_telefone: "" }); markDirty(); }}><Trash2 className="w-4 h-4 mr-1" />Remover</Button>}</div><PhoneInput disabled={!editing} label="" value={whatsapp} onChange={setWhatsapp} error={errors.whatsapp} /><Input disabled={!editing} aria-label="Responsável pelo celular adicional" value={whatsappOwner} onChange={(e) => setWhatsappOwner(e.target.value)} placeholder="Titular do número" /></div> : editing && <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => { setShowSecondPhone(true); markDirty(); }}><Plus className="w-4 h-4 mr-1" />Adicionar número</Button>}
            <div className={fieldClass}><Label>E-mail</Label><Input disabled={!editing} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />{errors.email && <p className="text-xs text-destructive">{errors.email}</p>}</div>
            <div className={fieldClass}><Label>CPF</Label><Input disabled={!editing} value={documentValue} onChange={(e) => setDocumentValue(e.target.value)} />{errors.document && <p className="text-xs text-destructive">{errors.document}</p>}</div>
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3"><div className={fieldClass}><Label>Rua</Label><Input disabled={!editing} value={street} onChange={(e) => setStreet(e.target.value)} /></div>
            <div className={fieldClass}><Label>Número</Label><Input disabled={!editing} value={number} onChange={(e) => setNumber(e.target.value)} /></div></div><div className={fieldClass}><Label>Complemento</Label><Input disabled={!editing} value={complement} onChange={(e) => setComplement(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3"><div className={fieldClass}><Label>Cidade</Label><CityInput disabled={!editing} listId={`tecnico-city-${user.id}`} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Cidade" /></div><div className={fieldClass}><Label>Estado</Label><Input disabled={!editing} value={state} onChange={(e) => setState(e.target.value)} /></div></div>
            <div className="grid grid-cols-2 gap-3"><div className={fieldClass}><Label>CEP</Label><Input disabled={!editing} value={zip} onChange={(e) => setZip(e.target.value)} /></div><div className={fieldClass}><Label>País</Label><Select disabled={!editing} value={countryIso} onValueChange={(value) => { setCountryIso(value); markDirty(); }}><SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger><SelectContent className="max-h-72">{COUNTRIES.map((c) => <SelectItem key={c.code} value={c.code}>{c.code}</SelectItem>)}</SelectContent></Select></div></div>
          </ProfileSection>
          <ProfileSection title="Idioma">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Idioma e nível de conhecimento.</p>{editing && <Button type="button" variant="outline" size="sm" onClick={() => { setLanguages((prev) => [...prev, { idioma: "", nivel: "basico" }]); markDirty(); }}><Plus className="w-4 h-4 mr-1" />Adicionar</Button>}</div>
              {languages.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum idioma informado.</p> : languages.map((item, index) => <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2"><Input disabled={!editing} value={item.idioma} onChange={(e) => setLanguages((prev) => prev.map((lang, i) => i === index ? { ...lang, idioma: e.target.value } : lang))} placeholder="Idioma" /><Select disabled={!editing} value={item.nivel} onValueChange={(nivel) => { setLanguages((prev) => prev.map((lang, i) => i === index ? { ...lang, nivel: nivel as typeof item.nivel } : lang)); markDirty(); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="basico">Básico</SelectItem><SelectItem value="intermediario">Intermediário</SelectItem><SelectItem value="avancado">Avançado</SelectItem><SelectItem value="fluente">Fluente</SelectItem><SelectItem value="nativo">Nativo</SelectItem></SelectContent></Select>{editing ? <Button type="button" size="icon" variant="ghost" onClick={() => { setLanguages((prev) => prev.filter((_, i) => i !== index)); markDirty(); }}><Trash2 className="w-4 h-4 text-destructive" /></Button> : <span />}</div>)}
          </ProfileSection>
        </div>

        <div className="grid min-w-0 gap-4">
          <ProfileSection title="Dados da empresa">
            <div className={fieldClass}><Label>Nome da empresa</Label><Input disabled={!editing} value={tradeName} onChange={(e) => setTradeName(e.target.value)} /></div>
            <div className={fieldClass}><Label>Razão social</Label><Input disabled={!editing} value={companyName} onChange={(e) => setCompanyName(e.target.value)} /></div>
            <div className={fieldClass}><Label>CNPJ</Label><Input disabled={!editing} value={companyDocument} onChange={(e) => setCompanyDocument(e.target.value)} /></div>
            <div className={fieldClass}><Label>Endereço da empresa</Label><Input disabled={!editing || sameCompanyAddress} value={displayedCompanyAddress} onChange={(e) => setCompanyAddress(e.target.value)} />{editing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sameCompanyAddress} onChange={(e) => { setSameCompanyAddress(e.target.checked); markDirty(); }} />Usar o mesmo do cadastro</label>}</div>
          </ProfileSection>
          <div aria-hidden="true" className="h-4" />
          <ProfileSection title="Dados bancários">
            <div className={fieldClass}><Label>Titular da conta</Label><Input disabled={!editing} value={bankName} onChange={(e) => setBankName(e.target.value)} /></div>
            <div className={fieldClass}><Label>IBAN</Label><Input disabled={!editing} value={bankIban} onChange={(e) => setBankIban(e.target.value)} /></div>
            <div className={fieldClass}><Label>SWIFT/BIC</Label><Input disabled={!editing} value={bankSwift} onChange={(e) => setBankSwift(e.target.value)} /></div>
            <div className={fieldClass}><Label>Endereço cadastrado no banco</Label><Input disabled={!editing || sameBankAddress} value={displayedBankAddress} onChange={(e) => setBankAddress(e.target.value)} />{editing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sameBankAddress} onChange={(e) => { setSameBankAddress(e.target.checked); markDirty(); }} />Usar o mesmo do cadastro empresarial</label>}</div>
          </ProfileSection>
        </div>
      </div>
      {!topActionsTarget && actions()}
    </form>

    <ProfileSection title="Alterar senha">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div className={fieldClass}><Label>Nova senha</Label><Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" /></div><div className={fieldClass}><Label>Confirmar nova senha</Label><Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" /></div></div>
      <Button type="button" variant="outline" disabled={passwordSaving} onClick={handlePasswordChange}>{passwordSaving ? "Salvando..." : "Atualizar senha"}</Button>
    </ProfileSection>
    <UserDeleteAction userId={user.id} technician />
  </div>;
}
