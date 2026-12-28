import { useAppSettings } from "@/hooks/useAppSettings";
import React, { useRef, useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Modal, FlatList, ActivityIndicator, Linking, ScrollView } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "@/contexts/AuthContext";
import { colors } from "@/theme/colors";
import AppHeader from "@/components/common/AppHeader";
import WorkshopManagementService from "@/services/WorkshopManagementService";
import { formatDate } from "@/utils/date";
import { formatMoneyOrDash } from "@/utils/currency";
import { ErrorAlert } from "@/components/common/ErrorAlert";
import { useTranslation } from "react-i18next";
import { useLanguage } from "@/contexts/LanguageContext";
import { getStatusLabelKey, statusDotStyles } from "@/utils/status";
import AddressRequiredModal from "@/components/common/AddressRequiredModal";
import { MessageCircle, Phone } from "lucide-react-native";
import { DateRangeValue, SearchDateRangeInput } from "@/components/common/SearchDateRangeInput";
import { SearchInput } from "@/components/common/SearchInput";
import { WorkshopConfirmServiceModal } from "./WorkshopConfirmServiceScreen";
import { WorkshopDashboardTab, workshopCardKind, workshopPendingGroup, workshopQuantityLabel, workshopServiceInfo } from "./dashboardPresentation";

type DateFilter = "7" | "15" | "30" | "custom";
const DEFAULT_TAB: WorkshopDashboardTab = "pending";

function ServiceCard({ service, onDetails, onConfirm }: { service: any; onDetails: () => void; onConfirm: () => void }) {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const info = workshopServiceInfo(service);
  const kind = workshopCardKind(service.status);
  const color = statusDotStyles[service.status as keyof typeof statusDotStyles]?.dotColor || colors.textMuted;
  const status = <View style={[styles.badge, { borderColor: color, backgroundColor: color + "18" }]}>
    <Text style={[styles.badgeText, { color }]} numberOfLines={1}>{t(getStatusLabelKey(service.status))}</Text>
  </View>;
  const price = formatMoneyOrDash(info.price, info.currency, locale);
  const date = info.date && !Number.isNaN(new Date(info.date).getTime()) ? formatDate(info.date, locale) : "—";
  const quantity = workshopQuantityLabel(service, t("workshopServiceUpdateScreen.cars"), t("workshopServiceUpdateScreen.days"));
  const identity = [info.model !== "—" ? info.model : null, info.plate !== "—" ? info.plate : null].filter(Boolean).join(" / ");
  const requestIdentity = service.quantidade_tipo === "dias" || !identity ? quantity : identity;
  return <View style={styles.card}>
    <TouchableOpacity accessibilityRole="button" onPress={onDetails} activeOpacity={0.72} style={styles.cardBody}>
      {kind === "request" ? <>
        <View style={styles.cardRow}>
          <Text style={[styles.cardTitle, styles.grow]} numberOfLines={2}>{requestIdentity}</Text>
          {status}
        </View>
        <View style={styles.cardRow}>
          <Text style={styles.secondary} numberOfLines={1}>{date}</Text>
          <Text style={styles.price} numberOfLines={1}>{price}</Text>
        </View>
      </> : kind === "completed" ? <>
        <View style={styles.cardRow}>
          <Text style={[styles.cardTitle, styles.grow]} numberOfLines={2}>{info.model}</Text>
          <Text style={styles.plate} numberOfLines={1}>{info.plate}</Text>
          <Text style={styles.price} numberOfLines={1}>{price}</Text>
        </View>
        <View style={styles.cardRow}>
          <Text style={[styles.secondary, styles.grow]} numberOfLines={1}>{info.technician}</Text>
          <Text style={styles.secondary} numberOfLines={1}>{date}</Text>
        </View>
      </> : <>
        <View style={styles.cardRow}>
          <Text style={[styles.cardTitle, styles.grow]} numberOfLines={2}>{info.model}</Text>
          <Text style={styles.plate} numberOfLines={1}>{info.plate}</Text>
          {status}
        </View>
        <View style={styles.cardRow}>
          <Text style={[styles.secondary, styles.grow]} numberOfLines={1}>{info.technician}</Text>
          <Text style={styles.secondary} numberOfLines={1}>{date}</Text>
          <Text style={styles.price} numberOfLines={1}>{price}</Text>
        </View>
      </>}
    </TouchableOpacity>
    {service.status === "finalizado" && <TouchableOpacity accessibilityRole="button" style={styles.fullButton} onPress={onConfirm}>
      <Text style={styles.fullButtonText}>{t("workshopDashboardScreen.confirm")}</Text>
    </TouchableOpacity>}
  </View>;
}

