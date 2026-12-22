import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { GLOBAL } from "@/constants/global";
import { useAuth } from "@/contexts/AuthContext";
import { colors } from "@/theme/colors";

const nativePdf = requireOptionalNativeModule<{
  pages(uri: string): Promise<string[]>;
  save(uris: string[], photos: boolean): Promise<boolean>;
}>("BinottoPdf");

type Props = { service?: boolean; inspectionId: number; role: "tecnico" | "oficina"; onClose: () => void };

export default function PdfActionModal({ service = false, inspectionId, role, onClose }: Props) {
  const { authToken, authData } = useAuth();
  const insets = useSafeAreaInsets();
  const [document, setDocument] = useState<{ uri: string; pages: string[] }>();
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const uri = FileSystem.cacheDirectory + "pericia-" + inspectionId + "-" + Date.now() + ".pdf";
    let pages: string[] = [];
    const cleanup = () => {
      for (const file of [uri, ...pages]) void FileSystem.deleteAsync(file, { idempotent: true }).catch(() => {});
    };
    async function load() {
      if (!nativePdf || !authToken || !authData || !FileSystem.cacheDirectory) throw new Error();
      const result = await FileSystem.downloadAsync(GLOBAL.baseURL + "/" + role + (service ? "/servicos/" : "/pericias/") + inspectionId + "/pdf", uri, {
        headers: { Authorization: "Bearer " + authToken, "X-Binotto-Perfil": authData.profile },
      });
      if (result.status !== 200 || !active) throw new Error();
      pages = await nativePdf.pages(uri);
      if (!pages.length) throw new Error();
      if (active) setDocument({ uri, pages });
      else cleanup();
    }
    setIndex(0);
    setDocument(undefined);
    setError("");
    load().catch(() => {
      cleanup();
      if (active) setError("Não foi possível abrir a prévia. Feche e tente novamente.");
    });
    return () => { active = false; cleanup(); };
  }, [inspectionId, service, role, authToken, authData?.profile]);

  async function run(action: "pdf" | "photos" | "share") {
    if (!document || !nativePdf || busy) return;
    setBusy(true);
    try {
      if (action === "share") {
        if (!(await Sharing.isAvailableAsync())) throw new Error();
        await Sharing.shareAsync(document.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
        return;
      }
      if (Platform.OS === "android" && Number(Platform.Version) < 29) {
        const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE);
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) throw new Error();
      }
      const photos = action === "photos";
      const saved = await nativePdf.save(photos ? document.pages : [document.uri], photos);
      if (saved) Alert.alert(photos ? "Páginas salvas na galeria" : Platform.OS === "android" ? "PDF salvo em Downloads/Binotto" : "PDF salvo");
    } catch {
      Alert.alert("Não foi possível concluir", "Confira as permissões e o espaço disponível no aparelho.");
    } finally { setBusy(false); }
  }

  return <Modal visible onRequestClose={() => { if (!busy) onClose(); }} animationType="slide">
    <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.row}>
        <Text style={styles.title}>{service ? "Prévia do serviço" : "Prévia da perícia"}</Text>
        <Pressable disabled={busy} onPress={onClose} hitSlop={10}><Text style={styles.text}>Fechar</Text></Pressable>
      </View>
      {error ? <Text style={styles.text}>{error}</Text> : !document ? <ActivityIndicator color={colors.primary} /> : <>
        <Image source={{ uri: document.pages[index] }} resizeMode="contain" style={{ flex: 1, width: "100%" }} accessibilityLabel={"Página " + (index + 1)} />
        <View style={styles.row}>
          <Pressable disabled={!index} onPress={() => setIndex(index - 1)}><Text style={[styles.text, !index && styles.dim]}>Anterior</Text></Pressable>
          <Text style={styles.text}>{index + 1} / {document.pages.length}</Text>
          <Pressable disabled={index + 1 >= document.pages.length} onPress={() => setIndex(index + 1)}><Text style={[styles.text, index + 1 >= document.pages.length && styles.dim]}>Próxima</Text></Pressable>
        </View>
        {busy ? <ActivityIndicator color={colors.primary} /> : (["pdf", "photos", "share"] as const).map(action =>
          <Pressable accessibilityRole="button" key={action} style={styles.button} onPress={() => run(action)}>
            <Text style={{ color: colors.black, fontWeight: "700" }}>{{ pdf: "Salvar PDF", photos: "Salvar na galeria", share: "Compartilhar" }[action]}</Text>
          </Pressable>)}
      </>}
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, gap: 10, backgroundColor: colors.background },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10 },
  title: { color: colors.white, fontWeight: "700", fontSize: 18 },
  text: { color: colors.white, fontSize: 15 },
  button: { backgroundColor: colors.primary, alignItems: "center", borderRadius: 12, paddingVertical: 13 },
  dim: { opacity: 0.4 },
});
