import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/services/Api";

export type AppSettings = {
  resumo?: Record<string, boolean>;
  precos?: Record<string, boolean>;
  dashboard?: { whatsapp: boolean; telefone: boolean };
  todas_oficinas?: boolean;
  oficinas?: number[];
};

export function useAppSettings() {
  const { authData, authToken } = useAuth();
  const id = authData?.id;
  const [current, setCurrent] = useState<{ user: number; settings: AppSettings } | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    setCurrent(null);
    if (id && authToken) {
      api.get<{ data: AppSettings }>("/configuracoes-app", {
        headers: { Authorization: "Bearer " + authToken },
      }).then(({ data }) => {
        if (active) setCurrent({ user: id, settings: data.data });
      }).catch(() => { if (active) setCurrent(null); });
    }
    return () => { active = false; setCurrent(null); };
  }, [id, authToken]));
  return current && current.user === id ? current.settings : null;
}

export function workshopOptionsFor(workshops: { id: number; nome_fantasia?: string; razao_social?: string }[] | null, settings: AppSettings | null) {
  if (!settings || !Array.isArray(workshops)) return [];
  const allowed = new Set(settings.oficinas ?? []);
  return workshops.filter(workshop => settings.todas_oficinas === true || allowed.has(Number(workshop.id)))
    .map(workshop => ({
      label: workshop.nome_fantasia?.trim() || workshop.razao_social || "#" + workshop.id,
      value: workshop.id,
    }));
}
