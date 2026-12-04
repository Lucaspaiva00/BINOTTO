import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
} from "react-native";

import * as ImagePicker from "expo-image-picker";

import { colors } from "@/theme/colors";
import { REPAIR_COLORS } from "@/theme/repairColors";

import { Input } from "@/components/common/Input";

import { PartInspection, PartSpecification, Photo, RepairType } from "@/types/carParts";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import ImageViewerModal from "./ImageViewerModal";
import { useTranslation } from "react-i18next";
import PermissionController from "@/controllers/permission.controller";
import { useNavigation } from "@react-navigation/native";
import { optimizeImage } from "@/utils/images";

type Props = {
  visible: boolean;
  partName: string;
  value: PartInspection;
  inspectionComplete?: boolean;
  specifications?: boolean;
  onClose: () => void;
  onSave: (data: PartInspection) => void;
  removeReparoPhoto?: (photo: Photo) => void;
};

export default function InspectionModal({
  visible,
  partName,
  value,
  inspectionComplete = false,
  specifications = false,
  onClose,
  onSave,
  removeReparoPhoto,
}: Props) {
  const { t } = useTranslation();
    const navigation = useNavigation<any>();

  const REPAIR_OPTIONS: {
    value: RepairType;
    label: string;
    color: string;
  }[] = [
    {
      value: "SEM_DANO",
      label: t("repairTypes.SEM_DANO"),
      color: REPAIR_COLORS.SEM_DANO,
    },
    {
      value: "PDR",
      label: t("repairTypes.PDR"),
      color: REPAIR_COLORS.PDR,
    },
    {
      value: "PINTURA",
      label: t("repairTypes.PINTURA"),
      color: REPAIR_COLORS.PINTURA,
    },
    {
      value: "TROCA",
      label: t("repairTypes.TROCA"),
      color: REPAIR_COLORS.TROCA,
    },
    {
      value: "ALUMINIO_PDR",
      label: t("repairTypes.ALUMINIO_PDR"),
      color: REPAIR_COLORS.ALUMINIO_PDR,
    },
    {
      value: "ALUMINIO_PINTURA",
      label: t("repairTypes.ALUMINIO_PINTURA"),
      color: REPAIR_COLORS.ALUMINIO_PINTURA,
    },
  ];

  // states
  const [local, setLocal] = useState<PartInspection>(value);
  const [totalInput, setTotalInput] = useState(value.especificacoes?.total?.toString() ?? "");
  const [removedPhotos, setRemovedPhotos] = useState<Photo[]>([]);

  // fotos
  const photos = local.fotos ?? [];

  // utils
  const [viewerVisible, setViewerVisible] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  useEffect(() => {
    setRemovedPhotos([]);
    setLocal(value);
    setTotalInput(value.especificacoes?.total?.toString() ?? "");
  }, [value]);

  // functions
  const handleOpenImage = (uri: string) => {
    setSelectedImage(uri);
    setViewerVisible(true);
  };

  const selectRepairType = (tipo: RepairType) => {
    setLocal((prev) => ({
      ...prev,
      tipoReparo: tipo,
    }));
  };


  const photoLimit = specifications ? 3 : 2;
  const addPhoto = async (source: "camera" | "library") => {
    if ((local.fotos?.length ?? 0) >= photoLimit) return;
    const result = await (source === "camera"
      ? ImagePicker.launchCameraAsync({ quality: 0.8 })
      : ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 }));
    if (result.canceled) return;

    const asset = await optimizeImage(result.assets[0]);
    setLocal(prev => prev.fotos.length >= photoLimit ? prev : {
      ...prev,
      fotos: [...prev.fotos, { type: "new", asset }],
    });
  };

  const takePhoto = () => PermissionController.checkCameraPermission(navigation, () => addPhoto("camera"));

  const removePhoto = (index: number) => {
    const photo = local.fotos?.[index];

    if (!photo) return;

    setRemovedPhotos((prev) => [...prev, photo]);

    setLocal((prev) => ({
      ...prev,
      fotos: prev.fotos.filter((_, i) => i !== index),
    }));
  };

  const spec = local.especificacoes ?? {};
  const aluminum = spec.aluminio ?? local.tipoReparo.startsWith("ALUMINIO_");
  const repairType = local.tipoReparo === "ALUMINIO_PDR" ? "PDR"
    : local.tipoReparo === "ALUMINIO_PINTURA" ? "PINTURA" : local.tipoReparo;
  function updateSpecification(patch: Partial<PartSpecification>) {
    setLocal(part => ({ ...part, especificacoes: { ...part.especificacoes, ...patch } }));
  }

  const handleSave = () => {
    removedPhotos.forEach((photo) => {
      removeReparoPhoto?.(photo);
    });

    const counts = [spec.amassadosMenor25, spec.amassados25a50, spec.amassadosMaior50];
    const assessedPart = { ...local, avaliada: true };
    onSave(specifications && counts.some(count => count != null) ? {
      ...assessedPart,
      quantidadeAmassados: counts.reduce<number>((total, count) => total + (count ?? 0), 0),
      quantidadeImpactosMenor25: spec.amassadosMenor25 ?? 0,
      quantidadeImpactosMaior25: (spec.amassados25a50 ?? 0) + (spec.amassadosMaior50 ?? 0),
    } : assessedPart);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.modal}>
          <ScrollView
            style={styles.repairFields}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
          >
            <View style={styles.header}>
              <View>
                <Text style={styles.title}>{t("inspectionModal.title")}</Text>

                <Text style={styles.subtitle}>{partName}</Text>
              </View>

              <Pressable onPress={onClose}>
                <Text style={styles.close}>✕</Text>
              </Pressable>
            </View>

            {specifications && <View style={styles.repairGrid}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: !!spec.cola }}
                style={[styles.repairChip, spec.cola && { borderColor: colors.primary }]}
                onPress={() => updateSpecification({ cola: !spec.cola })}>
                <Text style={styles.repairChipText}>{t("inspectionSummary.glue")}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: aluminum }}
                style={[styles.repairChip, aluminum && { borderColor: colors.primary }]}
                onPress={() => {
                  updateSpecification({ aluminio: !aluminum });
                  if (repairType === "PDR" || repairType === "PINTURA") {
                    selectRepairType(!aluminum ? repairType === "PDR" ? "ALUMINIO_PDR" : "ALUMINIO_PINTURA" : repairType);
                  }
                }}>
                <Text style={styles.repairChipText}>{t("inspectionSummary.aluminum")}</Text>
              </Pressable>
            </View>}
            <View>
              <Text style={styles.sectionTitle}>
                {t("inspectionModal.repairType").toUpperCase()}
              </Text>

              <View style={styles.repairGrid}>
                {REPAIR_OPTIONS.filter(option => !specifications || !option.value.startsWith("ALUMINIO_")).map((option) => {
                  const selected = (specifications ? repairType : local.tipoReparo) === option.value;
                  const nextType = specifications && aluminum
                    ? option.value === "PDR" ? "ALUMINIO_PDR" : option.value === "PINTURA" ? "ALUMINIO_PINTURA" : option.value
                    : option.value;

                  return (
                    <Pressable
                      key={option.value}
                      onPress={() => selectRepairType(nextType)}
                      style={[
                        styles.repairChip,
                        selected && {
                          borderColor: option.color,
                          backgroundColor: `${option.color}20`,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.colorDot,
                          {
                            backgroundColor: option.color,
                          },
                        ]}
                      />

                      <Text style={styles.repairChipText}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {specifications && <View style={styles.dentsContainer}>
              <View style={styles.dentsRow}>
                {([["amassadosMenor25", "<25 mm"], ["amassados25a50", "25–50 mm"], ["amassadosMaior50", ">50 mm"]] as const).map(([key, label]) =>
                  <View key={key} style={styles.dentField}>
                    <Text style={styles.label}>{label}</Text>
                    <Input style={styles.compactInput} keyboardType="number-pad" maxLength={4} value={spec[key]?.toString() ?? ""}
                      onChangeText={text => {
                        const digits = text.replace(/[^0-9]/g, "");
                        updateSpecification({ [key]: digits ? Number(digits) : null });
                      }} />
                  </View>)}
              </View>
            </View>}
            {inspectionComplete && !specifications && (
              <View style={styles.dentsContainer}>
                <View style={styles.dentsRow}>
                  <View style={styles.dentField}>
                    <Text style={styles.label}>
                      {t("inspectionModal.quantityImpactsGreater25")}
                    </Text>
                    <Input
                      keyboardType="numeric"
                      value={String(local.quantidadeImpactosMaior25)}
                      onChangeText={(value) =>
                        setLocal((prev) => ({
                          ...prev,
                          quantidadeImpactosMaior25: Number(value) || 0,
                        }))
                      }
                      style={[
                        styles.inputStyle,
                        { minHeight: 44, fontSize: 14 },
                      ]}
                    />
                  </View>

                  <View style={styles.dentField}>
                    <Text style={styles.label}>
                      {t("inspectionModal.quantityImpactsLess25")}
                    </Text>
                    <Input
                      keyboardType="numeric"
                      value={String(local.quantidadeImpactosMenor25)}
                      onChangeText={(value) =>
                        setLocal((prev) => ({
                          ...prev,
                          quantidadeImpactosMenor25: Number(value) || 0,
                        }))
                      }
                      style={[
                        styles.inputStyle,
                        { minHeight: 44, fontSize: 14 },
                      ]}
                    />
                  </View>
                </View>

              </View>
            )}

          </ScrollView>
          <View style={styles.details}>
            {specifications && <View>
              <Text style={styles.label}>{t("inspectionModal.totalToPay")}</Text>
              <Input style={styles.compactInput} keyboardType="decimal-pad" editable={repairType !== "TROCA"}
                value={repairType === "TROCA" ? t("inspectionSummary.newPart") : totalInput}
                onChangeText={text => {
                  if (!/^\d{0,8}([.,]\d{0,2})?$/.test(text)) return;
                  setTotalInput(text);
                  const value = Number(text.replace(",", "."));
                  updateSpecification({ total: text && Number.isFinite(value) ? value : null });
                }} />
            </View>}
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
                <Text style={styles.cancelButtonText}>
                  {t("inspectionModal.cancel")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
                <Text style={styles.saveButtonText}>
                  {t("inspectionModal.save")}
                </Text>
              </TouchableOpacity>
            </View>
            <Input
              label={t("inspectionModal.notes")}
              value={local.observacoes}
              onChangeText={(text) =>
                setLocal((prev) => ({
                  ...prev,
                  observacoes: text,
                }))
              }
              style={[styles.inputStyle, styles.compactInput]}
            />

            <View>
              <Text style={styles.sectionTitle}>
                {t("inspectionModal.photos")} ({local.fotos?.length}/{photoLimit})
              </Text>

              {specifications && <View style={styles.repairGrid}>
                <Pressable accessibilityRole="button" style={styles.repairChip} onPress={takePhoto} disabled={photos.length >= photoLimit}>
                  <Text style={styles.repairChipText}>{t("inspectionSummary.camera")}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" style={styles.repairChip} onPress={() => void addPhoto("library")} disabled={photos.length >= photoLimit}>
                  <Text style={styles.repairChipText}>{t("inspectionSummary.upload")}</Text>
                </Pressable>
              </View>}
              <View style={styles.grid}>
                {Array.from({ length: photoLimit })
                  .map((_, index) => {
                    const photo = photos[index];

                    return (
                      <TouchableOpacity
                        key={index}
                        style={styles.photoBox}
                        onPress={() => {
                          if (photo) return;
                          
                          takePhoto();
                        }}
                        onLongPress={() => {
                          if (photo) return;
                          takePhoto();
                        }}
                      >
                        {photo ? (
                          <>
                            <TouchableOpacity
                              onPress={() =>
                                handleOpenImage(
                                  photo.type === "existing"
                                    ? photo.uri
                                    : photo.asset.uri,
                                )
                              }
                              style={{ width: "100%", height: "100%" }}
                            >
                              {photo.type === "existing" && (
                                <Image
                                  source={{ uri: photo.uri }}
                                  style={styles.photo}
                                />
                              )}

                              {photo.type === "new" && (
                                <Image
                                  source={{ uri: photo.asset.uri }}
                                  style={styles.photo}
                                />
                              )}
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={styles.removePhoto}
                              onPress={(e) => {
                                e.stopPropagation();
                                removePhoto(index);
                              }}
                            >
                              <Text style={styles.removePhotoText}>✕</Text>
                            </TouchableOpacity>
                          </>
                        ) : (
                          <>
                            <MaterialCommunityIcons
                              name="camera-outline"
                              size={28}
                              color="#6b7280"
                            />

                            <Text style={styles.photoCounter}>
                              {index + 1}/{photoLimit}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    );
                  })}
              </View>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>

      <ImageViewerModal
        visible={viewerVisible}
        image={selectedImage}
        onClose={() => {
          setViewerVisible(false);
          setSelectedImage(null);
        }}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    alignItems: "center",
    padding: 12,
  },

  modal: {
    width: "100%",
    maxWidth: 520,
    maxHeight: "90%",
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },

  repairFields: {
    flexGrow: 0,
    flexShrink: 1,
  },

  content: {
    gap: 8,
  },

  details: {
    flexShrink: 0,
    gap: 8,
    paddingTop: 8,
  },

  compactInput: {
    minHeight: 36,
    paddingHorizontal: 10,
    fontSize: 14,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },

  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },

  subtitle: {
    color: colors.textMuted,
    marginTop: 4,
  },

  close: {
    color: colors.textMuted,
    fontSize: 24,
  },

  sectionTitle: {
    color: colors.text,
    fontWeight: "600",
    marginBottom: 4,
  },

  repairGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },

  repairChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundSurface,
  },

  repairChipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "500",
  },

  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 10,
  },

  dentsContainer: {
    gap: 8,
  },

  dentsRow: {
    flexDirection: "row",
    gap: 8,
  },

  dentField: {
    flex: 1,
  },

  grid: {
    flexDirection: "row",
    gap: 6,
    marginTop: 4,
  },

  photoBox: {
    flex: 1,
    height: 54,
    borderRadius: 10,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    position: "relative",
  },

  photo: {
    width: "100%",
    height: "100%",
  },

  photoCounter: {
    marginTop: 6,
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: "600",
  },

  removePhoto: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 999,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
  },

  removePhotoText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: "700",
  },

  actions: {
    flexDirection: "row",
    gap: 8,
  },

  cancelButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 9,
    alignItems: "center",
  },

  cancelButtonText: {
    color: colors.text,
    fontWeight: "600",
  },

  saveButton: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 9,
    alignItems: "center",
  },

  saveButtonText: {
    color: colors.black,
    fontWeight: "700",
  },

  inputStyle: {
    backgroundColor: colors.backgroundBase,
    borderWidth: 1,
    borderColor: colors.borderMuted,
  },

  label: {
    fontWeight: "500",
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 3,
  },

});
