import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { colors } from "@/theme/colors";
import { Text } from "./Text";

export function InspectionActions({ onStart, onSave, onPdf, starting = false, saving = false, pdfDisabled = false, pdfLabel }: {
  onStart?: () => void;
  onSave: () => void;
  onPdf: () => void;
  starting?: boolean;
  saving?: boolean;
  pdfDisabled?: boolean;
  pdfLabel?: string;
}) {
  const { t } = useTranslation();
  const busy = starting || saving;
  return <View style={styles.actions}>
    {onStart && <Pressable accessibilityRole="button" accessibilityLabel={t("inspectionActions.start")}
      accessibilityState={{ busy: starting, disabled: busy }} disabled={busy}
      onPress={onStart} style={[styles.button, styles.start]}>
      {starting ? <ActivityIndicator color={colors.black} /> : <Text style={styles.label}>{t("inspectionActions.start")}</Text>}
    </Pressable>}
    <View style={styles.row}>
      <Pressable accessibilityRole="button" onPress={onSave} disabled={busy} style={[styles.button, styles.save]}>
        <Text style={styles.label}>{t("inspectionActions.save")}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onPdf} disabled={busy || pdfDisabled} style={[styles.button, styles.pdf]}>
        <Text style={[styles.label, styles.pdfLabel]}>{pdfLabel ?? t("inspectionActions.pdf")}</Text>
      </Pressable>
    </View>
    {saving && <ActivityIndicator color={colors.primary} />}
  </View>;
}

const styles = StyleSheet.create({
  actions: { gap: 10, marginTop: 12 },
  row: { flexDirection: "row", gap: 10 },
  button: { minHeight: 46, borderRadius: 12, paddingHorizontal: 8, alignItems: "center", justifyContent: "center" },
  start: { backgroundColor: colors.success },
  save: { flex: 1, backgroundColor: colors.primary },
  pdf: { flex: 1, backgroundColor: colors.black, borderWidth: 1, borderColor: colors.primary },
  label: { color: colors.black, fontWeight: "800", textAlign: "center" },
  pdfLabel: { color: colors.primary },
});
