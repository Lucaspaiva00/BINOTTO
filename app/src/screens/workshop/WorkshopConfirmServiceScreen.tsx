import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FontAwesome } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import WorkshopManagementService from "@/services/WorkshopManagementService";
import { colors } from "@/theme/colors";
import { CAR_PARTS } from "@/utils/carParts";
import { REPAIR_COLORS } from "@/theme/repairColors";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatDate } from "@/utils/date";
import { workshopRepairRows, workshopServiceInfo } from "./dashboardPresentation";

type Props = { serviceId: number; onClose: () => void; onConfirmed: () => void };

export function WorkshopConfirmServiceModal({ serviceId, onClose, onConfirmed }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const [service, setService] = useState<any>(null);
  const [rating, setRating] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const locked = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setService(null);
    setRating(0);
    setPage(0);
    setError("");
    WorkshopManagementService.getServiceById(serviceId)
      .then(res => {
        if (!active) return;
        if (Number(res?.data?.id) !== serviceId || res.data.status !== "finalizado") {
          setError(t("workshopConfirmServiceScreen.loadServiceError"));
          return;
        }
        setService(res.data);
      })
      .catch(() => { if (active) setError(t("workshopConfirmServiceScreen.loadServiceError")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [serviceId, t]);

  async function confirm() {
    if (locked.current || Number(service?.id) !== serviceId || service?.status !== "finalizado") return;
    if (!rating) return setError(t("workshopConfirmServiceScreen.ratingRequired"));
    locked.current = true;
    setSending(true);
    setError("");
    try {
      const result = await WorkshopManagementService.confirmWorkshopService(serviceId, { avaliacao: rating });
      if (!result?.success || result.data?.status !== "concluido") throw new Error();
      onConfirmed();
    } catch (err: any) {
      setError(err?.response?.data?.message || t("workshopConfirmServiceScreen.confirmServiceError"));
    } finally {
      locked.current = false;
      setSending(false);
    }
  }

  const info = workshopServiceInfo(service ?? {});
  const rows = workshopRepairRows(service);
  // A compact, fixed-height summary. On shorter devices use pages, not vertical scrolling.
  const rowHeight = 25;
  const usable = height - insets.top - insets.bottom - 28;
  const perPage = Math.max(3, Math.min(14, Math.floor((usable - 304) / rowHeight)));
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  const currentPage = Math.min(page, pageCount - 1);
  const displayed = rows.slice(currentPage * perPage, (currentPage + 1) * perPage);
  const date = info.date && !Number.isNaN(new Date(info.date).getTime()) ? formatDate(info.date, locale) : "—";

  return <Modal visible transparent animationType="fade" presentationStyle="overFullScreen" onRequestClose={() => { if (!locked.current) onClose(); }}>
    <View style={[styles.overlay, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <View accessibilityViewIsModal style={[styles.sheet, { maxHeight: Math.max(200, usable) }]}>
        <View style={styles.header}>
          <Text style={styles.title}>{t("workshopConfirmServiceScreen.title")}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("common.close", "Fechar")} disabled={sending} onPress={onClose} style={styles.close}>
            <FontAwesome name="times" size={18} color={colors.white} />
          </TouchableOpacity>
        </View>
        {loading && <ActivityIndicator color={colors.primary} style={{ margin: 24 }} />}
        {service && <>
          <View style={styles.identity}>
            <Text style={[styles.vehicle, styles.flex]} numberOfLines={1}>{info.model}</Text>
            <Text style={styles.vehicle} numberOfLines={1}>{info.plate}</Text>
          </View>
          <View style={styles.identity}>
            <Text style={[styles.meta, styles.flex]} numberOfLines={1}>{info.technician}</Text>
            <Text style={styles.meta} numberOfLines={1}>{date}</Text>
          </View>
          <Text style={styles.summaryTitle}>{t("workshopConfirmServiceScreen.summary")}</Text>
          <View style={styles.table}>
            <View style={[styles.row, styles.tableHeader, { height: rowHeight }]}>
              <Text style={[styles.cell, styles.flex]} numberOfLines={1}>{t("inspectionSummary.piece")}</Text>
              <Text style={[styles.cell, styles.repair]} numberOfLines={1}>{t("inspectionModal.repairType")}</Text>
              <Text style={[styles.cell, styles.count]} numberOfLines={1} adjustsFontSizeToFit>{t("inspectionSummary.dents", "Amassados")}</Text>
            </View>
            {displayed.map(row => {
              const label = CAR_PARTS.find(part => part.id === row.part)?.labelKey;
              const color = REPAIR_COLORS[row.type as keyof typeof REPAIR_COLORS] ?? colors.textMuted;
              return <View key={row.part} style={[styles.row, { height: rowHeight }]}>
                <Text style={[styles.cell, styles.flex]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>{label ? t(label) : row.part.replace(/_/g, " ")}</Text>
                <View style={[styles.repair, styles.repairCell]}>
                  <View style={[styles.dot, { backgroundColor: color }]} />
                  <Text style={[styles.cell, styles.flex]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.76}>{t("repairTypes." + row.type, row.type)}</Text>
                </View>
                <Text style={[styles.cell, styles.count]}>{row.dents != null && Number.isFinite(row.dents) ? row.dents : "—"}</Text>
              </View>;
            })}
            {!displayed.length && <Text style={styles.empty}>{t("workshopConfirmServiceScreen.noRepairs", "Nenhum reparo discriminado.")}</Text>}
          </View>
          {pageCount > 1 && <View style={styles.pager}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("workshopConfirmServiceScreen.previousPage")} disabled={currentPage === 0} onPress={() => setPage(currentPage - 1)} style={styles.pageButton}>
              <FontAwesome name="chevron-left" size={14} color={currentPage === 0 ? colors.textMuted : colors.primary} />
            </TouchableOpacity>
            <Text style={styles.meta}>{currentPage + 1} / {pageCount}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("workshopConfirmServiceScreen.nextPage")} disabled={currentPage + 1 === pageCount} onPress={() => setPage(currentPage + 1)} style={styles.pageButton}>
              <FontAwesome name="chevron-right" size={14} color={currentPage + 1 === pageCount ? colors.textMuted : colors.primary} />
            </TouchableOpacity>
          </View>}
          <Text style={styles.ratingLabel}>{t("workshopConfirmServiceScreen.rating")}</Text>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map(n => <TouchableOpacity key={n} disabled={sending} onPress={() => { setRating(n); setError(""); }} accessibilityRole="button" accessibilityLabel={n + " / 5"} accessibilityState={{ selected: n === rating }} style={styles.star}>
              <FontAwesome name={n <= rating ? "star" : "star-o"} size={25} color={colors.primary} />
            </TouchableOpacity>)}
          </View>
        </>}
        {!!error && <Text accessibilityRole="alert" style={styles.error} numberOfLines={2}>{error}</Text>}
        {service && <TouchableOpacity accessibilityRole="button" disabled={sending} onPress={confirm} style={styles.button}>
          {sending ? <ActivityIndicator color={colors.black} /> : <Text style={styles.buttonText}>{t("workshopConfirmServiceScreen.confirm")}</Text>}
        </TouchableOpacity>}
      </View>
    </View>
  </Modal>;
}

// Retains the existing workshop-only route for the calendar and detail screens.
export default function WorkshopConfirmServiceScreen() {
  const navigation = useNavigation<any>();
  const { serviceId } = useRoute<any>().params;
  const focused = useIsFocused();
  return <View style={{ flex: 1, backgroundColor: colors.background }}>
    {focused && <WorkshopConfirmServiceModal serviceId={Number(serviceId)} onClose={() => navigation.goBack()} onConfirmed={() => navigation.navigate("Dashboard", { tab: "confirm" })} />}
  </View>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.72)", alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  sheet: { width: "100%", maxWidth: 500, backgroundColor: colors.backgroundCard, borderRadius: 18, borderWidth: 1, borderColor: colors.borderMutedCard, padding: 12, gap: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { color: colors.white, fontWeight: "700", fontSize: 17, flex: 1 },
  close: { padding: 8 },
  identity: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  vehicle: { color: colors.white, fontSize: 14, fontWeight: "700" },
  meta: { color: colors.textMuted, fontSize: 12 },
  summaryTitle: { color: colors.white, fontSize: 13, fontWeight: "700", marginTop: 4 },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 6, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  tableHeader: { backgroundColor: colors.backgroundSurface },
  cell: { color: colors.white, fontSize: 11 },
  repair: { width: "40%" },
  repairCell: { flexDirection: "row", alignItems: "center", gap: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  count: { width: 45, textAlign: "right" },
  empty: { color: colors.textMuted, padding: 8, fontSize: 12 },
  pager: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 18 },
  pageButton: { paddingVertical: 4, paddingHorizontal: 10 },
  ratingLabel: { color: colors.white, fontWeight: "600", fontSize: 13, textAlign: "center" },
  stars: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  star: { paddingVertical: 3, paddingHorizontal: 9 },
  button: { minHeight: 44, backgroundColor: colors.primary, borderRadius: 10, justifyContent: "center", alignItems: "center", padding: 10 },
  buttonText: { color: colors.black, fontWeight: "800" },
  error: { color: "#fca5a5", fontSize: 12 },
});
