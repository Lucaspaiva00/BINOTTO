import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FontAwesome } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import WorkshopManagementService from "@/services/WorkshopManagementService";
import { colors } from "@/theme/colors";
import { CAR_PARTS } from "@/utils/carParts";
import { getVehicleName } from "@/utils/vehicle";

function groupRepairs(service: any) {
  const actual = service?.primeiro_veiculo?.reparos_execucao;
  const repairs = Array.isArray(actual) && actual.length ? actual : service?.reparos_necessarios;
  const groups = new Map<string, Set<string>>();
  for (const item of Array.isArray(repairs) ? repairs : []) {
    const type = String(item?.tipo_reparo || item?.tipoReparo || "").toUpperCase();
    if (!type || type === "SEM_DANO" || !item.peca) continue;
    if (!groups.has(type)) groups.set(type, new Set());
    groups.get(type)!.add(item.peca);
  }
  return [...groups.entries()];
}

export default function WorkshopConfirmServiceScreen() {
  const navigation = useNavigation<any>();
  const { serviceId } = useRoute<any>().params;
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [service, setService] = useState<any>(null);
  const [rating, setRating] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setService(null);
    setRating(0);
    setError("");
    WorkshopManagementService.getServiceById(serviceId)
      .then(res => {
        if (!active) return;
        if (res?.data?.id !== serviceId || res.data.status !== "finalizado") {
          setError(t("workshopConfirmServiceScreen.loadServiceError"));
          return;
        }
        setService(res.data);
      })
      .catch(() => { if (active) setError(t("workshopConfirmServiceScreen.loadServiceError")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [serviceId, t]));

  async function confirm() {
    if (locked.current || service?.id !== serviceId || service?.status !== "finalizado") return;
    if (!rating) return setError(t("workshopConfirmServiceScreen.ratingRequired"));
    locked.current = true;
    setSending(true);
    setError("");
    try {
      const result = await WorkshopManagementService.confirmWorkshopService(serviceId, { avaliacao: rating });
      if (!result?.success || result.data?.status !== "concluido") throw new Error();
      navigation.navigate("Dashboard", { tab: "pending" });
    } catch (err: any) {
      setError(err?.response?.data?.message || t("workshopConfirmServiceScreen.confirmServiceError"));
    } finally {
      locked.current = false;
      setSending(false);
    }
  }

  const groups = groupRepairs(service);
  const vehicle = service?.primeiro_veiculo;
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <TouchableOpacity disabled={sending} onPress={() => navigation.navigate("Dashboard")} style={styles.back}>
        <FontAwesome name="chevron-left" size={16} color={colors.primary} />
        <Text style={styles.title}>{t("workshopDashboardScreen.confirm")}</Text>
      </TouchableOpacity>
      {loading && <ActivityIndicator color={colors.primary} />}
      {service && <>
        <Text style={styles.title}>{getVehicleName(vehicle, service)} · {vehicle?.placa || service.placa || "—"}</Text>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 16, gap: 12 }}>
          {!groups.length && <Text style={styles.text}>{t("workshopConfirmServiceScreen.noRepairs", "Nenhum reparo discriminado.")}</Text>}
          {groups.map(([type, parts]) => (
            <View key={type} style={styles.card}>
              <Text style={styles.heading}>{t("repairTypes." + type, type)} ({parts.size})</Text>
              <Text style={styles.text}>{[...parts].map(id => {
                const part = CAR_PARTS.find(p => p.id === id);
                return part ? t(part.labelKey) : String(id).replace(/_/g, " ");
              }).join(", ")}</Text>
            </View>
          ))}
        </ScrollView>
        <Text style={styles.text}>{t("workshopConfirmServiceScreen.rating")}</Text>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map(n => (
            <TouchableOpacity key={n} disabled={sending} onPress={() => { setRating(n); setError(""); }}
              accessibilityRole="button" accessibilityLabel={n + " / 5"} accessibilityState={{ selected: n === rating }}
              style={{ padding: 10 }}>
              <FontAwesome name={n <= rating ? "star" : "star-o"} size={26} color={colors.primary} />
            </TouchableOpacity>
          ))}
        </View>
      </>}
      {!!error && <Text accessibilityRole="alert" style={{ color: "#fca5a5", marginVertical: 8 }}>{error}</Text>}
      {service && <TouchableOpacity accessibilityRole="button" disabled={sending} onPress={confirm} style={styles.button}>
        {sending ? <ActivityIndicator color={colors.black} /> :
          <Text style={{ color: colors.black, fontWeight: "700" }}>{t("workshopConfirmServiceScreen.confirm")}</Text>}
      </TouchableOpacity>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 20 },
  back: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16 },
  title: { fontSize: 18, fontWeight: "700", color: colors.white },
  text: { fontSize: 15, lineHeight: 22, color: colors.white },
  card: { backgroundColor: colors.backgroundSurface, padding: 16, borderRadius: 14, gap: 6 },
  heading: { fontWeight: "700", color: colors.primary, fontSize: 16 },
  stars: { flexDirection: "row", justifyContent: "center", marginVertical: 6 },
  button: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 12, padding: 16 },
});