export default function WorkshopDashboardScreen() {
  const { authData } = useAuth();
  const contacts = useAppSettings()?.dashboard;
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { t } = useTranslation();
  const [tab, setTab] = useState<WorkshopDashboardTab>(DEFAULT_TAB);
  const activeTab = useRef<WorkshopDashboardTab>(DEFAULT_TAB);
  const [items, setItems] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const seq = useRef(0);
  const loadingRef = useRef(false);
  const [completedFilter, setCompletedFilter] = useState<DateFilter>("7");
  const [customWorkshopPlate, setCustomWorkshopPlate] = useState("");
  const [customDateRange, setCustomDateRange] = useState<DateRangeValue>({ start: null, end: null });
  const filtersRef = useRef({ filter: completedFilter, term: customWorkshopPlate, dates: customDateRange });
  filtersRef.current = { filter: completedFilter, term: customWorkshopPlate, dates: customDateRange };
  const [confirmationId, setConfirmationId] = useState<number | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [creatingService, setCreatingService] = useState(false);
  const [serviceCreatedId, setServiceCreatedId] = useState<number | null>(null);
  const [hasPreferredTechs, setHasPreferredTechs] = useState(false);
  const [showAddressRequiredModal, setShowAddressRequiredModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requesting = useRef(false);

  async function load(group = activeTab.current, nextPage = 1, append = false, override?: DateFilter) {
    if (append && loadingRef.current) return;
    const token = ++seq.current;
    loadingRef.current = true;
    setLoading(!append);
    setLoadingMore(append);
    setLoadFailed(false);
    try {
      const { filter, term, dates } = filtersRef.current;
      const selected = override ?? filter;
      const params = selected === "custom" ? { oficinaPlaca: term, data_inicial: dates.start, data_final: dates.end } : { dias: Number(selected) };
      const result = group === "history"
        ? await WorkshopManagementService.getServiceHistory(nextPage, params)
        : await WorkshopManagementService.getPendingServices(nextPage, workshopPendingGroup(group));
      if (seq.current !== token || activeTab.current !== group) return;
      const data = result?.data;
      if (!Array.isArray(data?.data)) throw new Error("Invalid service list");
      setItems(prev => append ? [...prev, ...data.data.filter((s: any) => !prev.some(p => p.id === s.id))] : data.data);
      setPage(nextPage);
      setLastPage(Number(data.last_page) || 1);
    } catch {
      if (seq.current === token) setLoadFailed(true);
    } finally {
      if (seq.current === token) {
        loadingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }

  function changeTab(next: WorkshopDashboardTab) {
    if (activeTab.current !== next) {
      setItems([]);
      setPage(1);
      setLastPage(1);
    }
    activeTab.current = next;
    setTab(next);
    void load(next);
  }

  useFocusEffect(useCallback(() => {
    const requested = route.params?.tab;
    const next = requested === "confirm" || requested === "history" || requested === "pending" ? requested : activeTab.current;
    changeTab(next);
    return () => {
      seq.current++;
      loadingRef.current = false;
      if (route.params?.tab) navigation.setParams({ tab: undefined });
    };
  }, [route.params?.tab]));

  useEffect(() => {
    if (tab !== "history" || completedFilter !== "custom") return;
    const timer = setTimeout(() => { if (activeTab.current === "history") void load("history"); }, 500);
    return () => clearTimeout(timer);
  }, [customWorkshopPlate, completedFilter, tab]);

  async function handleCreateService() {
    if (requesting.current) return;
    requesting.current = true;
    setError(null);
    setServiceCreatedId(null);
    setCreatingService(true);
    setShowModal(true);
    try {
      const res = await WorkshopManagementService.createWorkshopService({});
      const serviceId = Number(res?.data?.id);
      if (!Number.isSafeInteger(serviceId) || serviceId <= 0) throw new Error("Invalid request");
      setServiceCreatedId(serviceId);
      setHasPreferredTechs(Boolean(res.possuiPreferidos));
      changeTab("pending");
    } catch (err: any) {
      setShowModal(false);
      if (err?.response?.data?.address_required) setShowAddressRequiredModal(true);
      else setError(err?.response?.data?.message || t("workshopServiceUpdateScreen.submitError"));
    } finally {
      requesting.current = false;
      setCreatingService(false);
    }
  }

  function openDetails(service: any) {
    if (service.status === "em_breve") navigation.navigate("ServiceUpdate", { serviceId: Number(service.id) });
    else if (service.ultima_pericia?.id) navigation.navigate("InspectionDetails", { inspectionId: service.ultima_pericia.id });
    else navigation.navigate("ServiceDetail", { serviceId: service.id });
  }

  const tabs: { key: WorkshopDashboardTab; label: string }[] = [
    { key: "confirm", label: t("workshopDashboardScreen.confirm") },
    { key: "pending", label: t("workshopDashboardScreen.requested") },
    { key: "history", label: t("workshopDashboardScreen.completed") },
  ];
  const filters: { value: DateFilter; label: string }[] = [
    { value: "7", label: t("technicianDashboardScreen.filterCompleted.7Days") },
    { value: "15", label: t("technicianDashboardScreen.filterCompleted.15Days") },
    { value: "30", label: t("technicianDashboardScreen.filterCompleted.30Days") },
    { value: "custom", label: t("technicianDashboardScreen.filterCompleted.custom") },
  ];

  const historyHeader = tab === "history" ? <View style={{ marginBottom: 16 }}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersContainer}>
      {filters.map(filter => <TouchableOpacity key={filter.value} style={[styles.filterButton, completedFilter === filter.value && styles.filterActive]} onPress={() => {
        setCustomWorkshopPlate("");
        setCustomDateRange({ start: null, end: null });
        setCompletedFilter(filter.value);
        filtersRef.current = { filter: filter.value, term: "", dates: { start: null, end: null } };
        void load("history", 1, false, filter.value);
      }}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.filterText, completedFilter === filter.value && styles.filterActiveText]}>{filter.label}</Text>
      </TouchableOpacity>)}
    </ScrollView>
    {completedFilter === "custom" && <View style={{ paddingHorizontal: 20, marginTop: 12, gap: 12 }}>
      <SearchDateRangeInput value={customDateRange} onChange={setCustomDateRange} onConfirm={() => void load("history")} buttonText={t("common.confirm")} placeholder={t("technicianDashboardScreen.searchDatePlaceholder")} />
      <SearchInput placeholder={t("technicianDashboardScreen.searchWorkshopOrPlate")} value={customWorkshopPlate} onChangeText={setCustomWorkshopPlate} />
    </View>}
  </View> : null;

  return <View style={styles.container}>
    <AppHeader logo={require("@/assets/binotto-dog-logo-cropped.png")} title={authData?.name} subtitle={t("workshopDashboardScreen.subtitle")} />
    {error && <ErrorAlert message={error} onClose={() => setError(null)} />}
    <TouchableOpacity style={styles.requestButton} disabled={creatingService} onPress={handleCreateService}>
      <MaterialCommunityIcons name="plus" size={24} color={colors.black} />
      <Text style={styles.requestText}>{t("workshopDashboardScreen.requestTechnician")}</Text>
    </TouchableOpacity>
    {(contacts?.whatsapp || contacts?.telefone) && <View style={styles.contactRow}>
      {contacts.whatsapp && <TouchableOpacity style={[styles.contact, { borderColor: "#1b523d", backgroundColor: "#052e1d" }]} onPress={() => Linking.openURL("https://wa.me/393484217201")}>
        <MessageCircle size={20} color="#34d399" /><Text style={{ color: "#34d399", fontWeight: "600" }}>{t("workshopDashboardScreen.whatsapp")}</Text>
      </TouchableOpacity>}
      {contacts.telefone && <TouchableOpacity style={[styles.contact, { borderColor: "#664a19", backgroundColor: "#3b2f05" }]} onPress={() => Linking.openURL("tel:+393484217201")}>
        <Phone size={20} color={colors.primary} /><Text style={{ color: colors.primary, fontWeight: "600" }}>{t("workshopDashboardScreen.phone")}</Text>
      </TouchableOpacity>}
    </View>}
    <View style={styles.tabs}>
      {tabs.map(item => <TouchableOpacity key={item.key} accessibilityRole="tab" accessibilityState={{ selected: tab === item.key }} style={[styles.tab, tab === item.key && styles.activeTab]} onPress={() => changeTab(item.key)}>
        <Text style={[styles.tabText, tab === item.key && styles.activeTabText]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{item.label}</Text>
      </TouchableOpacity>)}
    </View>
    {loadFailed && <Text accessibilityRole="alert" style={styles.listLoadError}>{t("workshopDashboardScreen.servicesLoadFailed")}</Text>}
    <FlatList
      key={tab}
      style={{ flex: 1 }}
      data={items}
      keyExtractor={item => String(item.id)}
      refreshing={loading}
      onRefresh={() => void load(tab)}
      onEndReached={() => { if (!loadingRef.current && page < lastPage) void load(tab, page + 1, true); }}
      onEndReachedThreshold={0.3}
      ListHeaderComponent={historyHeader}
      ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.primary} /> : null}
      ListEmptyComponent={!loading && !loadFailed ? <Text style={styles.empty}>{t(tab === "confirm" ? "workshopDashboardScreen.noConfirmation" : tab === "history" ? "workshopDashboardScreen.noHistoryFound" : "workshopDashboardScreen.noPendingServices")}</Text> : null}
      renderItem={({ item }) => <ServiceCard service={item} onDetails={() => openDetails(item)} onConfirm={() => setConfirmationId(Number(item.id))} />}
    />
    {confirmationId !== null && <WorkshopConfirmServiceModal serviceId={confirmationId} onClose={() => setConfirmationId(null)} onConfirmed={() => {
      setConfirmationId(null);
      void load(activeTab.current);
    }} />}
    <Modal visible={showModal} transparent animationType="fade" onRequestClose={() => { if (!creatingService) setShowModal(false); }}>
      <View style={styles.modalOverlay}><View style={styles.modal}>
        <Text style={styles.modalTitle}>{t(creatingService ? "workshopDashboardScreen.creatingRequest" : "workshopDashboardScreen.requestCreatedTitle")}</Text>
        <Text style={styles.modalText}>{t(creatingService ? "workshopDashboardScreen.waitAMoment" : hasPreferredTechs ? "workshopDashboardScreen.preferredTechsNotified" : "workshopDashboardScreen.techniciansNotified")}</Text>
        {creatingService ? <ActivityIndicator color={colors.primary} /> : <TouchableOpacity style={styles.fullButton} onPress={() => {
          if (!serviceCreatedId) return;
          setShowModal(false);
          navigation.navigate("ServiceUpdate", { serviceId: serviceCreatedId });
        }}><Text style={styles.fullButtonText}>{t("workshopDashboardScreen.advance")}</Text></TouchableOpacity>}
      </View></View>
    </Modal>
    <AddressRequiredModal visible={showAddressRequiredModal} onClose={() => setShowAddressRequiredModal(false)} />
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  requestButton: { marginTop: 24, marginHorizontal: 20, backgroundColor: colors.primary, borderRadius: 16, height: 54, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10 },
  requestText: { color: colors.black, fontWeight: "700", fontSize: 16 },
  contactRow: { flexDirection: "row", gap: 12, marginHorizontal: 20, marginTop: 16 },
  contact: { flex: 1, borderWidth: 1, borderRadius: 14, height: 50, justifyContent: "center", alignItems: "center", flexDirection: "row", gap: 8 },
  tabs: { flexDirection: "row", marginTop: 24, marginBottom: 18, marginHorizontal: 20, backgroundColor: colors.backgroundSurface, borderRadius: 14, padding: 4, borderWidth: 1, borderColor: colors.borderMuted },
  tab: { flex: 1, minHeight: 36, justifyContent: "center", alignItems: "center", borderRadius: 10, paddingHorizontal: 3 },
  activeTab: { backgroundColor: colors.background },
  tabText: { color: colors.textMuted, fontWeight: "600", fontSize: 14 },
  activeTabText: { color: colors.white, fontWeight: "600" },
  card: { marginHorizontal: 20, marginBottom: 12, backgroundColor: colors.card_item, borderRadius: 14, borderWidth: 1, borderColor: colors.borderMutedCard, padding: 12 },
  cardBody: { gap: 12 },
  cardRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  cardTitle: { color: colors.white, fontWeight: "700", fontSize: 14 },
  plate: { color: colors.white, fontWeight: "600", fontSize: 13, maxWidth: "32%" },
  badge: { borderWidth: 1, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999, maxWidth: "42%" },
  badgeText: { fontSize: 11, fontWeight: "600" },
  secondary: { color: colors.text, fontSize: 12 },
  price: { color: colors.white, fontSize: 13, fontWeight: "700", maxWidth: "36%" },
  fullButton: { marginTop: 12, backgroundColor: colors.primary, minHeight: 42, borderRadius: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  fullButtonText: { color: colors.black, fontWeight: "800", fontSize: 14 },
  listLoadError: { color: "#fca5a5", marginHorizontal: 20, marginBottom: 8 },
  empty: { color: colors.textMuted, textAlign: "center", marginTop: 20 },
  filtersContainer: { paddingHorizontal: 20, gap: 8 },
  filterButton: { minWidth: 76, height: 27, paddingHorizontal: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.borderMutedCard, justifyContent: "center", alignItems: "center" },
  filterActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  filterActiveText: { color: colors.black },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center", padding: 24 },
  modal: { backgroundColor: colors.backgroundSurface, width: "100%", borderRadius: 20, padding: 24, gap: 12 },
  modalTitle: { color: colors.white, fontSize: 20, fontWeight: "700" },
  modalText: { color: colors.textMuted, lineHeight: 22 },
});
