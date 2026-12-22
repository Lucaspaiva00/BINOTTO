import React, { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/services/Api";
import { colors } from "@/theme/colors";
import type { User } from "@/types/auth";

type Profile = Pick<User, "profile" | "profileId" | "name" | "canRequestTechnician">;
const names: Record<string, string> = { TECNICO: "Técnico", OFICINA: "Oficina", ADMIN: "Administrador" };

export default function ChangeProfile({ close }: { close?: () => void }) {
  const { authData, authToken, authenticatedWithoutSignIn } = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function choose(target?: Profile) {
    if (busy || !authToken || !authData) return;
    setBusy(true);
    setProfiles(undefined);
    setError("");
    try {
      const response = await api.get<{ data: Profile[] }>("/perfis", {
        headers: { Authorization: "Bearer " + authToken },
      });
      const options = response.data.data.filter(p => names[p.profile] && p.profile !== authData.profile);
      setProfiles(options);
      if (!target) return;
      const selected = options.find(p => p.profile === target.profile && p.profileId === target.profileId);
      if (!selected) throw new Error();
      close?.();
      await authenticatedWithoutSignIn({ access_token: authToken, user: { ...authData, ...selected } });
    } catch {
      setError("Não foi possível acessar os perfis. Tente novamente.");
    } finally { setBusy(false); }
  }

  return <View style={{ gap: 8, marginVertical: 12 }}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => choose()} style={{ alignItems: "center", padding: 12, borderWidth: 1, borderColor: colors.primary, borderRadius: 10 }}>
      <Text style={{ color: colors.primary, fontWeight: "700" }}>Mudar de perfil</Text>
    </Pressable>
    {busy && <ActivityIndicator color={colors.primary} />}
    {!!error && <Text style={{ color: "#fca5a5" }}>{error}</Text>}
    {!busy && profiles?.length === 0 && <Text style={{ color: colors.textMuted }}>Nenhum outro perfil vinculado a este cadastro.</Text>}
    {profiles?.map(p => <Pressable key={p.profile} disabled={busy} onPress={() => choose(p)} accessibilityRole="button"
      style={{ padding: 12, backgroundColor: colors.background, borderRadius: 10 }}>
      <Text style={{ color: colors.white }}>{names[p.profile]} · {p.name}</Text>
    </Pressable>)}
  </View>;
}
