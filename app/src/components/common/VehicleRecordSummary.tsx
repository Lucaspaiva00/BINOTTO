import { Calendar, Car } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useLanguage } from "@/contexts/LanguageContext";
import { colors } from "@/theme/colors";
import { formatMoneyOrDash } from "@/utils/currency";
import { formatDate } from "@/utils/date";
import { Text } from "./Text";

interface Props {
  client?: string | null;
  model: string;
  plate?: string | null;
  date?: string | null;
  amount?: number | string | null;
  currency?: string | null;
  status?: { label: string; color: string };
}

export function VehicleRecordSummary({ client, model, plate, date, amount, currency, status }: Props) {
  const { locale } = useLanguage();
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
  card: { backgroundColor: colors.backgroundCard, borderRadius: 12, padding: 12, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  inline: { flexDirection: "row", alignItems: "center", gap: 6 },
  client: { flex: 1, color: colors.textMuted, fontSize: 14 },
  strong: { color: colors.white, fontSize: 16, fontWeight: "700" },
  date: { color: colors.textMuted, fontSize: 12 },
  badge: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, fontSize: 12 },
});
