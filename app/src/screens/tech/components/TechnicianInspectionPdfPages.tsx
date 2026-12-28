import React, { useRef, useState } from "react";
import { Image, Platform, ScrollView, StyleSheet, View } from "react-native";
import { GestureHandlerRootView, PinchGestureHandler, State } from "react-native-gesture-handler";
import { useTranslation } from "react-i18next";

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const clampZoom = (scale: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scale));

/** Scroll through the whole inspection, and pinch to enlarge the rendered pages. */
export default function TechnicianInspectionPdfPages({ pages }: { pages: string[] }) {
  const { t } = useTranslation();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const [androidZoom, setAndroidZoom] = useState(MIN_ZOOM);
  const baseZoom = useRef(MIN_ZOOM);

  const renderPages = (width: number) => (
    <View style={{ width, gap: 8 }}>
      {pages.map((uri, index) => (
        <Image
          key={uri}
          source={{ uri }}
          style={{ width, aspectRatio: ratios[uri] ?? 210 / 297, backgroundColor: "#fff" }}
          resizeMode="contain"
          accessibilityLabel={t("technicianInspectionPdf.page", { number: index + 1 })}
          onLoad={({ nativeEvent: { source } }) => {
            if (source.width > 0 && source.height > 0) {
              const ratio = source.width / source.height;
              setRatios((previous) => previous[uri] === ratio ? previous : { ...previous, [uri]: ratio });
            }
          }}
        />
      ))}
    </View>
  );

  return (
    <View style={styles.viewport} onLayout={({ nativeEvent: { layout } }) => {
      setSize({ width: layout.width, height: layout.height });
    }}>
      {size.width > 0 && size.height > 0 && (
        Platform.OS === "ios" ? (
          <ScrollView
            style={styles.viewport}
            maximumZoomScale={MAX_ZOOM}
            minimumZoomScale={MIN_ZOOM}
            pinchGestureEnabled
            bouncesZoom
            contentInsetAdjustmentBehavior="never"
            showsHorizontalScrollIndicator={false}
          >
            {renderPages(size.width)}
          </ScrollView>
        ) : (
          <GestureHandlerRootView style={styles.viewport}>
            <PinchGestureHandler
              onGestureEvent={({ nativeEvent }) => setAndroidZoom(clampZoom(baseZoom.current * nativeEvent.scale))}
              onHandlerStateChange={({ nativeEvent }) => {
                if (nativeEvent.oldState === State.ACTIVE) {
                  baseZoom.current = clampZoom(baseZoom.current * nativeEvent.scale);
                  setAndroidZoom(baseZoom.current);
                }
              }}
            >
              <View style={styles.viewport} collapsable={false}>
                <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false}>
                  <ScrollView nestedScrollEnabled style={{ width: size.width * androidZoom, height: size.height }}>
                    {renderPages(size.width * androidZoom)}
                  </ScrollView>
                </ScrollView>
              </View>
            </PinchGestureHandler>
          </GestureHandlerRootView>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({ viewport: { flex: 1, overflow: "hidden" } });
