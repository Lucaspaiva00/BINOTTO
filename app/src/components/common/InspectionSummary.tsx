import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { colors } from "@/theme/colors";
import { REPAIR_COLORS } from "@/theme/repairColors";
import type { PartInspection } from "@/types/carParts";
import { CAR_PARTS } from "@/utils/carParts";

type Props = {
  parts: Record<string, PartInspection>;
  visible?: Record<string, boolean>;
  onSelectPart?: (id: string) => void;
};

export default function InspectionSummary({ parts, onSelectPart, visible }: Props) {
  const { t, i18n } = useTranslation();
  const show = (key: string) => visible === undefined || visible[key] === true;
  const order = ["capo", "paralama_dianteiro_esq", "porta_dianteira_esq", "porta_traseira_esq", "lateral_esq", "coluna_esq",
    "tampa_superior", "tampa_inferior", "lateral_dir", "porta_traseira_dir", "porta_dianteira_dir", "paralama_dianteiro_dir", "coluna_dir", "teto"];
  const labels = new Map(CAR_PARTS.map(({ id, labelKey }) => [id, labelKey]));
  const rows = order.filter(id => parts[id]);
  if (!rows.length) return null;

  return <View style={styles.panel}>
    <Text style={styles.title}>{({ pt: "Resumo", en: "Summary", it: "Riepilogo", fr: "Résumé" } as Record<string, string>)[i18n.language.slice(0, 2)] ?? "Resumo"}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator nestedScrollEnabled>
      <View>
        <View style={[styles.row, styles.header]}>
          <Text style={styles.piece}>{t("inspectionSummary.piece")}</Text>
          {visible?.tipo_reparo !== false && <Text style={styles.repair}>{t("inspectionModal.repairType")}</Text>}
          {show("amassados") && <Text style={styles.metric}>{t("inspectionSummary.dents", "Amassados")}</Text>}
          {show("menor_25") && <Text style={styles.metric}>{t("inspectionSummary.smallImpacts")}</Text>}
          {show("de_25_a_50") && <Text style={styles.metric}>25–50 mm</Text>}
          {show("maior_50") && <Text style={styles.metric}>&gt;50 mm</Text>}
          {show("cola") && <Text style={styles.metric}>{t("inspectionSummary.glue")}</Text>}
          {show("aluminio") && <Text style={styles.metric}>{t("inspectionSummary.aluminum")}</Text>}
          {show("pintura") && <Text style={styles.metric}>{t("repairTypes.PINTURA")}</Text>}
          {show("porcentagem") && <Text style={styles.metric}>%</Text>}
          {show("ut") && <Text style={styles.metric}>UT</Text>}
          {show("valor_peca") && <Text style={styles.metric}>{t("inspectionSummary.total")}</Text>}
          {visible?.fotos !== false && <Text style={styles.metric}>{t("inspectionModal.photos")}</Text>}
        </View>
        {rows.map(id => {
          const part = parts[id];
          const label = t(labels.get(id) ?? id);
          return <View key={id} style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityLabel={label}
              disabled={!onSelectPart} style={styles.piece} onPress={() => onSelectPart?.(id)}>
              <Text style={styles.pieceText}>{label}</Text>
            </Pressable>
            {visible?.tipo_reparo !== false && <View style={[styles.repair, styles.repairCell]}>
              <View style={[styles.dot, { backgroundColor: REPAIR_COLORS[part.tipoReparo] }]} />
              <Text style={styles.text}>{t(`repairTypes.${part.tipoReparo}`)}</Text>
            </View>}
            {show("amassados") && <Text style={styles.metric}>{part.quantidadeAmassados || ((part.especificacoes?.amassadosMenor25 ?? part.quantidadeImpactosMenor25 ?? 0) + (part.especificacoes?.amassados25a50 ?? 0) + (part.especificacoes?.amassadosMaior50 ?? 0))}</Text>}
            {show("menor_25") && <Text style={styles.metric}>{part.especificacoes?.amassadosMenor25 ?? part.quantidadeImpactosMenor25 ?? "—"}</Text>}
            {show("de_25_a_50") && <Text style={styles.metric}>{part.especificacoes?.amassados25a50 ?? "—"}</Text>}
            {show("maior_50") && <Text style={styles.metric}>{part.especificacoes?.amassadosMaior50 ?? "—"}</Text>}
            {show("cola") && <Text style={styles.metric}>{part.especificacoes?.cola ? "✓" : "—"}</Text>}
            {show("aluminio") && <Text style={styles.metric}>{(part.especificacoes?.aluminio ?? part.tipoReparo.startsWith("ALUMINIO_")) ? "✓" : "—"}</Text>}
            {show("pintura") && <Text style={styles.metric}>{["PINTURA", "ALUMINIO_PINTURA"].includes(part.tipoReparo) ? "✓" : "—"}</Text>}
            {show("porcentagem") && <Text style={styles.metric}>{part.especificacoes?.percentual == null ? "—" : `${part.especificacoes.percentual}%`}</Text>}
            {show("ut") && <Text style={styles.metric}>{part.especificacoes?.ut ?? "—"}</Text>}
            {show("valor_peca") && <Text style={styles.metric}>{part.tipoReparo === "TROCA" ? t("inspectionSummary.newPart") : part.especificacoes?.total ?? "—"}</Text>}
            {visible?.fotos !== false && <Text style={styles.metric}>{part.fotos?.length ?? 0}</Text>}
          </View>;
        })}
      </View>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  panel: { paddingVertical: 12, borderTopWidth: 1, borderColor: colors.border },
  title: { color: colors.white, fontWeight: "700", marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 44, borderBottomWidth: 1, borderColor: colors.border },
  header: { backgroundColor: colors.background },
  piece: { width: 150, paddingHorizontal: 8, color: colors.white },
  pieceText: { color: colors.white, fontWeight: "600" },
  repair: { width: 150, paddingHorizontal: 8, color: colors.white },
  repairCell: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  metric: { width: 85, textAlign: "center", color: colors.white, fontSize: 12 },
  text: { color: colors.white, fontSize: 12 },
});
