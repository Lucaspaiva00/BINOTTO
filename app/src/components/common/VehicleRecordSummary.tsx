import { Calendar, Car } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useLanguage } from "@/contexts/LanguageContext";
import { colors } from "@/theme/colors";
import { formatMoneyOrDash } from "@/utils/currency";
import { formatDate } from "@/utils/date";
import { Text } from "./Text";

interface Props {
  compact?: boolean;
  client?: string | null;
  model: string;
  plate?: string | null;
  date?: string | null;
  amount?: number | string | null;
  currency?: string | null;
  status?: { label: string; color: string };
}

export function VehicleRecordSummary({ compact = false, client, model, plate, date, amount, currency, status }: Props) {
  const { locale } = useLanguage();
  if (compact) return <View style={styles.compactCard}>
    <View style={styles.row}>
      <Text style={styles.client} numberOfLines={1} ellipsizeMode="tail">{client || "—"}</Text>
      {status && <Text numberOfLines={1} style={[styles.badge, { color: status.color, borderColor: status.color }]}>{status.label}</Text>}
    </View>
    <View style={[styles.row, styles.compactVehicleRow]}>
      <Text style={styles.compactModel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} ellipsizeMode="tail">{model || "—"}</Text>
      <Text style={styles.compactPlate} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{plate || "—"}</Text>
      <View style={styles.compactDate}>
        <Calendar size={12} color={colors.primary} />
        <Text style={styles.date} numberOfLines={1}>{date ? formatDate(date, locale) : "—"}</Text>
      </View>
    </View>
  </View>;
  return <View style={styles.card}>
    <View style={styles.row}>
      <Text style={styles.client} numberOfLines={2}>{client || "—"}</Text>
      {status && <Text style={[styles.badge, { color: status.color, borderColor: status.color }]}>{status.label}</Text>}
    </View>
    <View style={styles.row}>
      <View style={styles.inline}><Car size={16} color={colors.primary} /><Text style={styles.strong}>{plate || "—"}</Text></View>
      {amount != null && <Text style={styles.strong}>{formatMoneyOrDash(amount, currency ?? undefined, locale)}</Text>}
    </View>
    <View style={styles.row}>
      <Text style={styles.client} numberOfLines={2}>{model}</Text>
      <View style={styles.inline}><Calendar size={13} color={colors.primary} /><Text style={styles.date}>{date ? formatDate(date, locale) : "—"}</Text></View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  compactCard: { gap: 8 },
  compactVehicleRow: { gap: 6 },
  compactModel: { flex: 1, minWidth: 0, color: colors.white, fontSize: 14, fontWeight: "600" },
  compactPlate: { flexShrink: 1, maxWidth: "31%", color: colors.white, fontSize: 13, fontWeight: "600" },
  compactDate: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 0 },
  card: { backgroundColor: colors.backgroundCard, borderRadius: 12, padding: 12, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  inline: { flexDirection: "row", alignItems: "center", gap: 6 },
  client: { flex: 1, color: colors.textMuted, fontSize: 14 },
  strong: { color: colors.white, fontSize: 16, fontWeight: "700" },
  date: { color: colors.textMuted, fontSize: 12 },
  badge: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, fontSize: 12 },
});
